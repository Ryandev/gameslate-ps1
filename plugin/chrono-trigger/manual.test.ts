import {
    createEvaluationContext,
    evaluate,
    referenceFound,
    spoilerView,
    type GameState,
    type ReferenceEntry,
} from '@mabelguide/sdk';
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import { openPsxDisc } from '../psx-iso.js';
import { CT_CHAR_OFF, CT_OVERLAY, CT_RAM, CT_RESIDENT_SIG_WORD0, CT_RESIDENT_SIG_WORD1, CT_US_BUILD } from './addresses.js';
import { CT_ALL_GROUPS, CT_TRACKED } from './evidence.js';
import { CT_MAIN_CHAPTERS } from './items.js';
import { CT_STORY_SECTION_ID, storyEntryId } from './manual.js';
import type { CtStoryStage } from './manual-text.js';
import { ctPack } from './pack.js';
import { writeCtRoster } from './roster.fixture.js';
import { ctState, readCtRaw } from './source.js';
import { parseCtDiscMetadata } from './terrain.js';

const cat = ctPack.catalogue;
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
const story = section(CT_STORY_SECTION_ID).entries;

const textOf = (e: ReferenceEntry) => [
    e.title,
    e.summary ?? '',
    e.where ?? '',
    ...(e.notes ?? []),
    ...(e.rows ?? []).flatMap(r => [r.label, r.detail]),
];
const MANUAL_IDS = ['backstory', CT_STORY_SECTION_ID, 'people', 'how_to_play'];
const MANUAL = MANUAL_IDS.map(section);
const ALL_TEXT = MANUAL.flatMap(s => [s.title, s.intro ?? '', ...s.entries.flatMap(textOf)]);

/* recruit mask bits, MSB first (addresses.ts): Crono, Marle, Lucca, Robo, Frog, Ayla, Magus */
const BIT = { crono: 0x80, marle: 0x40, lucca: 0x20, robo: 0x10, frog: 0x08, ayla: 0x04, magus: 0x02 } as const;

/*
 * A save as the live pack reads it: fake console memory on a field map, its storyline step and its
 * recruited heroes, decoded with every evidence group on (as a run that lifts them will), or with
 * the groups that ship today.
 */
function decodeSave(chapter: number, recruited: number, groups = CT_ALL_GROUPS): GameState {
    const psx = consolePsx(CT_US_BUILD);
    psx.writeU32(CT_RAM.residentSig0, CT_RESIDENT_SIG_WORD0);
    psx.writeU32(CT_RAM.residentSig1, CT_RESIDENT_SIG_WORD1);
    psx.writeU32(CT_RAM.overlayId, CT_OVERLAY.FIELD_KOK);
    psx.writeU32(CT_RAM.masterMode, 1);
    psx.write(CT_RAM.mapId, 2, 0x001);
    psx.write(CT_RAM.charStatsBase + CT_CHAR_OFF.maxHp, 2, 70); /* Crono's max HP: a game in progress, not the title */
    const chapterSpec = CT_MAIN_CHAPTERS.find(c => c.chapterIndex === chapter);
    if (!chapterSpec) throw new Error(`no chapter ${chapter}`);
    psx.write(CT_RAM.storyline, 1, chapterSpec.startStoryline);
    writeCtRoster(psx, [0], [1, 2, 3, 4, 5, 6].filter(c => (recruited & (0x80 >> c)) !== 0));
    const raw = readCtRaw(psx.memory);
    if (!raw) throw new Error('expected a raw read');
    return ctState(raw, 1, groups);
}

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
 * The turns of the story, each with the chapter index (from 0) from which it is safe to tell,
 * written out here rather than read from manual.ts: Marle's ancestor and the rescue (3), the arrest
 * (5), the 1999 recording (7), the false hero (11), Frog's past (14), the summoning (15), the red
 * star's fall (17), Zeal and its people (18), Crono's fate and the Prophet (22), the egg's chance
 * (24), the Black Omen (25). Magus's own identity is his entry's, once he has joined.
 */
