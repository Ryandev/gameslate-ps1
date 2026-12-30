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
import { openPsxDisc } from '../psx-iso.js';
import { XG_DISC_DIRS, XG_RAM, openXgDiscFs, parseXgChapterRuns } from './addresses.js';
import { XG_ALL_GROUPS, XG_TRACKED, type XgEvidenceGroup } from './evidence.js';
import { XG_CHAPTER_MISSIONS } from './items.js';
import { XG_STORY_ORDER, XG_STORY_SECTION_ID, storyEntryId } from './manual.js';
import type { XgStoryStage } from './manual-text.js';
import { xenogearsPack } from './pack.js';
import { seedXgFieldConsole } from './source.fixtures.js';
import { readXgRaw, xgState } from './source.js';

const cat = xenogearsPack.catalogue;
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
const story = section(XG_STORY_SECTION_ID).entries;

const textOf = (e: ReferenceEntry) => [
    e.title,
    e.summary ?? '',
    e.where ?? '',
    ...(e.notes ?? []),
    ...(e.rows ?? []).flatMap(r => [r.label, r.detail]),
];
const MANUAL_IDS = ['backstory', XG_STORY_SECTION_ID, 'people', 'how_to_play'];
const MANUAL = MANUAL_IDS.map(section);
const ALL_TEXT = MANUAL.flatMap(s => [s.title, s.intro ?? '', ...s.entries.flatMap(textOf)]);

/*
 * A save as the live pack reads it: the Shevat field console with its scenario value set, decoded
 * with every evidence group on (as a run that lifts the `story` group will), or with the groups
 * that ship today.
 */
function decodeAt(progress: number, groups: ReadonlySet<XgEvidenceGroup> = XG_ALL_GROUPS): GameState {
    const psx = seedXgFieldConsole();
    /* the backup copy lags in a real save: seeded apart, so a gate that follows it fails */
    psx.write(XG_RAM.fieldVarsBackup, 2, 0);
    psx.write(XG_RAM.fieldVarsLive, 2, progress);
    const raw = readXgRaw(psx.memory);
    if (!raw) throw new Error('expected a raw read');
    const state = xgState(raw, 0, groups);
    if (!state) throw new Error('expected a state');
    return state;
}

/* step n of a playthrough: the save at the first scenario value of chapter n (from 0) */
const STEPS = XG_CHAPTER_MISSIONS.map(ch => ch.startProgress);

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
 * The story's turns, each with the chapter (from 0) from which it is safe to tell, written out
 * here rather than read from manual.ts: Lahan's end (5), the forest (8), Grahf and the pirates
 * (11), Aveh's throne and Margie (16), Nisan, Citan's birthplace and Fei's capture (20), the
 * Battling title and Wiseman's part (24), the flight and the sea (28), the Thames and Ramsus's
 * attack (33), the Ethos and Zeboim (39), Shevat and the gates (47), Solaris (53). Then Disc 2's:
 * Id (55), the Wels (57), the relics (60), Mahanon (62), Merkava (64) and Fei whole again (67).
 */
