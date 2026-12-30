import fs from 'node:fs';
import path from 'node:path';
import {
    createEvaluationContext,
    evaluate,
    packViewsFor,
    referenceFound,
    spoilerProblems,
    spoilerView,
    type GameState,
    type ReferenceEntry,
} from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { FFT_ADDR_STORY_PROGRESS } from './addresses.js';
import { FFT_ALL_GROUPS, FFT_TRACKED, type FftEvidenceGroup } from './evidence.js';
import { FFT_STORY_MILESTONES } from './items.js';
import { FFT_STORY_ORDER, FFT_STORY_SECTION_ID, storyEntryId } from './manual.js';
import type { FftStoryStage } from './manual-text.js';
import { fftPack } from './pack.js';
import { seedFftBattleConsole } from './source.fixtures.js';
import { fftState, readFftRaw } from './source.js';

const cat = fftPack.catalogue;
const sections = cat.reference ?? [];
const section = (id: string) => {
    const s = sections.find(x => x.id === id);
    if (!s) throw new Error(`no Ref section ${id}`);
    return s;
};
const entry = (sectionId: string, id: string) => {
    const e = section(sectionId).entries.find(x => x.id === id);
    if (!e) throw new Error(`no entry ${id}`);
    return e;
};
const story = section(FFT_STORY_SECTION_ID).entries;

/* every string the pack draws, but ids, conditions and pictures */
const SKIP = new Set(['id', 'icon', 'flag', 'counter', 'has', 'locationId', 'item', 'needs', 'slots', 'counters', 'pinId']);
const CONDITIONS = new Set(['done', 'revealWhen', 'collectedBy', 'when', 'availableWhen', 'hiddenWhen', 'failed']);
function strings(v: unknown, out: string[]): string[] {
    if (typeof v === 'string') out.push(v);
    else if (Array.isArray(v)) for (const x of v) strings(x, out);
    else if (v && typeof v === 'object') {
        for (const [k, x] of Object.entries(v)) if (!SKIP.has(k) && !CONDITIONS.has(k)) strings(x, out);
    }
    return out;
}

/* every string an entry draws (its conditions and ids skipped), through the walker FFT-05 uses */
const textOf = (e: ReferenceEntry) => strings(e, []);
const MANUAL_IDS = ['backstory', FFT_STORY_SECTION_ID, 'people', 'how_to_play'];
const MANUAL = MANUAL_IDS.map(section);
const ALL_TEXT = MANUAL.flatMap(s => [s.title, s.intro ?? '', ...s.entries.flatMap(textOf)]);

/*
 * A save as the live pack reads it: the Chapter 3 battle console with its story value set, decoded
 * with every evidence group on (as a run that lifts the `campaign` group will), or with the groups
 * that ship today.
 */
function decodeAt(progress: number, groups: ReadonlySet<FftEvidenceGroup> = FFT_ALL_GROUPS): GameState {
    const psx = seedFftBattleConsole();
    psx.writeU32(FFT_ADDR_STORY_PROGRESS, progress);
    const raw = readFftRaw(psx.memory);
    if (!raw) throw new Error('expected a raw read');
    const state = fftState(raw, 0, groups);
    if (!state) throw new Error('expected a state');
    return state;
}

const NO_CAMPAIGN: ReadonlySet<FftEvidenceGroup> = new Set([...FFT_ALL_GROUPS].filter(g => g !== 'campaign'));

/* a playthrough: every story value the game sets, 0 to 53, then the ending's 99 */
const STEPS = [...Array.from({ length: 54 }, (_, i) => i), 99];

const reveal = (e: ReferenceEntry, s: GameState) =>
    e.revealWhen ? evaluate(e.revealWhen, s, createEvaluationContext(cat, s)) : 'met';
const views = (e: ReferenceEntry, s: GameState) => {
    const ctx = createEvaluationContext(cat, s);
    return (['found', 'left', 'all'] as const).map(level =>
        spoilerView(level, {
            found: referenceFound(e, s, ctx),
            safe: e.revealWhen ? evaluate(e.revealWhen, s, ctx) : undefined,
            kind: 'title',
        }),
    );
};