/* who Magus is, told at the Ocean Palace: the story's row 22 and CT-05 share it so they can't drift */
const MAGUS_IS = /Janus|Prophet (was|is) Magus|Magus (was|is) the Prophet|Magus all along|posed as the Prophet|Schala’s brother|brother of Schala|prince of Zeal/i;
/* Crono's fate, likewise */
const CRONO_FALLS = /Crono (falls|dies|is killed|is lost|is gone|perish)|Crono’s death|death of Crono|sacrific|reviv|restore Crono|save Crono/i;

const TWISTS: ReadonlyArray<readonly [number, RegExp]> = [
    [3, /ancestor|descend|forebear|rescued/i],
    [5, /arrest|trial|prison|jail|kidnap|princess|Nadia/i],
    [7, /1999|record/i],
    [11, /\bfake\b|impostor|false hero|broken|Dreamstone|red rock/i],
    [14, /Glenn|Cyrus|squire|reforg/i],
    [15, /summon|calls up|calling up|ritual/i],
    [17, /red star|from the sky|from space|from the stars|fell to (the )?(earth|planet)|alien|ice age/i],
    [18, /Schala|Prophet|Mammon|Queen Zeal|Kingdom of Zeal/i],
    [22, new RegExp(`${CRONO_FALLS.source}|${MAGUS_IS.source}|sinks`, 'i')],
    [24, /Time Egg|Chrono Trigger\b|\begg\b/i],
    [25, /Black Omen/i],
];

/* each step a save one story beat on from the last, as a playthrough reaches them */
const STEPS: ReadonlyArray<{ readonly chapter: number; readonly recruited: number }> = Array.from({ length: 26 }, (_, chapter) => ({
    chapter,
    recruited:
        BIT.crono |
        (chapter >= 1 ? BIT.marle | BIT.lucca : 0) |
        /* Frog fights in the cathedral, leaves, and is back for good once the sword is mended:
           his place among the heroes leaves with him, as Ayla's does until chapter 17 */
        (chapter === 2 || chapter >= 13 ? BIT.frog : 0) |
        (chapter >= 5 ? BIT.robo : 0) |
        (chapter === 12 || chapter >= 16 ? BIT.ayla : 0) |
        (chapter >= 22 ? BIT.magus : 0),
}));

describe("CT-01: Ref reads like the game's manual", () => {
    it('CT-01: keeps the pack’s own sections, then the manual’s in a manual’s order', () =>
        expect(sections.map(s => s.id)).toEqual(['mysterious_sealed_chests', 'rock_triple_techs', 'era_time_gates', ...MANUAL_IDS]));

    it('CT-01: leaves no TODO in any entry', () => expect(ALL_TEXT.filter(t => /TODO/.test(t))).toEqual([]));

    it('CT-01: gives every hero a one-line summary of 80 characters at most, without their own name', () => {
        const people = section('people').entries;
        for (const e of people) expect(e.summary, e.id).toMatch(/^[^\n]{1,80}$/);
        const name = (e: ReferenceEntry) => e.title.split(',')[0] ?? e.title;
        const naming = (e: ReferenceEntry) => new RegExp(`\\b${name(e)}\\b`, 'i').test(e.summary ?? '');
        expect(people.filter(naming).map(e => e.id)).toEqual([]);
        expect(naming({ id: 'x', title: 'Frog, the knight', summary: 'Frog is a knight.' })).toBe(true);
    });

    it('CT-01: titles each part apart', () => expect(new Set(story.map(e => e.title)).size).toBe(story.length));

    /* the save screen's chapter titles are the game's text (data-licensing.md), read from the
       player's disc: no part of the manual is titled by one */
    const romPath = process.env.CT_ROM;
    it.skipIf(!romPath)('CT-01: titles nothing in the manual by a chapter title on the player’s disc', () => {
        const fd = fs.openSync(romPath ?? '', 'r');
        try {
            const disc = openPsxDisc({
                name: 'Chrono Trigger (USA).bin',
                size: fs.fstatSync(fd).size,
                read(offset, length) {
                    const buf = Buffer.alloc(length);
                    const n = fs.readSync(fd, buf, 0, length, offset);
                    return new Uint8Array(buf.buffer, buf.byteOffset, n);
                },
            });
            if (!disc) throw new Error('expected the Chrono Trigger disc');
            const titles = new Set(Object.values(parseCtDiscMetadata(disc).chapterLabels).map(t => t.toLowerCase()));
            expect(titles.size).toBe(26);
            const titled = MANUAL.flatMap(sec => [sec.title, ...sec.entries.map(e => e.title)]);
            expect(titled.filter(t => titles.has(t.toLowerCase()))).toEqual([]);
        } finally {
            fs.closeSync(fd);
        }
    });
});