const TWISTS: ReadonlyArray<readonly [number, RegExp]> = [
    [5, /in ruins|Weltall|village was attacked/i],
    [8, /Dazil|Blackmoon|crashed near Lahan/i],
    [11, /Yggdrasil|sail the sands|Guests of the pirates|hold of an Aveh sand cruiser|who Fei used to be/i],
    [13, /prince Aveh lost/i],
    [16, /thrown in with Bart|Bart['’]s by birth|Bart['’]s father|went after his cousin|Bledavik|without a throne/i],
    [20, /D Block|Nortune|win Aveh back|strange Gear|born in Solaris|Fei alone/i],
    [24, /Battling champion now|took the title from|sewers|Champion of D Block/i],
    [28, /open water|Goliath|broken out of Kislev|Far from the others/i],
    [33, /badly wounded|treat him|Thames|tracked him down/i],
    [39, /Fei healed|Babel Tower|got Fei treated|answers to Solaris|\bId\b|Behind the church/i],
    [47, /alongside Shevat|three gates|queen welcomed|joined them|save both Shevat and Nisan|Allies in the sky/i],
    [53, /out of Solaris|Citan['’]s homeland|empire behind Gebler|The empire above/i],
    [55, /Another Fei|Solaris is gone|for Solaris['’]s Emperor/i],
    [57, /turning into Wels|Weltall-2/i],
    [60, /ruins held|Anima Relics|owned up/i],
    [62, /has Elly|starship|conquer whole worlds/i],
    [64, /no longer Elly|one with Deus|made to mend|Gazel Ministry/i],
    [67, /Id and the rest of him|on ice|living in his body|lived and died before|bring Elly back/i],
];

/* each person met on the way, by bare name, and the chapter from which they may be named */
const NAMED_FROM: ReadonlyArray<readonly [string, number]> = [
    ['Elly', 7],
    ['Elhaym', 7],
    ['Grahf', 11],
    ['Bart', 13],
    ['Bartholomew', 13],
    ['Shakhan', 14],
    ['Ramsus', 14],
    ['Miang', 16],
    ['Margie', 14],
    ['Rico', 21],
    ['Wiseman', 24],
    ['Billy', 34],
    ['Primera', 34],
    ['Maria', 40],
    ['Taura', 57],
    ['Krelian', 60],
    ['Cain', 60],
    ['Deus', 62],
    ['Khan', 67],
    ['Lacan', 67],
    ['Sophia', 67],
];

/* Disc 2's turns: only the story's own Disc 2 parts may tell them, and no other string anywhere in the pack */
const HELD_BACK =
    /\bContact\b|Anti-?type|incarnation|reincarnat|\bLacan\b|\bSophia\b|split personality|Fei['’]s father|\bKhan\b|\bKim\b|Guardian Angel|double agent|\bCain\b|\bEmperor\b|\bclone\b|Wave Existence|\bAbel\b|Hyuga|Ricdeau|Id destroys|System Id|Alpha Weltall|Eldridge|embryonic/i;

/* the Backstory, shown from the start: a new or reworded line fails until someone has read it for spoilers */
const BACKSTORY_LINES = [
    'You',
    'You play Fei Fong Wong, a young painter in the mountain village of Lahan.',
    'Chief Lee, the headman, has looked after Fei for three years, since a stranger left him in Lahan.',
    'Where he came from, Fei can’t say: his memory of it is gone.',
    'The war on Ignas',
    'Gears settle the war on Ignas: towering machines, fought from inside, that the Ethos church recovers from ancient ruins.',
    'The war is between Aveh and Kislev, the continent’s two nations, and it is older than anyone living.',
    'Gebler fights on Aveh’s side.',
    'Lahan',
    'Fei’s home, a village in the hills near the Kislev border.',
    'Two of his friends there are about to marry.',
    'Up the mountain path lives Citan, the village doctor.',
];

const told = (t: string, step: number) =>
    TWISTS.some(([from, re]) => step < from && re.test(t)) || NAMED_FROM.some(([n, from]) => step < from && new RegExp(`\\b${n}\\b`).test(t));

describe("XG-01: Ref reads like the game's manual", () => {
    it('XG-01: keeps the pack’s own sections, then the manual’s in a manual’s order', () =>
        expect(sections.map(s => s.id)).toEqual(['deathblow_system', 'gear_tuning', 'anima_omnigears', 'missables_checklist', ...MANUAL_IDS]));

    it('XG-01: leaves no TODO in any entry', () => expect(ALL_TEXT.filter(t => /TODO/.test(t))).toEqual([]));

    it('XG-01: gives every person a one-line summary of 90 characters at most, without their own name', () => {
        const people = section('people').entries;
        for (const e of people) expect(e.summary, e.id).toMatch(/^[^\n]{1,90}$/);
        const names = (e: ReferenceEntry) => (e.title.split(',')[0] ?? e.title).split(' ');
        const naming = (e: ReferenceEntry) => names(e).some(n => new RegExp(`\\b${n}\\b`).test(e.summary ?? ''));
        expect(people.filter(naming).map(e => e.id)).toEqual([]);
        expect(naming({ id: 'x', title: 'Rico, the champion', summary: 'Rico is big.' })).toBe(true);
    });

    it('XG-01: titles each part apart', () => expect(new Set(story.map(e => e.title)).size).toBe(story.length));

    it('XG-01: the pack’s text gives no gated title away', () => expect(spoilerProblems(cat)).toEqual([]));

    /* the save screen's chapter titles are the game's text (data-licensing.md), read from the
       player's disc: no entry of the manual is titled by one, nor quotes a title of three words or more */
    const cd1 = process.env['XG_CD1_ROM'];
    it.skipIf(!cd1)('XG-01: titles nothing in the manual by a chapter title on the player’s disc', () => {
        const fd = fs.openSync(cd1 ?? '', 'r');
        try {
            const input = {
                name: path.basename(cd1 ?? ''),
                size: fs.fstatSync(fd).size,
                read(offset: number, length: number) {
                    const buf = new Uint8Array(length);
                    const n = fs.readSync(fd, buf, 0, length, offset);
                    return n === length ? buf : buf.subarray(0, n);
                },
            };
            const disc = openPsxDisc(input);
            if (!disc) throw new Error('failed to open XG_CD1_ROM');
            const raw = openXgDiscFs(disc).readFile(XG_DISC_DIRS.textTables, 1);
            if (!raw) throw new Error('no chapter titles on the disc');
            const words = (t: string) => t.toLowerCase().split(/[^a-z’']+/).filter(w => w.length > 0);
            const titles = parseXgChapterRuns(raw).map(r => words(r.title));
            expect(titles).toHaveLength(68);
            /* the chapters every gate counts, as the disc's save-block titles start them */
            expect(parseXgChapterRuns(raw).map(r => r.startProgress)).toEqual(XG_CHAPTER_MISSIONS.map(c => c.startProgress));
            const runsOf3 = (w: readonly string[]) => w.slice(0, -2).map((_, i) => w.slice(i, i + 3).join(' '));
            const titled = MANUAL.flatMap(sec => [sec.title, ...sec.entries.map(e => e.title)]).map(words);
            const discRuns = new Set(titles.flatMap(runsOf3));
            expect(titled.filter(t => titles.some(d => d.join(' ') === t.join(' ')) || runsOf3(t).some(r => discRuns.has(r))).map(t => t.join(' '))).toEqual([]);
            const text = ` ${words(ALL_TEXT.join(' ')).join(' ')} `;
            expect(titles.filter(d => d.length >= 3 && text.includes(` ${d.join(' ')} `)).map(d => d.join(' '))).toEqual([]);
        } finally {
            fs.closeSync(fd);
        }
    });
});

describe('XG-02: the story so far opens chapter by chapter, on both discs', () => {
    it('XG-02: tells the parts in the chapters’ order', () =>
        expect(story.map(e => e.id)).toEqual(
            (['lahan', 'forest', 'desert', 'aveh', 'nisan', 'kislev', 'goliath', 'thames', 'ethos', 'shevat', 'solaris', 'id', 'wels', 'relics', 'mahanon', 'merkava', 'xenogears'] as const).map(storyEntryId),
        ));

    /* the chapter each part opens at, and that chapter's first scenario value on the disc, written out */
    const OPENS: ReadonlyArray<readonly [XgStoryStage, number, number]> = [
        ['lahan', 5, 24],
        ['forest', 8, 33],
        ['desert', 11, 48],
        ['aveh', 16, 75],
        ['nisan', 20, 99],
        ['kislev', 24, 120],
        ['goliath', 28, 139],
        ['thames', 33, 149],
        ['ethos', 39, 169],
        ['shevat', 47, 208],
        ['solaris', 53, 241],
        ['id', 55, 249],
        ['wels', 57, 263],
        ['relics', 60, 288],
        ['mahanon', 62, 295],
        ['merkava', 64, 310],
        ['xenogears', 67, 340],
    ];

    it.each(OPENS)('XG-02: %s opens at chapter %i (scenario value %i), and not one value before', (stage, chapter, progress) => {
        const e = entry(XG_STORY_SECTION_ID, storyEntryId(stage));
        expect(XG_CHAPTER_MISSIONS[chapter]?.startProgress).toBe(progress);
        expect(reveal(e, decodeAt(progress))).toBe('met');
        expect(reveal(e, decodeAt(progress - 1))).toBe('unmet');
    });

    it('XG-02: with the shipped evidence groups every part is open late in the game, and none at the start', () => {
        const late = decodeAt(353, XG_TRACKED);
        const start = decodeAt(0, XG_TRACKED);
        for (const e of story) {
            expect(views(e, late), e.id).toEqual(['shown', 'shown', 'shown']);
            expect(reveal(e, start), e.id).toBe('unmet');
            expect(views(e, start), e.id).toEqual(['withheld', 'masked', 'shown']);
        }
    });

    it('XG-02: a scenario value left unread opens no part: a "?" at level 2, nothing at level 1', () => {
        const unread = decodeAt(353, new Set([...XG_TRACKED].filter(g => g !== 'story')));
        expect(unread.counters?.['chapter']).toBeUndefined();
        for (const e of story) {
            expect(reveal(e, unread), e.id).toBe('unknown');
            expect(views(e, unread), e.id).toEqual(['withheld', 'masked', 'shown']);
        }
    });

    it('XG-02: at every chapter of a playthrough, nothing shown tells a turn the save hasn’t reached', () => {
        const leaks: string[] = [];
        STEPS.forEach((progress, step) => {
            const s = decodeAt(progress);
            expect(s.counters?.['chapter'], `chapter at ${progress}`).toBe(step);
            for (const sec of MANUAL) {
                for (const e of sec.entries) {
                    if (reveal(e, s) !== 'met') continue;
                    for (const t of textOf(e)) if (told(t, step)) leaks.push(`${step} ${e.id}: ${t}`);
                }
            }
        });
        expect(leaks).toEqual([]);
    });

    it('XG-02, XG-03: once shown at a chapter, an entry stays shown at every later one, and all are shown by the end', () => {
        const closed: string[] = [];
        const shown = new Set<string>();
        STEPS.forEach((progress, step) => {
            const s = decodeAt(progress);
            for (const e of MANUAL.flatMap(sec => sec.entries)) {
                if (reveal(e, s) === 'met') shown.add(e.id);
                else if (shown.has(e.id)) closed.push(`${step} ${e.id}`);
            }
        });
        expect(closed).toEqual([]);
        expect(shown.size).toBe(MANUAL.flatMap(sec => sec.entries).length);
    });

    it('XG-02: the twist and name lists catch every line of each part at its own chapter, so a reworded line can’t slip past them', () => {
        const AT: Readonly<Record<XgStoryStage, number>> = { lahan: 5, forest: 8, desert: 11, aveh: 16, nisan: 20, kislev: 24, goliath: 28, thames: 33, ethos: 39, shevat: 47, solaris: 53, id: 55, wels: 57, relics: 60, mahanon: 62, merkava: 64, xenogears: 67 };
        /* lines that tell nothing a player hasn't been shown by then */
        const PLAIN = new Set(['', 'The road west', 'Through the forest', 'A world falling sick', 'A wreck from the stars', 'What people were made for', 'One Fei']);
        const uncaught: string[] = [];
        for (const stage of XG_STORY_ORDER) {
            const at = AT[stage];
            const res = [...TWISTS.filter(([f]) => f === at).map(([, re]) => re), ...NAMED_FROM.filter(([, f]) => f === at).map(([n]) => new RegExp(`\\b${n}\\b`))];
            for (const t of textOf(entry(XG_STORY_SECTION_ID, storyEntryId(stage)))) if (!PLAIN.has(t) && !res.some(re => re.test(t))) uncaught.push(`${stage}: ${t}`);
        }
        expect(uncaught).toEqual([]);
        expect(XG_STORY_ORDER).toHaveLength(Object.keys(AT).length);
        /* and the sweep's own check fires on a line told a chapter early */
        expect(told('Fei is out on the open water.', 27)).toBe(true);
        expect(told('Fei is out on the open water.', 28)).toBe(false);
    });

    it('XG-02: no section’s heading or intro, always drawn, tells anything of the story', () => {
        expect(sections.flatMap(s => [s.title, s.intro ?? '']).filter(t => told(t, 0))).toEqual([]);
        const s = section(XG_STORY_SECTION_ID);
        expect([s.title, s.intro]).toEqual(['The Story So Far', 'The story on both discs, each part once your save has reached the chapter after it.']);
    });
});

describe('XG-03: characters: Fei and Citan from the start, the rest as the story reaches them', () => {
    it('XG-03: names the cast in the order the story meets them', () =>
        expect(section('people').entries.map(e => e.title)).toEqual([
            'Fei Fong Wong',
            'Citan Uzuki',
            'Elly, the Gebler officer',
            'Grahf, the man in black',
            'Bart, the desert pirate',
            'Shakhan, who holds Aveh',
            'Ramsus, the Gebler commander',
            'Miang, Ramsus’s aide',
            'Margie, Bart’s cousin',
            'Rico, the Battling champion',
            'Wiseman, the masked fighter',
            'Billy, the Etone',
            'Maria, Seibzehn’s pilot',
        ]));

    it('XG-03: shows Fei and Citan from the start, at every level, and nothing of Citan’s birthplace', () => {
        const s = decodeAt(0);
        for (const id of ['person_fei', 'person_citan']) {
            expect(entry('people', id).revealWhen, id).toBeUndefined();
            expect(views(entry('people', id), s), id).toEqual(['shown', 'shown', 'shown']);
        }
        expect(textOf(entry('people', 'person_citan')).filter(t => /Solaris/.test(t))).toEqual([]);
    });

    /* each person met on the way, the chapter after their first scene, and its first scenario value */
    const MEETS: ReadonlyArray<readonly [string, number, number]> = [
        ['elly', 7, 31],
        ['grahf', 11, 48],
        ['bart', 13, 60],
        ['shakhan', 14, 65],
        ['ramsus', 14, 65],
        ['miang', 16, 75],
        ['margie', 14, 65],
        ['rico', 21, 108],
        ['wiseman', 24, 120],
        ['billy', 34, 152],
        ['maria', 40, 175],
    ];

    it.each(MEETS)('XG-03: %s shows from chapter %i (scenario value %i), and not one value before', (id, chapter, progress) => {
        const e = entry('people', `person_${id}`);
        expect(XG_CHAPTER_MISSIONS[chapter]?.startProgress).toBe(progress);
        expect(reveal(e, decodeAt(progress))).toBe('met');
        expect(reveal(e, decodeAt(progress - 1))).toBe('unmet');
        expect(views(e, decodeAt(progress - 1, XG_TRACKED))).toEqual(['withheld', 'masked', 'shown']);
        expect(views(e, decodeAt(progress, XG_TRACKED))).toEqual(['shown', 'shown', 'shown']);
    });

    it('XG-03: the name list covers every person who waits', () =>
        expect(section('people').entries.filter(e => e.revealWhen).map(e => e.title.split(',')[0] ?? e.title).sort()).toEqual(
            NAMED_FROM.map(([n]) => n).filter(n => !['Elhaym', 'Bartholomew', 'Primera', 'Taura', 'Krelian', 'Cain', 'Deus', 'Khan', 'Lacan', 'Sophia'].includes(n)).sort(),
        ));
    it('XG-03: says only these lines of each person, so a new or reworded line fails until someone has read it for spoilers at that person’s chapter', () => {
        const LINES: Readonly<Record<string, readonly string[]>> = {
            fei: ['Fei Fong Wong', 'The young man you play: a painter, and quick with his fists.'],
            citan: ['Citan Uzuki', 'The village doctor and Fei’s friend, whose house stands up the mountain.'],
            elly: ['Elly, the Gebler officer', 'A Gebler pilot, flying the Gear Vierge.', 'Elly is short for Elhaym.'],
            grahf: ['Grahf, the man in black', 'Fei first crosses him out in the desert.'],
            bart: ['Bart, the desert pirate', 'Captain of the Yggdrasil’s pirates, and the prince Aveh lost.', 'He fights with a whip.'],
            shakhan: ['Shakhan, who holds Aveh', 'He sits on Aveh’s throne, with Gebler behind him.'],
            ramsus: ['Ramsus, the Gebler commander', 'Gebler takes its orders from him.', 'His full name is Kahran Ramsus.'],
            miang: ['Miang, Ramsus’s aide', 'She heals her commander in battle.'],
            margie: ['Margie, Bart’s cousin', 'Shakhan keeps her prisoner in Fatima Castle.'],
            rico: ['Rico, the Battling champion', 'D Block’s Gear Battling champion when Fei is brought there.'],
            wiseman: ['Wiseman, the masked fighter', 'Fei owes his years in Lahan to him: he is the one who left Fei there.'],
            billy: ['Billy, the Etone', 'An Ethos priest who hunts Wels.', 'He looks after his little sister, Primera.'],
            maria: ['Maria, Seibzehn’s pilot', 'A girl of Shevat; the giant Gear Seibzehn answers to her.'],
        };
        expect(Object.fromEntries(section('people').entries.map(e => [e.id.replace(/^person_/, ''), textOf(e).filter(t => t !== '')]))).toEqual(LINES);
    });
});

describe('XG-04: how to play gives the PlayStation’s buttons the manual and a second source agree on', () => {
    it('XG-04: gives exactly these buttons', () => {
        expect(entry('how_to_play', 'how_controls').rows?.map(r => `${r.label}: ${r.detail}`)).toEqual([
            'Walk: Directional buttons',
            'Talk: Cross',
            'Look at things: Cross',
            'Confirm: Cross',
            'Run: Hold Circle',
            'Jump: Triangle',
            'A running jump goes further: Triangle',
            'The menu: Square',
            'Turn the camera an eighth of a turn: L1 and R1',
            'Show or hide the small World Map: Select',
            'Pause: Start',
            'The whole party in or out of their Gears: L2 and R2 together',
        ]);
        expect(entry('how_to_play', 'how_fighting').rows?.map(r => `${r.label}: ${r.detail}`)).toEqual(['Weak blow, 1 AP: Triangle', 'Fierce blow, 3 AP: Cross']);
    });

    it('XG-04: names the strong blow and the turn-ending button nowhere, and no button outside its row but the camera’s', () => {
        const prose = section('how_to_play').entries.flatMap(e => [e.title, e.summary ?? '', ...(e.notes ?? [])]);
        expect(prose.filter(t => /strong|\b(Cross|Circle|Square|Triangle|Select|Start|L2|R2)\b/i.test(t))).toEqual([]);
        expect(section('how_to_play').entries.flatMap(e => e.rows ?? []).filter(r => /strong|2 AP|end.*turn/i.test(`${r.label} ${r.detail}`))).toEqual([]);
    });

    it('XG-04: the Backstory says only these lines, all of them shown from the start', () =>
        expect(section('backstory').entries.flatMap(textOf).filter(t => t !== '')).toEqual(BACKSTORY_LINES));

    it('XG-04: shows all of How to Play and the Backstory from the start', () =>
        expect([...section('how_to_play').entries, ...section('backstory').entries].filter(e => e.revealWhen).map(e => e.id)).toEqual([]));
});

describe('XG-28: what the pack shows from the first minutes', () => {
    /* late places, people grown and Gears changed: each in a Ref entry or a side quest, whose name the app can't
     * hold back by itself, for it isn't the place's whole name */
    const LATE = /Shevat|Lighthouse|Duneman|Emeralda|Omnigear|El-|Weltall-2|Disc 2|Anima|Bethlehem|Snowfield|Deus|Taura/;
    const shownAt = (progress: number) => {
        const state = decodeAt(progress);
        const ctx = createEvaluationContext(cat, state);
        const open = (e: { revealWhen?: Parameters<typeof evaluate>[0] | undefined }) =>
            !e.revealWhen || evaluate(e.revealWhen, state, ctx) === 'met';
        const own = sections.filter(s => !MANUAL_IDS.includes(s.id));
        const side = cat.missions.filter(m => m.group === 'side');
        const sideNotes = (cat.missionSections ?? []).filter(s => side.some(m => m.section === s.section));
        return [
            ...own.flatMap(s => [s.title, s.intro ?? '', ...s.entries.filter(open).flatMap(textOf)]),
            ...side.filter(open).map(m => m.title),
            ...sideNotes.flatMap(s => [s.section, s.note ?? '']),
        ];
    };

    it('XG-28: Ref and Side Quests name nothing late in Lahan, and still tell of the badge to be missed there', () => {
        const shown = shownAt(3);
        expect(shown.length).toBeGreaterThan(5);
        expect(shown.filter(t => LATE.test(t))).toEqual([]);
        expect(shown.some(t => /RPS Badge: win 5 straight rounds in Lahan Village/.test(t))).toBe(true);
        /* an accessory sold and won on Disc 1: told then, not on Disc 2 */
        expect(shown.some(t => /arena gives one once/.test(t))).toBe(true);
    });

    it('XG-28: each opens as the story gets there, and all are open on Disc 2', () => {
        const names = (progress: number) => shownAt(progress).filter(t => /Three Rocks|Duneman|Lighthouse &|Every Omnigear/.test(t));
        expect(names(174)).toEqual([]);
        expect(names(175)).toEqual(['Shevat’s Three Rocks & the Hidden Room']);
        expect(names(187)).toHaveLength(2);
        expect(names(240)).toHaveLength(2);
        expect(names(241)).toHaveLength(4);
    });
});

describe('XG-05: the rest of the pack keeps back what the manual does', () => {
    /* every string the pack draws, but ids, conditions and pictures */
    const SKIP = new Set(['id', 'icon', 'flag', 'counter', 'has', 'locationId', 'item', 'needs', 'slots', 'counters', 'location']);
    const CONDITIONS = new Set(['done', 'revealWhen', 'collectedBy', 'when', 'availableWhen', 'hiddenWhen', 'failed']);
    function strings(v: unknown, out: string[]): string[] {
        if (typeof v === 'string') out.push(v);
        else if (Array.isArray(v)) for (const x of v) strings(x, out);
        else if (v && typeof v === 'object') {
            for (const [k, x] of Object.entries(v)) if (!SKIP.has(k) && !CONDITIONS.has(k)) strings(x, out);
        }
        return out;
    }

    it('XG-05: nothing but the story’s own Disc 2 parts tells that disc’s turns, and none of them how the game ends', () => {
        const disc2 = new Set((['id', 'wels', 'relics', 'mahanon', 'merkava', 'xenogears'] as const).map(storyEntryId));
        const reference = sections.map(s => ({ ...s, entries: s.entries.filter(e => !disc2.has(e.id)) }));
        expect(strings({ ...cat, reference }, []).filter(t => HELD_BACK.test(t))).toEqual([]);
        const parts = story.filter(e => disc2.has(e.id));
        expect(parts).toHaveLength(6);
        /* the last chapter starts before the last dungeon, so nothing says what comes of it */
        const ENDING = /Uro?bolus|Urobolus|Ouroboros|Deus (is|was) (dead|destroyed|beaten)|Elly is (back|free|safe)|higher plane|Krelian (stays|forgiv)/i;
        expect(parts.flatMap(textOf).filter(t => ENDING.test(t))).toEqual([]);
    });

    it('XG-05: the status strip and the AI’s state summary tell none either, late in the game', () => {
        const state = decodeAt(340);
        const drawn = [...(xenogearsPack.describeState?.(state) ?? []), ...strings(packViewsFor(xenogearsPack, state).statusStrip ?? {}, [])];
        expect(drawn.length).toBeGreaterThan(1);
        expect(drawn.filter(t => HELD_BACK.test(t))).toEqual([]);
    });

    it('XG-05: the check reads walkthrough steps, item details and chips, and its list catches the old wording', () => {
        const all = strings(cat, []);
        expect(all.some(t => t.startsWith('Before climbing Mountain Path'))).toBe(true);
        expect(all.some(t => t.startsWith('Martial artist and painter of Lahan'))).toBe(true);
        expect(all).toContain('Next objective & missables here');
        expect(HELD_BACK.test('Contact of the Zohar Modifier')).toBe(true);
        expect(HELD_BACK.test('Antitype bound to Fei across incarnations')).toBe(true);
        expect(HELD_BACK.test('escape Solaris as Id destroys Etrenank')).toBe(true);
        expect(HELD_BACK.test('Weltall-2 (with System Id)')).toBe(true);
        expect(HELD_BACK.test('Confront Grahf and Alpha Weltall')).toBe(true);
    });
});
