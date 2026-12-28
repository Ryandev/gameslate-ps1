import {
    createEvaluationContext,
    evaluate,
    referenceFound,
    spoilerView,
    type GameState,
    type ReferenceEntry,
} from '@gameslate/sdk';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ADDR } from './addresses.js';
import { ccExtractor } from './assets.js';
import { CC_ALL_GROUPS, CC_TRACKED, type CcEvidenceGroup } from './evidence.js';
import { seedActiveFieldConsole } from './field.fixtures.js';
import { CC_STORY_SECTION_ID, storyEntryId } from './manual.js';
import type { CcStoryStage } from './manual-text.js';
import { CC_CHARACTERS } from './characters.js';
import { ccPack } from './pack.js';
import { CC_MAP_LOCATIONS } from './places.js';
import { ccSession } from './source.js';

const cat = ccPack.catalogue;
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
const story = section(CC_STORY_SECTION_ID).entries;

const textOf = (e: ReferenceEntry) => [
    e.title,
    e.summary ?? '',
    e.where ?? '',
    ...(e.notes ?? []),
    ...(e.rows ?? []).flatMap(r => [r.label, r.detail]),
];
const MANUAL_IDS = ['backstory', CC_STORY_SECTION_ID, 'people', 'bosses', 'how_to_play'];
const MANUAL = MANUAL_IDS.map(section);
const ALL_TEXT = MANUAL.flatMap(s => [s.title, s.intro ?? '', ...s.entries.flatMap(textOf)]);

/*
 * The SCENARIO value each save-screen chapter (from 1) starts at, written out here rather than
 * read from missions.ts: map.test.ts checks missions.ts's against the player's disc.
 */
const CHAPTER_START = [
    0, 8, 16, 24, 26, 28, 30, 36, 52, 64, 72, 80, 92, 100, 108, 112, 116, 124, 128, 140, 144, 156, 164, 172, 184, 195, 202,
] as const;
const startOf = (chapter: number) => {
    const v = CHAPTER_START[chapter - 1];
    if (v === undefined) throw new Error(`no chapter ${chapter}`);
    return v;
};

/*
 * A save as the live pack reads it: fake console memory on a field map, its SCENARIO and New
 * Game+ mode, decoded with every evidence group on (as a run that lifts them will), or with the
 * groups that ship today.
 */
function decodeSave(scenario: number, opts: { newGamePlus?: boolean; groups?: ReadonlySet<CcEvidenceGroup> } = {}): GameState {
    const psx = seedActiveFieldConsole();
    psx.write(ADDR.SCENARIO, 2, scenario);
    psx.write(ADDR.NEW_GAME_PLUS_MODE, 2, opts.newGamePlus ? 2 : 0);
    const s = ccSession(psx.memory, opts.groups ?? CC_ALL_GROUPS).poll();
    if (!s) throw new Error('expected a state');
    return s;
}
const atChapter = (chapter: number) => decodeSave(startOf(chapter));
/* the last SCENARIO value before chapter `n` starts */
const beforeChapter = (chapter: number) => decodeSave(startOf(chapter) - 1);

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
 * The turns of the story, each with the chapter (from 1) from which it is safe to tell, or `NG`
 * for those told only once the game has been finished. One list, shared by the playthrough sweep
 * and the whole-pack scan (CC-06).
 */
const NG = 99;
/*
 * Turns, not places: the places (the Temporal Vortex, the Dead Sea, Chronopolis, Terra Tower) are
 * drawn by the missions and the places list from the start, the two worlds are the manual's own
 * premise, and the manual's opening names FATE and the Frozen Flame; what they are is the turn.
 */
const SWAP = /swap|switch(es|ed)? bodies|\bbody\b|Lynx’s (form|shape)|in Lynx|as Lynx|\bstab/i;
const TWISTS: ReadonlyArray<readonly [number, RegExp]> = [
    [6, /grave|drown|tomb/i],
    [9, /poison|\bsplit/i],
    [15, SWAP],
    [18, /vanished/i],
    [20, /Garai’s/],
    [21, /Miguel/i],
    [24, /fake Serge|at his side/i],
    [25, /own body|leaves the party/i],
    [26, /FATE|\bcoma\b|research|reunite/],
    /* Starky is a roster name, drawn from the start */
    [27, /\bfly|flies|flying|wake Kid|woken/i],
    [NG, /Time Devourer|Dragon God/i],
];
/* twists with fewer than three sources: never told at all */
const UNTOLD = /Schala|clone|Belthasar|father|Wazuki|Arbiter|Lavos|interface/i;