describe('CT-02: the story so far opens by the save’s chapter', () => {
    it('CT-02: tells the parts in the chapters’ order', () =>
        expect(story.map(e => e.id)).toEqual(
            (
                [
                    'fair',
                    'queen',
                    'homecoming',
                    'future',
                    'end-of-time',
                    'medina',
                    'masamune',
                    'castle',
                    'summoning',
                    'red-star',
                    'zeal',
                    'ocean-palace',
                    'time-egg',
                    'final',
                ] as const
            ).map(storyEntryId),
        ));

    /* the chapter index (from 0) each part opens at, written out */
    const OPENS: ReadonlyArray<readonly [CtStoryStage, number]> = [
        ['queen', 1],
        ['homecoming', 3],
        ['future', 5],
        ['end-of-time', 7],
        ['medina', 8],
        ['masamune', 11],
        ['castle', 14],
        ['summoning', 15],
        ['red-star', 17],
        ['zeal', 18],
        ['ocean-palace', 22],
        ['time-egg', 24],
        ['final', 25],
    ];

    it('CT-02: tells the opening at the fair from the start, at every level', () => {
        const e = entry(CT_STORY_SECTION_ID, storyEntryId('fair'));
        expect(e.revealWhen).toBeUndefined();
        expect(views(e, decodeSave(0, BIT.crono))).toEqual(['shown', 'shown', 'shown']);
    });

    it.each(OPENS)('CT-02: %s opens at chapter index %i, and not one chapter before', (stage, chapter) => {
        const e = entry(CT_STORY_SECTION_ID, storyEntryId(stage));
        expect(reveal(e, decodeSave(chapter, BIT.crono))).toBe('met');
        expect(reveal(e, decodeSave(chapter - 1, BIT.crono))).toBe('unmet');
    });

    it('CT-02: with the chapter unread, every later part waits for the Reveal: "?" at level 2, nothing at level 1', () => {
        const shipped = decodeSave(25, 0xfe, new Set());
        expect(shipped.counters?.['chapter']).toBeUndefined();
        for (const e of story.slice(1)) {
            expect(reveal(e, shipped), e.id).toBe('unknown');
            expect(views(e, shipped), e.id).toEqual(['withheld', 'masked', 'shown']);
        }
    });

    it('CT-02: as shipped, a save at the last chapter has the whole story open', () => {
        const shipped = decodeSave(25, 0xfe, CT_TRACKED);
        for (const e of story) expect(views(e, shipped), e.id).toEqual(['shown', 'shown', 'shown']);
    });

    it('CT-02: at every step of a playthrough, nothing shown tells a turn the save hasn’t reached', () => {
        const leaks: string[] = [];
        for (const step of STEPS) {
            const s = decodeSave(step.chapter, step.recruited);
            for (const sec of MANUAL) {
                for (const e of sec.entries) {
                    if (reveal(e, s) !== 'met') continue;
                    for (const t of textOf(e)) {
                        for (const [from, re] of TWISTS) if (step.chapter < from && re.test(t)) leaks.push(`${step.chapter} ${e.id}: ${t}`);
                    }
                }
            }
        }
        expect(leaks).toEqual([]);
    });

    it('CT-02, CT-03: once shown at a step of the playthrough, an entry stays shown at every later step', () => {
        const closed: string[] = [];
        const shown = new Set<string>();
        for (const step of STEPS) {
            const s = decodeSave(step.chapter, step.recruited);
            for (const e of MANUAL.flatMap(sec => sec.entries)) {
                const met = reveal(e, s) === 'met';
                if (met) shown.add(e.id);
                else if (shown.has(e.id)) closed.push(`${step.chapter} ${e.id}`);
            }
        }
        expect(closed).toEqual([]);
        expect(shown.size).toBe(MANUAL.flatMap(sec => sec.entries).length);
    });

    it('CT-02: the twist list catches a line of each part it gates, so a reworded part can’t slip past it', () => {
        const caught = (stage: CtStoryStage, from: number) => {
            const re = TWISTS.find(([f]) => f === from)?.[1];
            return re !== undefined && textOf(entry(CT_STORY_SECTION_ID, storyEntryId(stage))).some(t => re.test(t));
        };
        expect(caught('homecoming', 3)).toBe(true);
        expect(caught('future', 5)).toBe(true);
        expect(caught('end-of-time', 7)).toBe(true);
        expect(caught('masamune', 11)).toBe(true);
        expect(caught('castle', 14)).toBe(true);
        expect(caught('summoning', 15)).toBe(true);
        expect(caught('red-star', 17)).toBe(true);
        expect(caught('zeal', 18)).toBe(true);
        expect(caught('ocean-palace', 22)).toBe(true);
        const palace = textOf(entry(CT_STORY_SECTION_ID, storyEntryId('ocean-palace')));
        expect(palace.some(t => MAGUS_IS.test(t))).toBe(true);
        expect(palace.some(t => CRONO_FALLS.test(t))).toBe(true);
        expect(caught('time-egg', 24)).toBe(true);
        expect(caught('final', 25)).toBe(true);
    });

    it('CT-02: the section’s heading and intro, always drawn, tell nothing of the story', () => {
        const s = section(CT_STORY_SECTION_ID);
        expect([s.title, s.intro ?? ''].filter(t => TWISTS.some(([, re]) => re.test(t)))).toEqual([]);
    });
});