/*
 * The story's turns, each with the story value from which it is safe to tell, written
 * out here rather than read from manual.ts: the opening at Orbonne (1), the cadets' hunt to the
 * desert cellar (13), Thieves Fort to Zeakden (15), the princess's trail to Zaland (25), Goug to
 * the battle inside Lionel (31), Goland to the Orbonne vaults (39), Yardow to Riovanes (42), then Chapter 4's: the sluice at Bethla
 * (47), Limberry (50), Igros (52), St. Murond Temple (53) and the last battle (99). Place
 * names stay out: the gazetteer draws every one from the start.
 */
const TWISTS: ReadonlyArray<readonly [number, RegExp]> = [
    [1, /princess was carried away|fights for Gafgarion|start earlier|opening battle/i],
    [13, /cellar|win Marquis Elmdor back|squire, who asked|marquis was held|raiders hit/i],
    [15, /Ashes|hunt ended|Teta is dead|Her killer|it seems, is Delita|nothing more to do with his family|outlive|seized Teta|wasn['’]t worth|Miluda, Wiegraf['’]s sister, fell|Wiegraf himself/i],
    [25, /Delita, alive|blade on his own|rode on for Lionel|stolen princess|Bart Company['’]s men|holy stone he carries|chocobo joined/i],
    [31, /true face|Scorpio stone inside|monstrous form|set a trap|Gafgarion fell|not the true princess|arranged Ovelia['’]s abduction|took her to Goltana|fought the Bart Company/i],
    [39, /heretic|heresy|carried off by its knights|book vaults|Wiegraf alive|church['’]s armour|Virgo stone|Germonik|met Olan/i],
    [42, /Velius|demon|Barinten|shot aimed|Wiegraf is no more|Aries stone|in Ramza['’]s company|met Ramza alone|take her back/i],
    [47, /floodgates|church['’]s plan|Larg is dead|Goltana had locked up/i],
    [50, /marquis['’]s crypt|Zalera|an angel|changed sides|Goltana is dead/i],
    [52, /brothers are dead|poisoned|Adramelk/i],
    [53, /knights of St\. Murond|open a way from|been using|raised again/i],
    [99, /Alma is free|Hashmalum|Altima|airship blew apart|the game['’]s to tell/i],
];

/* each person met on the way, by bare name, and the story value from which they may be named */
const NAMED_FROM: ReadonlyArray<readonly [string, number]> = [
    ['Algus', 6],
    ['Wiegraf', 13],
    ['Miluda', 13],
    ['Elmdor', 13],
    ['Mustadio', 25],
    ['Besrodio', 25],
    ['Boco', 25],
    ['Draclau', 25],
    ['Olan', 35],
    ['Zalmo', 39],
    ['Simon', 39],
    ['Izlude', 39],
    ['Rafa', 42],
    ['Malak', 42],
    ['Barinten', 42],
    ['Orlandu', 47],
    ['Vormav', 50],
    ['Meliadoul', 50],
    ['Funeral', 53],
];

/* each person met on the way, and the story value of the milestone after their first scene */
const MEETS: ReadonlyArray<readonly [string, number]> = [
    ['algus', 6],
    ['wiegraf', 13],
    ['miluda', 13],
    ['elmdor', 13],
    ['mustadio', 25],
    ['draclau', 25],
    ['olan', 35],
    ['simon', 39],
    ['izlude', 39],
    ['rafa', 42],
    ['malak', 42],
];

/*
 * Chapter 4's turns and the ending: only the story's own Chapter 4 parts may tell them, and no
 * other string anywhere in the pack. The Lucavi's names but Velius's (told at 42), whom the stones'
 * holders become, the church's secret, the princess's birth, the Beoulves' crimes and fates.
 */
const HELD_BACK =
    /Lucavi|Queklain|Zalera|Adramelk|Hashmalum|Altima|Ultima|Belias|Bloody Angel|poison|\bFuneral\b|Funebris|Vormav|Meliadoul|\bking\b.*Delita|Delita.*\bking\b|stand-in|impostor|undead|vampire|\bspy\b|treason|framed|Celia|\bLede\b|Rofel|Durai|conspiracy|vessel|resurrect|pact stone|transform|unmask|Reis.{0,40}(human|curse)/i;

/* the turns above, worded as anywhere else in the pack might: none may show outside the manual's gates */
const TURNS =
    /betray|heretic|heresy|Gafgarion.*(turn|sword against|duel|defeat)|(duel|defeat|confront|turn).*Gafgarion|Wiegraf.*(alive|Shrine|church|Velius)|Teta.*(dead|kill|shot|died)|Algus.*(shot|kill|fell|confront)|(confront|defeat).*Algus|Delita.*(alive|lost|blast|kidnap|abduct)|Draclau|monstrous|Velius|Malak|Alma.*(taken|carried|kidnap)|Izlude|Elmdor|Dycedarg|Miluda|\b(Teta|Delita|Algus|Simon|Wiegraf|Zalbag|Ovelia|Alma|Agrias|Mustadio|Rafa|Malak|Larg|Goltana|Balbanes|Gafgarion)\b.{0,40}\b(death(?! Corps)|dies|died|dead|killed|slain|murder|fell|falls)|(true|real|false|fake) princess|branded|Delita.{0,40}crown|crown.{0,40}Delita|switch(es)? sides/i;

/* the Backstory, shown from the start: a new or reworded line fails until someone has read it for spoilers */
const BACKSTORY_LINES = [
    'You',
    'You lead Ramza Beoulve. The story proper begins with him and his friend Delita still cadets, training at the military academy in Gariland.',
    'The Lion War',
    'The king is dead, and the fight over who rules next sets two dukes against each other.',
    'Goltana wants Princess Ovelia crowned; Larg, the queen’s brother, wants the queen’s baby son, Prince Orinas.',
    'The war is named for their crests: a black lion for Goltana, a white one for Larg.',
    'It comes hard on the heels of a fifty-year war with Ordallia.',
    'House Beoulve',
    'The Beoulves are Larg’s knights. Dycedarg, the eldest, advises the duke; Zalbag commands the Hokuten.',
    'Balbanes, their father, is dead when the story opens; early on, Ramza dreams of his last days.',
    'Delita and his sister Teta, commoners whose family served the Beoulves, grew up alongside Ramza and his sister Alma.',
];

const told = (t: string, step: number) =>
    TWISTS.some(([from, re]) => step < from && re.test(t)) || NAMED_FROM.some(([n, from]) => step < from && new RegExp(`\\b${n}\\b`).test(t));


describe("FFT-01: Ref reads like the game's manual", () => {
    it('FFT-01: keeps the pack’s own sections, then the manual’s in a manual’s order', () =>
        expect(sections.map(s => s.id)).toEqual(['job_unlock_tree', 'zodiac_compatibility', 'brave_faith_move_find', 'ivalice_gazetteer', ...MANUAL_IDS]));

    it('FFT-01: leaves no TODO in any entry', () => expect(ALL_TEXT.filter(t => /TODO/.test(t))).toEqual([]));

    it('FFT-01: gives every person a one-line summary of 90 characters at most, without their own name', () => {
        const people = section('people').entries;
        for (const e of people) expect(e.summary, e.id).toMatch(/^[^\n]{1,90}$/);
        const names = (e: ReferenceEntry) => (e.title.split(',')[0] ?? e.title).split(' ');
        const naming = (e: ReferenceEntry) => names(e).some(n => new RegExp(`\\b${n}\\b`).test(e.summary ?? ''));
        expect(people.filter(naming).map(e => e.id)).toEqual([]);
        expect(naming({ id: 'x', title: 'Rafa, the runaway', summary: 'Rafa runs.' })).toBe(true);
    });

    it('FFT-01: titles each part apart', () => expect(new Set(story.map(e => e.title)).size).toBe(story.length));

    it('FFT-01: the pack’s text gives no gated title away', () => expect(spoilerProblems(cat)).toEqual([]));

    /*
     * The chapter titles are the game's text (data-licensing.md): they live only in a git-ignored
     * list beside the sources (`private/final-fantasy-tactics/chapter-titles.json`, from the
     * guides' printings). Where it is present, nothing in the manual is titled by one, and none of
     * three words or more is quoted.
     */
    const titlesFile = path.resolve(import.meta.dirname, '../../private/final-fantasy-tactics/chapter-titles.json');
    it.skipIf(!fs.existsSync(titlesFile))('FFT-01: titles nothing in the manual by one of the game’s chapter titles', () => {
        const parsed: unknown = JSON.parse(fs.readFileSync(titlesFile, 'utf8'));
        const list = parsed && typeof parsed === 'object' && 'titles' in parsed ? parsed.titles : undefined;
        if (!Array.isArray(list)) throw new Error('chapter-titles.json has no titles');
        const words = (t: string) => t.toLowerCase().replace(/&/g, 'and').split(/[^a-z’']+/).filter(w => w.length > 0);
        const titles = list.map(t => words(String(t)));
        expect(titles).toHaveLength(4);
        const runsOf3 = (w: readonly string[]) => w.slice(0, -2).map((_, i) => w.slice(i, i + 3).join(' '));
        const titled = MANUAL.flatMap(sec => [sec.title, ...sec.entries.map(e => e.title)]).map(words);
        const discRuns = new Set(titles.flatMap(runsOf3));
        expect(titled.filter(t => titles.some(d => d.join(' ') === t.join(' ')) || runsOf3(t).some(r => discRuns.has(r))).map(t => t.join(' '))).toEqual([]);
        const text = ` ${words(ALL_TEXT.join(' ')).join(' ')} `;
        expect(titles.filter(d => d.length >= 3 && text.includes(` ${d.join(' ')} `)).map(d => d.join(' '))).toEqual([]);
        /* each title's own word (the one that isn't "the", "and" or "to") appears nowhere in the manual */
        const own = titles.flatMap(d => d.filter(w => !['the', 'and', 'to', 'somebody', 'someone'].includes(w)));
        expect(own.filter(w => text.includes(` ${w} `))).toEqual([]);
    });
});

describe('FFT-02: the story so far opens battle by battle, Chapters 1 to 4', () => {
    it('FFT-02: tells the parts in the story’s order', () =>
        expect(story.map(e => e.id)).toEqual((['orbonne', 'cadets', 'zeakden', 'escort', 'lionel', 'vaults', 'riovanes', 'bethla', 'limberry', 'igros', 'murond', 'airships'] as const).map(storyEntryId)));

    /* the story value each part opens at, and the milestone or chapter start it is, written out */
    const OPENS: ReadonlyArray<readonly [FftStoryStage, number]> = [
        ['orbonne', 1],
        ['cadets', 13],
        ['zeakden', 15],
        ['escort', 25],
        ['lionel', 31],
        ['vaults', 39],
        ['riovanes', 42],
        ['bethla', 47],
        ['limberry', 50],
        ['igros', 52],
        ['murond', 53],
        ['airships', 99],
    ];

    it.each(OPENS)('FFT-02: %s opens at story value %i, and not one value before', (stage, progress) => {
        const e = entry(FFT_STORY_SECTION_ID, storyEntryId(stage));
        expect(reveal(e, decodeAt(progress))).toBe('met');
        /* the last battle's value follows 53: the game sets none between */
        expect(reveal(e, decodeAt(progress === 99 ? 53 : progress - 1))).toBe('unmet');
        expect(reveal(e, decodeAt(0))).toBe('unmet');
    });

    it('FFT-02: every gate is a Missions milestone or the first value of a chapter', () => {
        const chapterStarts = [15, 31, 42];
        const milestones = FFT_STORY_MILESTONES.map(m => m.minStoryProgress);
        expect([...OPENS, ...MEETS].filter(([, v]) => !milestones.includes(v) && !chapterStarts.includes(v))).toEqual([]);
        expect(decodeAt(15).counters?.['chapter']).toBe(2);
        expect(decodeAt(31).counters?.['chapter']).toBe(3);
        expect(decodeAt(42).counters?.['chapter']).toBe(4);
        expect(decodeAt(41).counters?.['chapter']).toBe(3);
    });

    it('FFT-02: the shipped groups read the value, so the parts open by themselves; unread, each waits: a "?" at level 2, nothing at level 1', () => {
        expect(story.map(e => reveal(e, decodeAt(99, FFT_TRACKED)))).toEqual(story.map(() => 'met'));
        const late = decodeAt(99, NO_CAMPAIGN);
        expect(late.counters?.['storyProgress']).toBeUndefined();
        for (const e of story) {
            expect(reveal(e, late), e.id).toBe('unknown');
            expect(views(e, late), e.id).toEqual(['withheld', 'masked', 'shown']);
        }
    });

    it('FFT-02: at every story value of a playthrough, nothing shown in any Ref section tells a turn the save hasn’t reached', () => {
        const leaks: string[] = [];
        for (const step of STEPS) {
            const s = decodeAt(step);
            expect(s.counters?.['storyProgress'], `story value ${step}`).toBe(step);
            for (const sec of sections) {
                for (const t of [sec.title, sec.intro ?? '']) if (told(t, step)) leaks.push(`${step} ${sec.id}: ${t}`);
                for (const e of sec.entries) {
                    if (reveal(e, s) !== 'met') continue;
                    for (const t of textOf(e)) if (told(t, step)) leaks.push(`${step} ${e.id}: ${t}`);
                }
            }
        }
        expect(leaks).toEqual([]);
    });

    it('FFT-02, FFT-03: once shown, an entry stays shown at every later value, and all are shown by the end', () => {
        const closed: string[] = [];
        const shown = new Set<string>();
        for (const step of STEPS) {
            const s = decodeAt(step);
            for (const e of MANUAL.flatMap(sec => sec.entries)) {
                if (reveal(e, s) === 'met') shown.add(e.id);
                else if (shown.has(e.id)) closed.push(`${step} ${e.id}`);
            }
        }
        expect(closed).toEqual([]);
        expect(shown.size).toBe(MANUAL.flatMap(sec => sec.entries).length);
    });

    it('FFT-02: the twist and name lists catch every line of each part at its own value, so a reworded line can’t slip past them', () => {
        const AT: Readonly<Record<FftStoryStage, number>> = { orbonne: 1, cadets: 13, zeakden: 15, escort: 25, lionel: 31, vaults: 39, riovanes: 42, bethla: 47, limberry: 50, igros: 52, murond: 53, airships: 99 };
        /* titles that tell nothing a player hasn't been shown by the time the list is drawn */
        const PLAIN = new Set(['', 'The princess at Orbonne', 'Cadets of Gariland', 'The princess’s trail', 'Below the monastery', 'The roof of Riovanes', 'Flood at Bethla', 'Brother against brother', 'The raised angel']);
        const uncaught: string[] = [];
        for (const stage of FFT_STORY_ORDER) {
            const at = AT[stage];
            const res = [...TWISTS.filter(([f]) => f === at).map(([, re]) => re), ...NAMED_FROM.filter(([, f]) => f === at).map(([n]) => new RegExp(`\\b${n}\\b`))];
            for (const t of textOf(entry(FFT_STORY_SECTION_ID, storyEntryId(stage)))) if (!PLAIN.has(t) && !res.some(re => re.test(t))) uncaught.push(`${stage}: ${t}`);
        }
        expect(uncaught).toEqual([]);
        expect(FFT_STORY_ORDER).toHaveLength(Object.keys(AT).length);
        /* and the sweep's own check fires on a line told a value early */
        expect(told('Gafgarion turned his blade on his own company.', 24)).toBe(true);
        expect(told('Gafgarion turned his blade on his own company.', 25)).toBe(false);
    });

    it('FFT-02: no section’s heading or intro, always drawn, tells anything of the story', () => {
        expect(sections.flatMap(s => [s.title, s.intro ?? '']).filter(t => told(t, 0) || TURNS.test(t) || HELD_BACK.test(t))).toEqual([]);
        const s = section(FFT_STORY_SECTION_ID);
        expect([s.title, s.intro]).toEqual(['The Story So Far', 'Chapters 1 to 4, each part once your save is past the battles it tells.']);
    });
});

describe('FFT-03: characters: the manual’s and the opening’s from the start, the rest as the story reaches them', () => {
    it('FFT-03: names the cast in the order the story meets them', () =>
        expect(section('people').entries.map(e => e.title)).toEqual([
            'Ramza Beoulve, the youngest son',
            'Delita Hyral, Ramza’s oldest friend',
            'Ovelia, the princess',
            'Agrias Oaks, the princess’s guard',
            'Gafgarion, the sellsword captain',
            'Larg, the White Lion',
            'Goltana, the Black Lion',
            'Alma, Ramza’s sister',
            'Teta, Delita’s sister',
            'Algus, the squire',
            'Zalbag, the second brother',
            'Dycedarg, the eldest brother',
            'Wiegraf, the Death Corps leader',
            'Miluda, Wiegraf’s sister',
            'Elmdor, the marquis',
            'Mustadio, the machinist',
            'Draclau, the cardinal',
            'Olan, the astrologer',
            'Simon, the abbot',
            'Izlude, the young knight',
            'Rafa, the runaway',
            'Malak, Rafa’s brother',
        ]));

    it('FFT-03: shows the manual’s people, the opening battle’s and the Backstory’s from the start, at every level', () => {
        const s = decodeAt(0);
        for (const id of ['ramza', 'delita', 'ovelia', 'agrias', 'gafgarion', 'larg', 'goltana', 'alma', 'teta', 'zalbag', 'dycedarg']) {
            const e = entry('people', `person_${id}`);
            expect(e.revealWhen, id).toBeUndefined();
            expect(views(e, s), id).toEqual(['shown', 'shown', 'shown']);
        }
    });


    it.each(MEETS)('FFT-03: %s shows from story value %i, and not one value before', (id, progress) => {
        const e = entry('people', `person_${id}`);
        expect(reveal(e, decodeAt(progress))).toBe('met');
        expect(reveal(e, decodeAt(progress - 1))).toBe('unmet');
        expect(views(e, decodeAt(progress, FFT_TRACKED))).toEqual(['shown', 'shown', 'shown']);
        expect(views(e, decodeAt(progress, NO_CAMPAIGN))).toEqual(['withheld', 'masked', 'shown']);
    });

    it('FFT-03: the name list covers every person who waits', () =>
        expect(section('people').entries.filter(e => e.revealWhen).map(e => e.title.split(',')[0] ?? e.title).sort()).toEqual(
            NAMED_FROM.map(([n]) => n).filter(n => !['Besrodio', 'Boco', 'Zalmo', 'Barinten', 'Orlandu', 'Vormav', 'Meliadoul', 'Funeral'].includes(n)).sort(),
        ));

    it('FFT-03: says only these lines of each person, so a new or reworded line fails until someone has read it for spoilers at that person’s value', () => {
        const LINES: Readonly<Record<string, readonly string[]>> = {
            ramza: ['Ramza Beoulve, the youngest son', 'The hero you command, first seen as a hired sword at Orbonne Monastery.'],
            delita: ['Delita Hyral, Ramza’s oldest friend', 'Fights beside Ramza in the Gariland cadets’ battles; born a commoner.'],
            ovelia: ['Ovelia, the princess', 'At Orbonne, the princess Gafgarion’s band is hired to guard.'],
            agrias: ['Agrias Oaks, the princess’s guard', 'Leads the knights guarding Ovelia at Orbonne; a Holy Knight in battle.'],
            gafgarion: ['Gafgarion, the sellsword captain', 'Ramza’s employer at Orbonne, fighting as a Dark Knight.'],
            larg: ['Larg, the White Lion', 'The Beoulves’ lord, who claims the regency; his sister is the queen.'],
            goltana: ['Goltana, the Black Lion', 'Larg’s rival for the regency, and kin to the late king.'],
            alma: ['Alma, Ramza’s sister', 'First met at Igros Castle; Ramza’s only sister.'],
            teta: ['Teta, Delita’s sister', 'With Alma at Igros Castle when the cadets come home; Delita’s younger sister.'],
            algus: ['Algus, the squire', 'A marquis’s squire, saved from the Death Corps on Mandalia Plains.'],
            zalbag: ['Zalbag, the second brother', 'Commands the Hokuten in the hunt for the Death Corps; Ramza’s brother.'],
            dycedarg: ['Dycedarg, the eldest brother', 'At Larg’s ear in Igros Castle; Ramza’s eldest brother.'],
            wiegraf: ['Wiegraf, the Death Corps leader', 'He leads the commoner soldiers who now make war on the nobles.'],
            miluda: ['Miluda, Wiegraf’s sister', 'One of the Death Corps’ leaders, first met at Thieves’ Fort.'],
            elmdor: ['Elmdor, the marquis', 'Marquis of Limberry, once a captive of the Death Corps.'],
            mustadio: ['Mustadio, the machinist', 'Ramza pulls him from the Bart Company at Zaland; he fights with a gun.'],
            draclau: ['Draclau, the cardinal', 'The church’s cardinal, whose seat is Lionel Castle.'],
            olan: ['Olan, the astrologer', 'A young reader of the stars Ramza meets in Goland.'],
            simon: ['Simon, the abbot', 'Keeps Orbonne Monastery, and has had Ovelia in his care.'],
            izlude: ['Izlude, the young knight', 'A Shrine Knight, one of the church’s own soldiers.'],
            rafa: ['Rafa, the runaway', 'Raised as an assassin for Grand Duke Barinten, she has fled him.'],
            malak: ['Malak, Rafa’s brother', 'Comes after Rafa at Yardow to take her back.'],
        };
        expect(Object.fromEntries(section('people').entries.map(e => [e.id.replace(/^person_/, ''), textOf(e).filter(t => t !== '')]))).toEqual(LINES);
    });
});

describe('FFT-04: how to play gives the PlayStation’s buttons the manual and a second source agree on', () => {
    it('FFT-04: gives exactly these buttons', () =>
        expect(entry('how_to_play', 'how_controls').rows?.map(r => `${r.label}: ${r.detail}`)).toEqual([
            'Choose, confirm: Circle',
            'Move the talk on: Circle',
            'Cancel, back out of a screen: Cross',
            'Skip the opening films: Start',
        ]));

    it('FFT-04: names no button outside its row, and none of those only the manual gives', () => {
        const prose = section('how_to_play').entries.flatMap(e => [e.title, e.summary ?? '', ...(e.notes ?? [])]);
        expect(prose.filter(t => /\b(Cross|Circle|Square|Triangle|Select|Start|L1|R1|L2|R2)\b/.test(t))).toEqual([]);
        expect(section('how_to_play').entries.flatMap(e => e.rows ?? []).filter(r => /Triangle|Square|Select|L1|R1|L2|R2/.test(r.detail))).toEqual([]);
    });

    it('FFT-04: covers the grid, turns and CT, jobs, slots, Brave and Faith, signs, a fallen unit, the World Map and saving', () =>
        expect(section('how_to_play').entries.map(e => e.title)).toEqual([
            'Buttons',
            'The battlefield',
            'Turns and CT',
            'Jobs and JP',
            'Ability slots',
            'Brave and Faith',
            'Signs',
            'A fallen unit',
            'The World Map',
            'Saving',
        ]));

    it('FFT-04: the Backstory says only these lines, all of them shown from the start', () =>
        expect(section('backstory').entries.flatMap(textOf).filter(t => t !== '')).toEqual(BACKSTORY_LINES));

    it('FFT-04: shows all of How to Play and the Backstory from the start, and neither names anyone met later', () => {
        expect([...section('how_to_play').entries, ...section('backstory').entries].filter(e => e.revealWhen).map(e => e.id)).toEqual([]);
        expect([...section('how_to_play').entries, ...section('backstory').entries].flatMap(textOf).filter(t => told(t, 0))).toEqual([]);
    });
});

describe('FFT-05: the rest of the pack keeps the story’s turns back', () => {
    const manualIds = new Set(MANUAL_IDS);
    const outsideManual = strings({ ...cat, reference: sections.filter(s => !manualIds.has(s.id)) }, []);

    it('FFT-05: nothing but the story’s own Chapter 4 parts tells that chapter’s turns, and none of them how the game ends', () => {
        const chapter4 = new Set((['bethla', 'limberry', 'igros', 'murond', 'airships'] as const).map(storyEntryId));
        const reference = sections.map(s => ({ ...s, entries: s.entries.filter(e => !chapter4.has(e.id)) }));
        expect(strings({ ...cat, reference }, []).filter(t => HELD_BACK.test(t))).toEqual([]);
        const parts = story.filter(e => chapter4.has(e.id));
        expect(parts).toHaveLength(5);
        /* 99 is set as the ending starts, so nothing says what it goes on to show */
        const ENDING = /\bking\b|\bqueen\b|marr(y|ied)|Olan|Durai|chocobo|funeral of|burned|stab|surviv|\blive[sd]?\b|alive/i;
        expect(parts.flatMap(textOf).filter(t => ENDING.test(t))).toEqual([]);
    });

    it('FFT-05: nothing outside the manual, which has no gates, tells a turn the manual opens later', () =>
        expect(outsideManual.filter(t => TURNS.test(t))).toEqual([]));

    it('FFT-05: the status strip and the AI’s state summary tell none either, at any story value', () => {
        for (const step of STEPS) {
            const state = decodeAt(step);
            const drawn = [...(fftPack.describeState?.(state) ?? []), ...strings(packViewsFor(fftPack, state).statusStrip ?? {}, [])];
            expect(drawn.length, `story value ${step}`).toBeGreaterThan(1);
            expect(drawn.filter(t => HELD_BACK.test(t) || TURNS.test(t)), `story value ${step}`).toEqual([]);
        }
    });

    it('FFT-05: the check reads walkthrough steps, item labels and details, mission headings and chips, and its lists catch the old wording', () => {
        expect(outsideManual.some(t => t.startsWith('Equip Chemists with Potions'))).toBe(true);
        expect(outsideManual).toContain('Aries');
        expect(outsideManual.some(t => t.startsWith('The Zodiac Stone of the Goat'))).toBe(true);
        expect(outsideManual.some(t => t.startsWith('Gathering the Zodiac Stones'))).toBe(true);
        expect(outsideManual).toContain('Chapter 4 sidequests & Zodiac Stones');
        expect(outsideManual).toContain('Goland Colliery');
        expect(outsideManual.some(t => t.startsWith('In Final Fantasy Tactics (Chapter {counter:chapter})'))).toBe(true);
        for (const old of [
            'Aries (Belias)',
            'Wiegraf’s pact stone that summons the Lucavi Warlock Velius',
            'Horned Auracite seized by Dycedarg Beoulve, vessel of the Ghost of Fury Adramelk',
            'resonating with Alma and St. Ajora’s resurrection at Orbonne',
            'exposing the Glabados Church conspiracy',
            'Defeat Hashmalum & Arch Angel Altima at the Graveyard of Airships',
            'Unmasking the Shrine Knights',
            'Bed Desert / Zeltennia (Chapter 4), brought by Meliadoul when she joins Ramza.',
            'The Aquarius Zodiac Stone, and Reis restored to human form.',
        ])
            expect(HELD_BACK.test(old), old).toBe(true);
        for (const old of [
            'After Gafgarion betrays the company at Zirekile Falls',
            'Break Golgorand’s Trap & Duel Gafgarion at Lionel Gate',
            'Turn Gafgarion Back at Zirekile Falls',
            'Confront Algus at Fort Zeakden & Complete Chapter 1',
            'Defeat Izlude & Wiegraf in Orbonne Underground Book Storage',
            'Rescue Rafa from Malak at Yardow Fort City',
            'The kidnapping of Princess Ovelia, Mustadio’s Taurus stone, and Cardinal Draclau.',
            'Defeat Miluda at Thieves Fort & Wiegraf at Fovoham Windmill',
            'Avenge Teta’s death at Fort Zeakden',
            'Delita presumed dead at Zeakden',
            'Ovelia is not the real princess',
            'Simon dies in the vaults',
            'Wiegraf is slain at Riovanes',
            'Ramza is branded an outcast by the church',
            'Gafgarion switches sides at Zirekile',
            'Delita crowned at the end',
        ])
            expect(TURNS.test(old), old).toBe(true);
    });
});