/* each step a save at the start of the next chapter, as a playthrough reaches them */
const STEPS: readonly number[] = Array.from({ length: 27 }, (_, i) => i + 1);

describe("CC-01: Ref reads like the game's manual", () => {
    it('CC-01: keeps the pack’s own places, then the manual’s sections in a manual’s order', () =>
        expect(sections.map(s => s.id)).toEqual(['places', ...MANUAL_IDS]));

    it('CC-01: leaves no TODO in any entry', () => expect(ALL_TEXT.filter(t => /TODO/.test(t))).toEqual([]));

    it('CC-01: gives every person a one-line summary of 80 characters at most, without their own name', () => {
        const people = section('people').entries;
        for (const e of people) expect(e.summary, e.id).toMatch(/^[^\n]{1,80}$/);
        const name = (e: ReferenceEntry) => e.title.split(',')[0] ?? e.title;
        const naming = (e: ReferenceEntry) => new RegExp(`\\b${name(e)}\\b`, 'i').test(e.summary ?? '');
        expect(people.filter(naming).map(e => e.id)).toEqual([]);
        expect(naming({ id: 'x', title: 'Harle, the jester', summary: 'Harle is a jester.' })).toBe(true);
    });

    it('CC-01: titles each part apart', () => expect(new Set(story.map(e => e.title)).size).toBe(story.length));

    /* the save screen's chapter titles are the game's text (data-licensing.md), read from the
       player's disc: no part of the manual is titled by one, nor quotes one */
    const cd1 = process.env.CC_CD1_ROM;
    it.skipIf(!cd1)('CC-01: titles nothing in the manual by a chapter title on the player’s disc', () => {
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
            const out = ccExtractor().buildAsset('chapters', [input]);
            const labels = out.flatMap(o => (o.kind === 'labels' ? Object.values(o.missions ?? {}) : []));
            expect(labels).toHaveLength(27);
            /* each title is "Place - — tagline": neither half may be a manual title or sit in its text */
            const halves = labels.flatMap(l => l.split(/\s*-\s*—\s*/)).map(h => h.trim().replace(/\.+$/, '').toLowerCase());
            const titled = MANUAL.flatMap(sec => [sec.title, ...sec.entries.map(e => e.title)]).map(t => t.toLowerCase());
            expect(titled.filter(t => halves.includes(t))).toEqual([]);
            /* nor follows one with a word changed: no title shares a run of three words with a half */
            const runsOf3 = (t: string) => {
                const w = t.split(/[^a-z’']+/).filter(x => x.length > 0);
                return w.slice(0, -2).map((_, i) => w.slice(i, i + 3).join(' '));
            };
            const halfRuns = new Set(halves.flatMap(runsOf3));
            expect(titled.filter(t => runsOf3(t).some(r => halfRuns.has(r)))).toEqual([]);
            const taglines = labels.map(l => l.split('—')[1]?.trim().replace(/\.+$/, '').toLowerCase() ?? '').filter(t => t.length > 0);
            expect(taglines).toHaveLength(27);
            const text = ALL_TEXT.join('\n').toLowerCase();
            expect(taglines.filter(t => text.includes(t))).toEqual([]);
        } finally {
            fs.closeSync(fd);
        }
    });
});

describe('CC-02: the story so far opens by the save’s chapter', () => {
    it('CC-02: tells the parts in the chapters’ order', () =>
        expect(story.map(e => e.id)).toEqual(
            (
                [
                    'dream',
                    'arni',
                    'crossing',
                    'grave',
                    'termina',
                    'manor',
                    'guldove',
                    'ghost-ship',
                    'dragonia',
                    'stranger',
                    'masamune',
                    'dead-sea',
                    'porre',
                    'restored',
                    'chronopolis',
                    'terra-tower',
                    'ending',
                ] as const
            ).map(storyEntryId),
        ));

    /* the chapter (from 1) each part opens at, written out */
    const OPENS: ReadonlyArray<readonly [CcStoryStage, number]> = [
        ['arni', 3],
        ['crossing', 4],
        ['grave', 6],
        ['termina', 8],
        ['manor', 9],
        ['guldove', 11],
        ['ghost-ship', 13],
        ['dragonia', 15],
        ['stranger', 18],
        ['masamune', 20],
        ['dead-sea', 21],
        ['porre', 24],
        ['restored', 25],
        ['chronopolis', 26],
        ['terra-tower', 27],
    ];

    it('CC-02: tells the opening dream from the start, at every level', () => {
        const e = entry(CC_STORY_SECTION_ID, storyEntryId('dream'));
        expect(e.revealWhen).toBeUndefined();
        expect(views(e, atChapter(1))).toEqual(['shown', 'shown', 'shown']);
    });

    it.each(OPENS)('CC-02: %s opens at chapter %i, and not one SCENARIO step before', (stage, chapter) => {
        const e = entry(CC_STORY_SECTION_ID, storyEntryId(stage));
        expect(reveal(e, atChapter(chapter))).toBe('met');
        expect(reveal(e, beforeChapter(chapter))).toBe('unmet');
    });

    it('CC-02: the ending opens only on a New Game+ save, not at the last chapter’s end', () => {
        const e = entry(CC_STORY_SECTION_ID, storyEntryId('ending'));
        expect(reveal(e, decodeSave(startOf(27) + 6))).toBe('unmet');
        expect(reveal(e, decodeSave(0, { newGamePlus: true }))).toBe('met');
    });

    it('CC-02, CC-03, CC-05: a New Game+ save, back at chapter 1, keeps every part, person and boss open', () => {
        const s = decodeSave(0, { newGamePlus: true });
        expect(MANUAL.flatMap(sec => sec.entries).filter(e => reveal(e, s) !== 'met').map(e => e.id)).toEqual([]);
    });

    /* others the sources name (a smith, a guide, a ghost, a ship); those the story never names may be named nowhere */
    const SIDE_CAST = ['Zelbess', 'Zappa', 'Dario', 'Macha', 'Steena', 'Sprigg', 'Nikki', 'Pierre', 'Solt', 'Peppor', 'Radius', 'Garai', 'Miguel', 'Grobyc', 'Guillot'];
    it('CC-03: at every step, a person or boss shown names someone else only once a shown part of the story has', () => {
        const early: string[] = [];
        for (const chapter of STEPS) {
            const s = atChapter(chapter);
            const told = story.filter(e => reveal(e, s) === 'met').flatMap(textOf).join('\n');
            for (const e of MANUAL.filter(sec => sec.id !== CC_STORY_SECTION_ID).flatMap(sec => sec.entries)) {
                if (reveal(e, s) !== 'met') continue;
                for (const name of SIDE_CAST) {
                    if (textOf(e).some(t => t.includes(name)) && !told.includes(name)) early.push(`${chapter} ${e.id}: ${name}`);
                }
            }
        }
        expect(early).toEqual([]);
        /* and the story names some of them, so the check has something to find */
        const named = SIDE_CAST.filter(n => story.flatMap(textOf).some(t => t.includes(n)));
        expect(named).toEqual(expect.arrayContaining(['Zelbess', 'Solt', 'Radius', 'Garai', 'Grobyc']));
    });

    it.each(OPENS)('CC-02: as shipped, %s opens at chapter %i, and until then waits: "?" at level 2, nothing at level 1', (stage, chapter) => {
        const e = entry(CC_STORY_SECTION_ID, storyEntryId(stage));
        const shipped = (scenario: number) => decodeSave(scenario, { groups: CC_TRACKED });
        expect(views(e, shipped(startOf(chapter)))).toEqual(['shown', 'shown', 'shown']);
        expect(views(e, shipped(startOf(chapter) - 1))).toEqual(['withheld', 'masked', 'shown']);
    });

    it('CC-02, CC-05: as shipped, the ending and the last bosses wait for a New Game+ save, or the Reveal', () => {
        const entries = MANUAL.flatMap(sec => sec.entries);
        const last = decodeSave(startOf(27), { groups: CC_TRACKED });
        const waits = entries.filter(e => views(e, last)[0] !== 'shown');
        expect(waits.map(e => e.id)).toEqual([storyEntryId('ending'), 'boss_dragon-god', 'boss_time-devourer']);
        for (const e of waits) expect(views(e, last), e.id).toEqual(['withheld', 'masked', 'shown']);
        const again = decodeSave(0, { newGamePlus: true, groups: CC_TRACKED });
        expect(entries.filter(e => views(e, again)[0] !== 'shown')).toEqual([]);
    });

    it('CC-02: at every step of a playthrough, nothing shown tells a turn the save hasn’t reached', () => {
        const leaks: string[] = [];
        for (const chapter of STEPS) {
            const s = atChapter(chapter);
            for (const sec of MANUAL) {
                for (const e of sec.entries) {
                    if (reveal(e, s) !== 'met') continue;
                    for (const t of textOf(e)) {
                        for (const [from, re] of TWISTS) if (chapter < from && re.test(t)) leaks.push(`${chapter} ${e.id}: ${t}`);
                    }
                }
            }
        }
        expect(leaks).toEqual([]);
    });

    it('CC-02, CC-03, CC-05: once shown at a step of the playthrough, an entry stays shown at every later step', () => {
        const closed: string[] = [];
        const shown = new Set<string>();
        for (const chapter of STEPS) {
            const s = atChapter(chapter);
            for (const e of MANUAL.flatMap(sec => sec.entries)) {
                const met = reveal(e, s) === 'met';
                if (met) shown.add(e.id);
                else if (shown.has(e.id)) closed.push(`${chapter} ${e.id}`);
            }
        }
        expect(closed).toEqual([]);
        /* all but what waits for New Game+: the ending and the last boss */
        const all = MANUAL.flatMap(sec => sec.entries.map(e => e.id));
        expect(all.filter(id => !shown.has(id))).toEqual([storyEntryId('ending'), 'boss_dragon-god', 'boss_time-devourer']);
    });

    it('CC-02: the twist list catches a line of each part it gates, so a reworded part can’t slip past it', () => {
        const caught = (stage: CcStoryStage, from: number) =>
            textOf(entry(CC_STORY_SECTION_ID, storyEntryId(stage))).some(t => TWISTS.some(([f, re]) => f === from && re.test(t)));
        expect(caught('grave', 6)).toBe(true);
        expect(caught('manor', 9)).toBe(true);
        expect(caught('dragonia', 15)).toBe(true);
        expect(textOf(entry(CC_STORY_SECTION_ID, storyEntryId('dragonia'))).some(t => SWAP.test(t))).toBe(true);
        expect(caught('stranger', 18)).toBe(true);
        expect(caught('masamune', 20)).toBe(true);
        expect(caught('dead-sea', 21)).toBe(true);
        expect(caught('porre', 24)).toBe(true);
        expect(caught('restored', 25)).toBe(true);
        expect(caught('chronopolis', 26)).toBe(true);
        expect(caught('terra-tower', 27)).toBe(true);
        expect(caught('ending', NG)).toBe(true);
    });

    it('CC-02: tells none of the twists fewer than three sources back (Kid’s origin, who Lynx was, who planned it)', () =>
        expect(ALL_TEXT.filter(t => UNTOLD.test(t))).toEqual([]));

    it('CC-02: the sections’ headings and intros, always drawn, tell nothing of the story', () =>
        expect(MANUAL.flatMap(s => [s.title, s.intro ?? '']).filter(t => TWISTS.some(([, re]) => re.test(t)))).toEqual([]));
});

describe('CC-03: characters: Serge, Kid and Lynx from the start, the rest once met', () => {
    it('CC-03: shows Serge, Kid, Lynx and Viper from the start, at every level', () => {
        const s = decodeSave(0, { groups: CC_TRACKED });
        for (const id of ['person_serge', 'person_kid', 'person_lynx', 'person_viper']) {
            expect(entry('people', id).revealWhen, id).toBeUndefined();
            expect(views(entry('people', id), s), id).toEqual(['shown', 'shown', 'shown']);
        }
    });

    /* each person met later and the chapter (from 1) they may be named from, written out */
    const MET = [
        ['person_leena', 3],
        ['person_poshul', 3],
        ['person_karsh', 6],
        ['person_guile', 8],
        ['person_riddel', 8],
        ['person_glenn', 8],
        ['person_harle', 9],
        ['person_marcy', 9],
        ['person_korcha', 10],
        ['person_fargo', 12],
        ['person_zoah', 13],
        ['person_norris', 18],
    ] as const;

    it('CC-03: lists every person in the manual’s order: the four from the start, then as met', () =>
        expect(section('people').entries.map(e => e.id)).toEqual(['person_serge', 'person_kid', 'person_lynx', 'person_viper', ...MET.map(([id]) => id)]));

    it.each(MET)('CC-03: %s shows from chapter %i, not one SCENARIO step before, as shipped too', (id, chapter) => {
        const e = entry('people', id);
        expect(reveal(e, atChapter(chapter))).toBe('met');
        expect(reveal(e, beforeChapter(chapter))).toBe('unmet');
        const shipped = (scenario: number) => views(e, decodeSave(scenario, { groups: CC_TRACKED }));
        expect(shipped(startOf(chapter))).toEqual(['shown', 'shown', 'shown']);
        expect(shipped(startOf(chapter) - 1)).toEqual(['withheld', 'masked', 'shown']);
    });

    /* each person's bare name, for the text-shown-before-them check below */
    const NAMES: Readonly<Record<(typeof MET)[number][0], string>> = {
        person_leena: 'Leena',
        person_poshul: 'Poshul',
        person_karsh: 'Karsh',
        person_guile: 'Guile',
        person_riddel: 'Riddel',
        person_glenn: 'Glenn',
        person_harle: 'Harle',
        person_marcy: 'Marcy',
        person_korcha: 'Korcha',
        person_fargo: 'Fargo',
        person_zoah: 'Zoah',
        person_norris: 'Norris',
    };

    it('CC-03: the bare-name list names every person met later', () => expect(Object.keys(NAMES).sort()).toEqual(MET.map(([id]) => id).sort()));

    it('CC-03, CC-05: at every step of a playthrough, no entry shown names a person not yet met there, by their bare name', () => {
        const leaks: string[] = [];
        for (const chapter of STEPS) {
            const s = atChapter(chapter);
            for (const e of MANUAL.flatMap(sec => sec.entries)) {
                if (reveal(e, s) !== 'met') continue;
                for (const [id, from] of MET) {
                    if (chapter >= from || e.id === id) continue;
                    if (textOf(e).some(t => new RegExp(`\\b${NAMES[id]}\\b`).test(t))) leaks.push(`${chapter} ${e.id} names ${NAMES[id]}`);
                }
            }
        }
        expect(leaks).toEqual([]);
    });

    it('CC-03: the always-shown text (Backstory, How to Play, the intros) names no one met later', () => {
        const open = [...MANUAL.flatMap(s => [s.title, s.intro ?? '']), ...MANUAL.flatMap(s => s.entries.filter(e => !e.revealWhen).flatMap(textOf))];
        expect(open.filter(t => Object.values(NAMES).some(n => new RegExp(`\\b${n}\\b`).test(t)))).toEqual([]);
    });
});

describe('CC-04: how to play gives the PlayStation’s buttons the sources agree on', () => {
    it('CC-04: gives exactly the agreed rows, no more', () =>
        expect(entry('how_to_play', 'how_controls').rows?.map(r => `${r.label}: ${r.detail}`)).toEqual([
            'Walk: Directional buttons',
            'Move the cursor: Directional buttons',
            'Confirm: Cross',
            'Talk: Cross',
            'Look at things: Cross',
            'Go in: Cross',
            'Cancel: Circle',
            'Open the menu: Triangle',
            'Change the party’s order: Select',
            'Pause: Start',
        ]));

    it('CC-04: names no button the sources don’t agree on (Square, which only the manual gives the Key Items window)', () =>
        expect(MANUAL.flatMap(s => s.entries.flatMap(textOf)).filter(t => /Square/i.test(t))).toEqual([]));

    it('CC-04: says nothing of running, which only the manual gives (holding Circle)', () =>
        expect(section('how_to_play').entries.flatMap(textOf).filter(t => /\brun(s|ning)?\b(?! Away)|hold(ing)? Circle/i.test(t))).toEqual([]));

    it('CC-04: shows all of How to Play from the start', () =>
        expect(section('how_to_play').entries.filter(e => e.revealWhen).map(e => e.id)).toEqual([]));
});

describe('CC-05: bosses wait for the chapter after their fight', () => {
    /* each boss and the chapter (from 1) it may be named from, written out */
    const BOSSES = [
        ['boss_cape-howl', 6],
        ['boss_lynx-manor', 9],
        ['boss_dead-head', 12],
        ['boss_devas', 13],
        ['boss_viper-fort', 14],
        ['boss_lynx-fort', 14],
        ['boss_radius', 17],
        ['boss_sage', 19],
        ['boss_garai', 20],
        ['boss_miguel', 21],
        ['boss_hells-cook', 24],
        ['boss_grobyc', 24],
        ['boss_dragons', 25],
        ['boss_dark-serge', 25],
        ['boss_fate', 26],
    ] as const;

    it('CC-05: lists the bosses in the order they’re fought', () =>
        expect(section('bosses').entries.map(e => e.id)).toEqual([...BOSSES.map(([id]) => id), 'boss_dragon-god', 'boss_time-devourer']));

    it.each(BOSSES)('CC-05: %s shows from chapter %i, and not one SCENARIO step before', (id, chapter) => {
        const e = entry('bosses', id);
        expect(reveal(e, atChapter(chapter))).toBe('met');
        expect(reveal(e, beforeChapter(chapter))).toBe('unmet');
    });

    it('CC-05: as shipped, a save at the start names no boss: "?" at level 2, nothing at level 1', () => {
        const shipped = decodeSave(0, { groups: CC_TRACKED });
        for (const e of section('bosses').entries) {
            expect(views(e, shipped), e.id).toEqual(['withheld', 'masked', 'shown']);
        }
    });

    it.each(['boss_dragon-god', 'boss_time-devourer'])('CC-05: %s shows only on a New Game+ save', id => {
        const e = entry('bosses', id);
        expect(reveal(e, decodeSave(startOf(27) + 6))).toBe('unmet');
        expect(reveal(e, decodeSave(0, { newGamePlus: true }))).toBe('met');
    });
});

describe('CC-22: Missions names the chapters the save has reached, and where each is', () => {
    const chapter = (n: number) => cat.missions[n - 1]!;
    const safe = (n: number, s: ReturnType<typeof decodeSave>) =>
        evaluate(chapter(n).revealWhen!, s, createEvaluationContext(cat, s));

    it('CC-22: a chapter waits for its first SCENARIO value, or a New Game+ save', () => {
        const again = decodeSave(0, { newGamePlus: true, groups: CC_TRACKED });
        for (let n = 1; n <= 27; n += 1) {
            expect(safe(n, atChapter(n)), `chapter ${n}`).toBe('met');
            if (n > 1) expect(safe(n, beforeChapter(n)), `before ${n}`).toBe('unmet');
            expect(safe(n, again), `New Game+, ${n}`).toBe('met');
        }
    });

    it('CC-22: every chapter says its place by name, never by id', () => {
        const names = new Set(CC_MAP_LOCATIONS.map(l => l.name));
        expect(cat.missions.filter(m => !names.has(m.where ?? ''))).toEqual([]);
        expect(chapter(2).where).toBe('Arni Village');
        /* its scripts run in rooms 189 and 190, which only the Another World's map opens */
        expect(chapter(22).title).toBe('Chapter 22: Viper Manor (Another World)');
    });

    it('CC-22: Serge and Lynx share one place in the roster, so it can be filled', () => {
        const roster = cat.inventoryLayouts.find(l => l.id === 'roster');
        if (roster?.kind !== 'slotGrid') throw new Error('no roster grid');
        expect(roster.slots).toHaveLength(CC_CHARACTERS.length);
        expect(roster.slots[0]).toEqual({ chain: ['char_serge', 'char_lynx'] });
    });
});

describe('CC-06: the rest of the pack keeps the story’s turns back', () => {
    /* every string the pack draws outside the manual, but ids, conditions and pictures */
    const SKIP = new Set(['id', 'icon', 'flag', 'counter', 'has', 'locationId', 'item', 'needs', 'slots', 'counters']);
    const CONDITIONS = new Set(['done', 'revealWhen', 'collectedBy', 'when', 'availableWhen', 'hiddenWhen', 'failed']);
    function strings(v: unknown, out: string[]): string[] {
        if (typeof v === 'string') out.push(v);
        else if (Array.isArray(v)) for (const x of v) strings(x, out);
        else if (v && typeof v === 'object') {
            for (const [k, x] of Object.entries(v)) if (!SKIP.has(k) && !CONDITIONS.has(k)) strings(x, out);
        }
        return out;
    }
    const manualIds = new Set(MANUAL_IDS);
    const rest = { ...cat, reference: sections.filter(s => !manualIds.has(s.id)) };
    it('CC-06: no mission, place, item, chip or other Ref text tells a turn of the story', () =>
        expect(strings(rest, []).filter(t => UNTOLD.test(t) || TWISTS.some(([, re]) => re.test(t)))).toEqual([]));

    it('CC-06: the check reads missions, places and chips', () => {
        const all = strings(rest, []);
        expect(all).toContain('Chapter 14: Temporal Vortex');
        expect(all).toContain('Terra Tower');
        expect(all).toContain('Where do I go next?');
    });
});