describe('CT-03: characters: the three friends from the start, each companion once they join', () => {
    it('CT-03: names the seven heroes in the order they join', () =>
        expect(section('people').entries.map(e => e.title.split(',')[0])).toEqual(['Crono', 'Marle', 'Lucca', 'Frog', 'Robo', 'Ayla', 'Magus']));

    it('CT-03: shows Crono, Marle and Lucca from the start, at every level', () => {
        const s = decodeSave(0, BIT.crono, CT_TRACKED);
        for (const id of ['person_crono', 'person_marle', 'person_lucca']) {
            expect(entry('people', id).revealWhen, id).toBeUndefined();
            expect(views(entry('people', id), s), id).toEqual(['shown', 'shown', 'shown']);
        }
    });

    /* each companion, the recruit bit that says they have joined, and the chapter index they join in */
    const JOINS = [
        ['person_frog', BIT.frog, 13],
        ['person_robo', BIT.robo, 6],
        ['person_ayla', BIT.ayla, 12],
        ['person_magus', BIT.magus, 22],
    ] as const;

    it.each(JOINS)('CT-03: %s shows once they’ve joined and their chapter has come, and not with only one of the two', (id, bit, chapter) => {
        const e = entry('people', id);
        expect(reveal(e, decodeSave(chapter, BIT.crono | bit))).toBe('met');
        expect(reveal(e, decodeSave(chapter - 1, BIT.crono | bit))).toBe('unmet');
        /* without their bit, up to the chapter from which an entry stays; Magus never leaves once he has joined */
        const last = { person_frog: 13, person_ayla: 12, person_robo: 6, person_magus: 25 }[id];
        expect(reveal(e, decodeSave(last, BIT.crono))).toBe('unmet');
        expect(views(e, decodeSave(25, 0xfe, new Set()))).toEqual(['withheld', 'masked', 'shown']);
    });
});

describe('CT-03: Frog', () => {
    it('CT-03: Frog’s entry stays open from chapter index 14 whatever his recruit bit reads, and not before', () => {
        const frog = entry('people', 'person_frog');
        expect(reveal(frog, decodeSave(14, BIT.crono))).toBe('met');
        expect(reveal(frog, decodeSave(13, BIT.crono))).toBe('unmet');
    });

    it('CT-21: Robo’s entry stays open while he is away planting Fiona’s forest', () => {
        const everyoneElse = BIT.crono | BIT.marle | BIT.lucca | BIT.frog | BIT.ayla | BIT.magus;
        const robo = entry('people', 'person_robo');
        for (const chapter of [7, 23, 24, 25]) expect(reveal(robo, decodeSave(chapter, everyoneElse)), `chapter ${chapter}`).toBe('met');
    });

    it('CT-21: Ayla’s entry stays open while she is left behind, from chapter index 13', () => {
        const ayla = entry('people', 'person_ayla');
        expect(reveal(ayla, decodeSave(12, BIT.crono | BIT.ayla))).toBe('met');
        expect(reveal(ayla, decodeSave(13, BIT.crono))).toBe('met');
    });
});

describe('CT-04: how to play gives the PlayStation’s buttons the sources agree on', () => {
    it('CT-04: gives exactly the agreed rows, no more', () =>
        expect(entry('how_to_play', 'how_controls').rows?.map(r => `${r.label}: ${r.detail}`)).toEqual([
            'Walk: Directional buttons',
            'Move the cursor: Directional buttons',
            'Confirm: Cross',
            'Talk: Cross',
            'Look at things: Cross',
            'Go in: Cross',
            'Open the menu: Triangle',
            'Change who’s in the party: Square',
            'Run from a battle: Hold L1 and R1 together',
            'The whole world map: Select, on the world map',
            'Pause: Start',
        ]));

    it('CT-04: names no button the sources don’t agree on (Circle)', () =>
        expect(MANUAL.flatMap(s => s.entries.flatMap(textOf)).filter(t => /Circle/i.test(t))).toEqual([]));

    it('CT-04: How to Play, shown from the start, names no companion who joins later', () =>
        expect(section('how_to_play').entries.flatMap(textOf).filter(t => /Frog|Robo|Ayla|Magus/.test(t))).toEqual([]));

    it('CT-04: shows all of How to Play from the start', () =>
        expect(section('how_to_play').entries.filter(e => e.revealWhen).map(e => e.id)).toEqual([]));
});

describe('CT-05: the rest of the pack keeps Crono’s fate and Magus’s identity back', () => {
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
    const FATE = new RegExp(`${CRONO_FALLS.source}|${MAGUS_IS.source}|lost at the Ocean Palace|disaster|Palace crisis|beneath the waves|Zeal (falls|sinks)`, 'i');

    it('CT-05: no mission, section, step, hero or item text names them', () => expect(strings(rest, []).filter(t => FATE.test(t))).toEqual([]));

    /* who Marle is comes with the story's trial part (chapter index 5) */
    const ROYAL = /princess|Nadia|royal/i;
    it('CT-05: nothing outside the manual, nor an ungated manual entry, says who Marle is', () => {
        const open = MANUAL.flatMap(s => s.entries.filter(e => !e.revealWhen).flatMap(textOf));
        expect([...strings(rest, []), ...open].filter(t => ROYAL.test(t))).toEqual([]);
    });

    it('CT-05: the check reads mission sections and side quests too', () => {
        const all = strings(rest, []);
        expect(all).toContain('Act IV — Death Peak & Facing Lavos');
        expect(all).toContain('Hatch the Time Egg atop Death Peak');
    });
});
