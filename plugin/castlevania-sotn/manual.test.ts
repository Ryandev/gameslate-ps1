import fs from 'node:fs';
import {
    buttonSummary,
    createEvaluationContext,
    evaluate,
    GameManifestSchema,
    listedManualSections,
    manualSectionRevealed,
    PADS,
    padSets,
    padUses,
    referenceFound,
    spoilerView,
    type GameState,
    type ReferenceEntry,
    type ReferenceRow,
} from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { SOTN_CASTLE_FLAGS_BYTES } from './addresses.js';
import { inSecondCastle, SOTN_MILESTONES, SOTN_RELICS, SOTN_SPELLS } from './items.js';
import { SOTN_BASICS_SECTION_ID, SOTN_STORY_SECTION_ID, storyEntryId } from './manual.js';
import type { SotnStoryStage } from './manual-text.js';
import { twiceDrawn } from './manual.fixtures.js';
import { sotnPack } from './pack.js';
import { castleFlagsToState } from './story.js';

const cat = sotnPack.catalogue;
const section = (id: string) => {
    const s = (cat.reference ?? []).find(x => x.id === id);
    if (!s) throw new Error(`no Ref section ${id}`);
    return s;
};
const story = section(SOTN_STORY_SECTION_ID).entries;
const entry = (sectionId: string, id: string) => {
    const e = section(sectionId).entries.find(x => x.id === id);
    if (!e) throw new Error(`no entry ${id}`);
    return e;
};

const textOf = (e: ReferenceEntry) => [
    e.title,
    e.summary ?? '',
    e.where ?? '',
    ...(e.notes ?? []),
    ...(e.rows ?? []).flatMap(r => [r.label, r.detail]),
];
/* what an entry tells with nothing reached: a row with a reveal of its own waits for it */
const alwaysTextOf = (e: ReferenceEntry) => textOf({ ...e, rows: (e.rows ?? []).filter(r => !r.revealWhen) });
const MANUAL_IDS = ['backstory', SOTN_STORY_SECTION_ID, 'people', 'how_to_play', SOTN_BASICS_SECTION_ID];
const MANUAL = MANUAL_IDS.map(section);
const SCREEN = (cat.manual?.sections ?? []).flatMap(p => (p.kind === 'onScreen' ? p.callouts : [])).flatMap(c => [c.label, c.text]);
const ALL_TEXT = [...MANUAL.flatMap(s => [s.title, s.intro ?? '', ...s.entries.flatMap(textOf)]), ...SCREEN];

/* a save with every flag the decoder writes, unset (an absent flag reads unknown), then these */
const UNSET: Record<string, boolean> = {
    isRichter: false,
    richterGame: false,
    ...castleFlagsToState(new Uint8Array(SOTN_CASTLE_FLAGS_BYTES)),
    ...Object.fromEntries(SOTN_MILESTONES.map(ms => [ms.flagId, false])),
};
const save = (flags: Record<string, boolean> = {}, inventory: string[] = []): GameState => ({
    phase: 'in_stage',
    provenance: { source: 'ram', asOf: 1 },
    locationId: 'castle-entrance',
    position: null,
    inventory,
    /* as every save read has */
    counters: { level: 1 },
    objectives: {},
    flags: { ...UNSET, ...flags },
    /* nothing owned: a set not read would leave Weapons unknown, and so listed */
    flagSets: { equipOwned: Array.from({ length: 169 + 90 }, () => 0) },
});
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

const VLAD = SOTN_RELICS.filter(r => r.group === 'vlad').map(r => r.id);

/*
 * Saves just past each scene, in story order: each opens its own part and leaves the next shut.
 * Literal flags and relics, not the lookup manual.ts makes: ta_26 Maria's clock-room scene,
 * ta_4 the Colosseum's pair, ta_9 the Succubus, ta_24 the Holy Glasses, ta_28 the final battle.
 */
const PAST: ReadonlyArray<readonly [SotnStoryStage, GameState]> = [
    ['maria', save({ ta_26: true })],
    ['lord', save({ ta_26: true, ta_4: true })],
    ['dream', save({ ta_26: true, ta_4: true, ta_9: true })],
    ['glasses', save({ ta_26: true, ta_4: true, ta_9: true, ta_24: true })],
    ['throne-room', save({ ta_26: true, ta_4: true, ta_9: true, ta_24: true, invertedCastleUnlocked: true })],
    ['remains', save({ ta_24: true, invertedCastleUnlocked: true }, ['relic_heart_of_vlad'])],
    ['shaft', save({ invertedCastleUnlocked: true, rcenOpen: true }, VLAD)],
    ['father', save({ invertedCastleUnlocked: true, rcenOpen: true, ta_28: true }, VLAD)],
];

describe("SOTN-42: Ref reads like the game's manual", () => {
    it('SOTN-42: keeps the pack’s own sections, then the manual’s in a manual’s order', () =>
        expect((cat.reference ?? []).map(s => s.id)).toEqual([
            'spells_commands',
            'weapons',
            'relics',
            'movement_gates',
            'second_castle',
            'endings',
            'librarian',
            ...MANUAL_IDS,
        ]));

    it('SOTN-42: leaves no TODO in any entry', () => expect(ALL_TEXT.filter(t => /TODO/.test(t))).toEqual([]));

    it('SOTN-42: gives every person a one-line summary of 80 characters at most, without their own name', () => {
        const people = section('people').entries;
        expect(people.length).toBe(8);
        for (const e of people) expect(e.summary, e.id).toMatch(/^[^\n]{1,80}$/);
        /* every word of the name before the comma, longer than three letters, in any case */
        const names = (e: ReferenceEntry) => (e.title.split(',')[0] ?? e.title).split(' ').filter(w => w.length > 3);
        const naming = (e: ReferenceEntry) => names(e).some(w => (e.summary ?? '').toLowerCase().includes(w.toLowerCase()));
        expect(people.filter(naming).map(e => e.id)).toEqual([]);
        expect(naming({ id: 'x', title: 'Master Librarian', summary: 'The librarian keeps books.' })).toBe(true);
    });
});

describe('SOTN-43: the story so far opens by the save’s own records', () => {
    it('SOTN-43: tells the parts in the game’s order', () =>
        expect(story.map(e => e.id)).toEqual(
            (['bloodlines', 'arrival', 'maria', 'lord', 'dream', 'glasses', 'throne-room', 'remains', 'shaft', 'father'] as const).map(
                storyEntryId,
            ),
        ));

    it('SOTN-43: tells the prologue and the arrival from the start, at every level', () => {
        const s = save();
        for (const e of story.slice(0, 2)) {
            expect(e.revealWhen, e.id).toBeUndefined();
            expect(views(e, s), e.id).toEqual(['shown', 'shown', 'shown']);
        }
    });

    it('SOTN-43: on a new save holds every later part back: "?" at level 2, nothing at level 1', () => {
        const s = save();
        for (const e of story.slice(2)) {
            expect(reveal(e, s), e.id).toBe('unmet');
            expect(views(e, s), e.id).toEqual(['withheld', 'masked', 'shown']);
        }
    });

    it.each(PAST.map(([stage, s], i) => [stage, s, PAST[i + 1]?.[0]] as const))(
        'SOTN-43: a save just past %s opens its part and not the next',
        (stage, s, next) => {
            expect(reveal(entry(SOTN_STORY_SECTION_ID, storyEntryId(stage)), s)).toBe('met');
            if (next) expect(reveal(entry(SOTN_STORY_SECTION_ID, storyEntryId(next)), s)).toBe('unmet');
        },
    );

    it('SOTN-43: the last two parts wait for the centre’s floor, whatever the relics and the last record read', () => {
        for (const stage of ['shaft', 'father'] as const)
            expect(reveal(entry(SOTN_STORY_SECTION_ID, storyEntryId(stage)), save({ invertedCastleUnlocked: true, ta_28: true }, VLAD)), stage).toBe(
                'unmet',
            );
    });

    it('SOTN-43: the remains wait for the second castle, whatever relic reads held', () =>
        expect(reveal(entry(SOTN_STORY_SECTION_ID, storyEntryId('remains')), save({}, ['relic_heart_of_vlad']))).toBe('unmet'));

    it('SOTN-43: the last two parts wait for all five Relics of Vlad, whatever their own records read', () => {
        const fourHeld = VLAD.slice(1);
        for (const stage of ['shaft', 'father'] as const)
            expect(
                reveal(entry(SOTN_STORY_SECTION_ID, storyEntryId(stage)), save({ invertedCastleUnlocked: true, rcenOpen: true, ta_28: true }, fourHeld)),
                stage,
            ).toBe('unmet');
    });

    /* the turns the always-shown text keeps back: the throne room's truth, the second castle, its bosses */
    const TWISTS =
        /Shaft|raise Dracula|Dracula back|behind the scenes|no hatred|Dracula (wakes|rises)|\bdies\b|crumbles|decides to disappear|upturned|Dracula’s body|Heart, Tooth|Invert|Reverse|upside|second castle|Vlad|remains|\borb\b|possess|controll|mind control|puppet|lord of|resurrect|Holy Glasses|Succubus|succubus|Galamoth|Medusa|Akmodan|Darkwing|Creature|200(\.6)?%|\bending\b|follows him|stays with/i;

    it('SOTN-43: names no twist in the always-shown text (backstory, the opening, the manual’s people, how to play)', () => {
        const shown = [...MANUAL.flatMap(s => [s.title, s.intro ?? '', ...s.entries.filter(e => !e.revealWhen).flatMap(alwaysTextOf)]), ...SCREEN];
        expect(shown.filter(t => TWISTS.test(t))).toEqual([]);
    });

    /* every line of the held-back parts, but these, which tell no turn on their own */
    const NEUTRAL = new Set([
        'Richter in the Keep',
        'Alucard goes up after him.',
        'Collect all five and the road to its heart opens.',
        'Father and son',
        'Alucard turns his father down and beats him.',
        'In the Keep',
        'Above it all',
    ]);

    it('SOTN-43: the twist list catches every line of each part from the throne room on, and of Shaft’s entry', () => {
        const lines = [...story.slice(6), entry('people', 'person_shaft')].flatMap(e => textOf(e).filter(t => t !== '').map(t => [e.id, t] as const));
        expect(lines.filter(([, t]) => !NEUTRAL.has(t) && !TWISTS.test(t))).toEqual([]);
    });
});

describe('SOTN-44: characters are the manual’s, then those met on the way', () => {
    it('SOTN-44: names the manual’s six and Death, then Shaft', () =>
        expect(section('people').entries.map(e => e.title)).toEqual([
            'Alucard',
            'Richter Belmont',
            'Maria Renard',
            'Master Librarian',
            'Dracula',
            'Lisa',
            'Death',
            'Shaft, the dark priest',
        ]));

    it('SOTN-44: shows the manual’s people at every level, and Shaft only once the second castle opens', () => {
        const s = save();
        for (const e of section('people').entries.slice(0, 7)) expect(views(e, s), e.id).toEqual(['shown', 'shown', 'shown']);
        const shaft = entry('people', 'person_shaft');
        expect(views(shaft, s)).toEqual(['withheld', 'masked', 'shown']);
        expect(reveal(shaft, save({ invertedCastleUnlocked: true }))).toBe('met');
    });
});

describe('SOTN-118: what a person’s card says grows with the save', () => {
    const people = section('people').entries;
    const told = (s: GameState | null) =>
        Object.fromEntries(
            people.map(e => [
                e.id.replace('person_', ''),
                (e.rows ?? []).filter(r => s !== null && r.revealWhen && evaluate(r.revealWhen, s, createEvaluationContext(cat, s)) === 'met').map(r => r.label),
            ]),
        );
    const NONE = { alucard: [], richter: [], maria: [], librarian: [], dracula: [], lisa: [], death: [], shaft: [] };

    it('SOTN-118: a new save has each one’s name, portrait and one line, and nothing else', () => {
        expect(told(save())).toEqual(NONE);
        for (const e of people) {
            expect(e.notes, e.id).toBeUndefined();
            expect(e.icon, e.id).toBeDefined();
            expect((e.rows ?? []).length, e.id).toBeGreaterThan(0);
            for (const r of e.rows ?? []) expect(r.revealWhen, `${e.id}/${r.label}`).toBeDefined();
        }
    });

    it('SOTN-118: with no state, or one without the flags, no line is told', () => {
        expect(told(null)).toEqual(NONE);
        expect(told({ ...save(), flags: {}, counters: {} })).toEqual(NONE);
    });

    /* literal: what each stage of the story adds, by the save that has just reached it */
    const ADDS: Readonly<Record<SotnStoryStage, Partial<Record<keyof typeof NONE, string[]>>>> = {
        bloodlines: {},
        arrival: {},
        maria: { maria: ['In the Marble Gallery'] },
        lord: { richter: ['In the Colosseum'] },
        dream: { alucard: ['In a dream'], lisa: ['Her death'] },
        glasses: { maria: ['Her gift'] },
        'throne-room': { alucard: ['After the Keep'], richter: ['In the Keep'], maria: ['After the Keep'], dracula: ['After the Keep'], shaft: ['In the Keep'] },
        remains: { dracula: ['His remains'] },
        shaft: { shaft: ['Above it all'] },
        father: { alucard: ['The last fight'], maria: ['At the end'], dracula: ['The last fight'], lisa: ['Her death', 'Her wish'] },
    };
    it.each(PAST)('SOTN-118: just past %s, the cards tell what the story does, and no more', (_, s) => {
        const reached = story.filter(e => reveal(e, s) === 'met').map(e => e.id);
        const want: Record<string, Set<string>> = Object.fromEntries(Object.keys(NONE).map(id => [id, new Set<string>()]));
        for (const [stage, adds] of Object.entries(ADDS))
            if (reached.includes(`story_${stage}`)) for (const [id, labels] of Object.entries(adds)) for (const l of labels) want[id]?.add(l);
        const sorted = (o: Record<string, Iterable<string>>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, [...v].sort()]));
        expect(sorted(told(s))).toEqual(sorted(want));
    });

    it.each<[string, GameState, Partial<typeof NONE> | Record<string, string[]>]>([
        ['the prologue won', save({ ta_0: true }), { richter: ['In 1792'], dracula: ['In 1792'] }],
        ['the castle entered', { ...save(), counters: { level: 1, roomsExplored: 1 } }, { alucard: ['Who he is'] }],
        ['Death met', save({ ta_23: true }), { alucard: ['At the entrance'], death: ['At the entrance'] }],
        ['the Soul of Wolf held', save({}, ['relic_soul_of_wolf']), { alucard: ['With a relic'] }],
        ['the Librarian met', save({ metLibrarian: true }), { librarian: ['At his desk'] }],
    ])('SOTN-118: %s adds its own line only', (_, s, adds) => expect(told(s)).toEqual({ ...NONE, ...adds }));

    it('SOTN-118: Death beaten is told in the second castle only', () => {
        expect(told(save({ ta_12: true })).death).toEqual([]);
        expect(told(save({ ta_12: true, invertedCastleUnlocked: true })).death).toEqual(['In the Cave']);
    });

    it('SOTN-118: Richter’s own game, which starts with the second castle open and every relic held, tells none of Alucard’s story', () => {
        const all = { ta_0: true, ta_4: true, ta_9: true, ta_24: true, ta_26: true, ta_28: true, rcenOpen: true, invertedCastleUnlocked: true };
        const held = SOTN_RELICS.map(r => r.id);
        expect(told(save(all, held)).richter).toHaveLength(3);
        expect(told(save({ ...all, isRichter: true, richterGame: true }, held))).toEqual(NONE);
    });

    it('SOTN-118: no line a later part undoes: nobody is missing or being looked for in the one line all saves show, nor in the present', () => {
        const undone = /disappear|missing|vanish|is looking|looks for|is hunting|waits at|hiding/i;
        expect(people.map(e => e.summary ?? '').filter(t => undone.test(t))).toEqual([]);
        /* the disappearance is dated, and past */
        expect(people.flatMap(e => (e.rows ?? []).map(r => r.detail)).filter(t => undone.test(t))).toEqual([
            'He beat Dracula. Four years later, one full-moon night, he disappeared.',
        ]);
    });
});

describe('SOTN-120: one entry for one thing', () => {
    it.each<[string, GameState | null]>([
        ['no state', null],
        ['a state without the flags', { ...save(), flags: {}, counters: {}, inventory: [] }],
        ['a new save', save()],
        ...PAST.map(([stage, s]): [string, GameState] => [`just past ${stage}`, s]),
    ])('SOTN-120: with %s no section of Ref draws two entries of one title', (_, s) => expect(twiceDrawn(cat, s)).toEqual([]));

    it('SOTN-120: two entries that stand in for each other are caught where nothing is read', () => {
        const pair = [{ flag: 'x' }, { not: { flag: 'x' } }].map((when, i) => ({ id: `p${i}`, title: 'Maria Renard', when }));
        const both = { ...cat, reference: [{ id: 'people', title: 'Characters', entries: pair }] };
        expect(twiceDrawn(both, null)).toEqual(['people: Maria Renard']);
        expect(twiceDrawn(both, save())).toEqual(['people: Maria Renard']);
        expect(twiceDrawn(both, save({ x: true }))).toEqual([]);
    });
});

describe('SOTN-45, SOTN-99: how to play gives the PlayStation’s buttons, every use of each, a set for each body', () => {
    const howTo = section('how_to_play');
    const rows = howTo.entries.flatMap(e => (e.rows ?? []).map(row => ({ e, row, at: `${e.id}/${row.label}` })));
    /* a row's view: withheld at every level until its own condition holds (the core's PADREF-34) */
    const rowView = (row: ReferenceRow, s: GameState) =>
        !row.revealWhen || evaluate(row.revealWhen, s, createEvaluationContext(cat, s)) === 'met' ? 'shown' : 'withheld';
    /* what one set's pad draws: at the level that shows only what's found, the one that masks the rest, or all */
    const usesOf = (setId: string, s: GameState, level: 0 | 1 | 2 = 0) => {
        const set = padSets(howTo).find(x => x.id === setId);
        if (!set) throw new Error(`no set ${setId}`);
        return padUses(set.pad, set.entries, e => views(e, s)[level] ?? 'withheld', row => rowView(row, s));
    };
    const texts = (setId: string, s: GameState, button: string, level: 0 | 1 | 2 = 0) =>
        (usesOf(setId, s, level).byButton.get(button) ?? []).map(u => u.text);
    const ALL_RELICS = SOTN_RELICS.map(r => r.id);
    const UNCAST = { spell_4: false, spell_6: false };
    const CAST = { spell_4: true, spell_6: true };

    it('SOTN-99: a set for each body, on foot first, each with what is the same in all of them', () => {
        const sets = padSets(howTo);
        expect(sets.map(x => [x.id, x.entries[0]?.title])).toEqual([
            ['how_foot', 'On foot'],
            ['how_bat', 'The bat’s moves'],
            ['how_wolf', 'The wolf’s moves'],
            ['how_mist', 'The mist’s moves'],
            ['how_richter', 'Richter’s moves'],
            ['how_menus', 'On the pause screen'],
        ]);
        for (const x of sets) expect(x.entries.slice(1).map(e => e.id), x.id).toEqual(['how_any']);
    });

    it('SOTN-45: every button has a use, in play or in the menus', () => {
        const s = save();
        const used = new Set(['how_foot', 'how_menus'].flatMap(id => [...usesOf(id, s).byButton.keys()]));
        expect([...used].sort()).toEqual(['Circle', 'Cross', 'L1', 'L2', 'R1', 'R2', 'Square', 'Triangle', 'dpad', 'select', 'start'].sort());
    });

    it('SOTN-45: says "held" only where holding does something of its own', () =>
        expect(rows.filter(r => r.row.when?.includes('held')).map(r => r.at)).toEqual([
            'how_foot/Duck',
            'how_foot/Jump higher',
            'how_foot/Bounce higher off a kick',
            'how_foot/Keep a shield up',
            'how_bat/Stop in the air',
            'how_bat/Wing Smash',
            'how_wolf/Run',
            'how_wolf/Swim',
            'how_richter/Run',
            'how_richter/Duck',
            'how_richter/Jump higher',
            'how_richter/Swing the whip about',
        ]));

    it.each([
        ['how_bat', 'relic_soul_of_bat'],
        ['how_wolf', 'relic_soul_of_wolf'],
        ['how_mist', 'relic_form_of_mist'],
    ])('SOTN-45: %s shows once %s is found, and not before', (id, relic) => {
        const e = entry('how_to_play', id);
        expect(views(e, save())).toEqual(['withheld', 'masked', 'shown']);
        expect(reveal(e, save({}, ALL_RELICS.filter(r => r !== relic)))).toBe('unmet');
        expect(reveal(e, save({}, [relic]))).toBe('met');
    });

    it('SOTN-99: Richter’s set shows while he is played and once the game is beaten', () => {
        const e = entry('how_to_play', 'how_richter');
        expect(views(e, save({ ta_28: false }))).toEqual(['withheld', 'masked', 'shown']);
        expect(reveal(e, save({ isRichter: true }))).toBe('met');
        expect(reveal(e, save({ ta_28: true }))).toBe('met');
    });

    /* literal: the relics and the cast each move waits for, and what names it on the pad */
    const WAITS: ReadonlyArray<[set: string, button: string, text: string, needs: string[], cast?: string]> = [
        ['how_foot', 'Cross', 'Jump again', ['relic_leap_stone']],
        ['how_foot', 'Cross', 'Flying kick', ['relic_leap_stone']],
        ['how_foot', 'Cross', 'Bounce higher off a kick', ['relic_leap_stone']],
        ['how_foot', 'Cross', 'Super jump', ['relic_gravity_boots']],
        ['how_foot', 'Cross', 'Super jump in the air', ['relic_gravity_boots', 'relic_leap_stone']],
        ['how_foot', 'R1', 'Turn into a bat', ['relic_soul_of_bat']],
        ['how_foot', 'R2', 'Turn into a wolf', ['relic_soul_of_wolf']],
        ['how_foot', 'L1', 'Turn into mist', ['relic_form_of_mist']],
        ['how_bat', 'Triangle', 'Sonar', ['relic_echo_of_bat', 'relic_soul_of_bat']],
        ['how_bat', 'Square', 'Fireball', ['relic_fire_of_bat', 'relic_soul_of_bat']],
        ['how_bat', 'Cross', 'Wing Smash: roll, then let go', ['relic_soul_of_bat'], 'spell_6'],
        ['how_bat', 'R2', 'Into a wolf', ['relic_soul_of_wolf']],
        ['how_bat', 'L1', 'Into mist', ['relic_form_of_mist']],
        ['how_wolf', 'Triangle', 'Swim', ['relic_skill_of_wolf', 'relic_soul_of_wolf', 'relic_holy_symbol']],
        ['how_wolf', 'Cross', 'Leap out of the water', ['relic_skill_of_wolf', 'relic_soul_of_wolf', 'relic_holy_symbol']],
        ['how_wolf', 'Square', 'Wolf Charge', ['relic_skill_of_wolf', 'relic_soul_of_wolf'], 'spell_4'],
        ['how_wolf', 'R1', 'Into a bat', ['relic_soul_of_bat']],
        ['how_wolf', 'L1', 'Into mist', ['relic_form_of_mist']],
        ['how_mist', 'R1', 'Into a bat', ['relic_soul_of_bat']],
        ['how_mist', 'R2', 'Into a wolf', ['relic_soul_of_wolf']],
    ];
    it('SOTN-99: those are all the moves that wait', () =>
        expect(rows.filter(r => r.row.revealWhen).map(r => `${r.e.id}/${r.row.short ?? r.row.label}`).sort()).toEqual(
            WAITS.map(([set, , text]) => `${set}/${text}`).sort(),
        ));

    it.each(WAITS.map(w => [w[0], w[1], w[2], w] as const))('SOTN-80, SOTN-99, PAD-03: %s, %s tells of "%s" with all it needs, and with any one missing doesn’t, at any level', (set, button, text, [, , , needs, cast]) => {
        const form = { how_bat: 'relic_soul_of_bat', how_wolf: 'relic_soul_of_wolf', how_mist: 'relic_form_of_mist' }[set];
        const held = [...new Set([...needs, ...(form ? [form] : [])])];
        const row = rows.find(r => r.e.id === set && (r.row.short ?? r.row.label) === text)?.row;
        expect(row?.needs).toEqual(needs);
        for (const level of [0, 1, 2] as const) {
            expect(texts(set, save({ ...UNCAST, ...(cast ? { [cast]: true } : {}) }, held), button, level)).toContain(text);
            for (const missing of needs)
                expect(texts(set, save(CAST, ALL_RELICS.filter(r => r !== missing)), button, level), missing).not.toContain(text);
            if (cast) expect(texts(set, save(UNCAST, ALL_RELICS), button, level)).not.toContain(text);
        }
    });

    /* every button that does nothing in its set until a relic is found */
    const ASLEEP: ReadonlyArray<[set: string, button: string, needs: string[]]> = [
        ['how_foot', 'R1', ['relic_soul_of_bat']],
        ['how_foot', 'R2', ['relic_soul_of_wolf']],
        ['how_foot', 'L1', ['relic_form_of_mist']],
        ['how_bat', 'Triangle', ['relic_echo_of_bat']],
        ['how_bat', 'Square', ['relic_fire_of_bat']],
        ['how_bat', 'Circle', ['relic_fire_of_bat']],
        ['how_bat', 'R2', ['relic_soul_of_wolf']],
        ['how_bat', 'L1', ['relic_form_of_mist']],
        ['how_wolf', 'Triangle', ['relic_skill_of_wolf', 'relic_holy_symbol']],
        ['how_wolf', 'R1', ['relic_soul_of_bat']],
        ['how_wolf', 'L1', ['relic_form_of_mist']],
        ['how_mist', 'R1', ['relic_soul_of_bat']],
        ['how_mist', 'R2', ['relic_soul_of_wolf']],
    ];
    /* Mabel's own "?" (PADREF-100 to 103): a row waits for its items alone when, with them held, it is met */
    const waitsForItemsAlone = (row: ReferenceRow, s: GameState) =>
        rowView(row, s) === 'withheld' && rowView(row, { ...s, inventory: save({}, ALL_RELICS).inventory }) === 'shown';

    it.each(ASLEEP)('SOTN-122: %s, %s has no move until its relic is found, only one that waits for it, then its move', (set, button, needs) => {
        for (const missing of needs) {
            const s = save(CAST, ALL_RELICS.filter(r => r !== missing));
            expect(texts(set, s, button), missing).toEqual([]);
            const waiting = rows.filter(r => r.e.id === set && r.row.buttons?.includes(button) && waitsForItemsAlone(r.row, s));
            expect(waiting.map(r => r.row.needs?.includes(missing)), missing).toEqual([true]);
        }
        expect(texts(set, save(CAST, ALL_RELICS), button)).toHaveLength(1);
    });
    it('SOTN-122: the pack writes no "?" of its own, and no move waits for a relic while Richter is played', () => {
        expect(rows.filter(r => r.row.short === '?' || r.row.label === '?').map(r => r.at)).toEqual([]);
        const relicMoves = rows.filter(r => r.row.needs?.length && r.row.revealWhen);
        expect(relicMoves.length).toBe(WAITS.length);
        const richter = save({ ...CAST, isRichter: true });
        expect(relicMoves.filter(r => waitsForItemsAlone(r.row, richter)).map(r => r.at)).toEqual([]);
        /* and it is Richter alone that stops them */
        expect(relicMoves.filter(r => !waitsForItemsAlone(r.row, save({ ...CAST, isRichter: false }))).map(r => r.at)).toEqual([]);
    });

    it('SOTN-99: the words shown with a set name no relic but its own form’s', () => {
        const own: Record<string, string> = { how_bat: 'relic_soul_of_bat', how_wolf: 'relic_soul_of_wolf', how_mist: 'relic_form_of_mist' };
        const named = [...howTo.entries, ...section(SOTN_BASICS_SECTION_ID).entries]
            /* what every manual tells of relics: the Cube comes first (SOTN-45) */
            .filter(e => e.id !== 'how_relics')
            .flatMap(e => {
                const shown = [e.title, e.summary ?? '', ...(e.notes ?? []), ...(e.rows ?? []).filter(r => !r.revealWhen).flatMap(r => [r.label, r.detail, r.short ?? '', ...(r.also ?? [])])];
                return SOTN_RELICS.filter(r => r.id !== own[e.id] && shown.some(t => t.includes(r.label))).map(r => `${e.id}: ${r.label}`);
            });
        expect(named).toEqual([]);
    });

    it('SOTN-99: a move with a motion gives it as arrows, and what else it takes in words', () =>
        expect(rows.filter(r => r.row.sequence).map(r => [r.at, r.row.sequence, r.row.buttons, r.row.also ?? []])).toEqual([
            ['how_foot/Super jump', ['down', 'up'], ['Cross'], ['MP']],
            ['how_foot/Super jump in the air', ['down', 'up'], ['Cross'], ['MP']],
            ['how_foot/A weapon’s own move', ['down', 'down-forward', 'forward'], ['Square', 'Circle'], ['a weapon that has one', 'MP']],
            ['how_bat/Wing Smash', ['up', 'up-back', 'back', 'down-back', 'down', 'down-forward', 'forward'], ['Cross'], ['MP']],
            ['how_wolf/Wolf Charge', ['down', 'down-forward', 'forward'], ['Square'], ['MP']],
            ['how_richter/High Jump', ['down', 'up'], ['Cross'], []],
            ['how_richter/Blade Dash', ['up', 'down', 'down-forward', 'forward'], ['Square'], []],
        ]));

    it('SOTN-99: a form’s spell has the same motion as in the spell table', () => {
        const turned: Record<string, string> = { left: 'back', right: 'forward', 'up-left': 'up-back', 'down-left': 'down-back', 'down-right': 'down-forward' };
        for (const [label, spell] of [['Wing Smash', 'spell_wing_smash'], ['Wolf Charge', 'spell_wolf_charge']] as const) {
            const table = SOTN_SPELLS.find(x => x.id === spell)?.sequence.filter(w => w !== 'a').map(w => turned[w] ?? w);
            expect(rows.find(r => r.row.label === label)?.row.sequence, label).toEqual(table);
        }
    });

    /* the page keeps back a title that holds the name of a place not visited: "In the menus" was a "?" for the place called Menus */
    it('SOTN-99: no title of Ref shown from the start holds a place’s name', () => {
        const { locations } = GameManifestSchema.parse(
            JSON.parse(fs.readFileSync(new URL('../registry/games/castlevania-sotn/manifest.json', import.meta.url), 'utf8')),
        );
        const places = Object.values(locations).map(l => l.name.toLowerCase());
        const titles = (cat.reference ?? []).flatMap(r => r.entries.filter(e => !e.revealWhen).map(e => e.title));
        expect(titles.length).toBeGreaterThan(20);
        expect(titles.filter(t => places.some(p => t.toLowerCase().includes(p)))).toEqual([]);
    });

    it('SOTN-45: shows the rest of How to Play from the start', () =>
        expect(howTo.entries.filter(e => !e.revealWhen).map(e => e.id)).toEqual(['how_foot', 'how_menus', 'how_any']));

    it('SOTN-124: Controls has only what has buttons; the rest is on How to play, all of it from the start', () => {
        const buttons = (r: ReferenceRow) => (r.buttons ?? []).length;
        for (const e of howTo.entries) expect((e.rows ?? []).some(buttons), e.id).toBe(true);
        const basics = section(SOTN_BASICS_SECTION_ID);
        expect(basics.pad).toBeUndefined();
        expect(basics.entries.flatMap(e => (e.rows ?? []).filter(buttons))).toEqual([]);
        expect(basics.entries.filter(e => !e.revealWhen).map(e => e.id)).toEqual([
            'how_hearts',
            'how_sub_weapons',
            'how_relics',
            'how_spells',
            'how_levels',
            'how_ailments',
            'how_food',
            'how_saving',
            'how_map',
        ]);
    });

    /* the core's label beside the pad: 14 px words in 126 px above and below it, 154 px at its sides */
    it('SOTN-106: the words beside each button of the pad fit one line', () => {
        const s = save({ ...CAST, ta_28: true }, ALL_RELICS);
        const long = padSets(howTo).flatMap(({ id }) =>
            [...usesOf(id, s).byButton].flatMap(([button, uses]) => {
                const side = PADS.ps.buttons.find(b => b.id === button)?.side;
                const text = buttonSummary(uses).plain?.text ?? '';
                return text.length > (side === 'left' || side === 'right' ? 20 : 16) ? [`${id}/${button}: ${text}`] : [];
            }),
        );
        expect(long).toEqual([]);
    });

    it('SOTN-106: a move’s sentence doesn’t say again the relics drawn under it', () => {
        const again = rows.flatMap(({ at, row }) =>
            SOTN_RELICS.filter(r => row.needs?.includes(r.id) && row.detail.includes(r.label)).map(r => `${at}: ${r.label}`),
        );
        expect(rows.filter(r => r.row.needs).length).toBeGreaterThan(15);
        expect(again).toEqual([]);
    });

    it('SOTN-106: Start pauses in every set, and only the pause screen’s says it opens the menu', () => {
        const s = save({ isRichter: true }, ALL_RELICS);
        for (const { id } of padSets(howTo)) expect(texts(id, s, 'start')).toContain('Pause');
        const richter = usesOf('how_richter', s).byButton.get('start') ?? [];
        expect(richter.filter(u => /menu/i.test(`${u.label} ${u.text} ${u.detail}`))).toEqual([]);
        expect(entry('how_to_play', 'how_menus').summary).toBe('Start brings it up while you play Alucard.');
    });

    it('SOTN-81: a relic’s and a spell’s own text name the buttons How to Play does', () => {
        const summary = (id: string) => SOTN_RELICS.find(x => x.id === id)?.summary;
        expect(summary('relic_form_of_mist')).toContain('(L1)');
        expect(summary('relic_skill_of_wolf')).toMatch(/hold Triangle in deep water, once another relic/);
        const note = (id: string) => SOTN_SPELLS.find(x => x.id === id)?.castNote;
        expect(note('spell_tetra_spirit')).toMatch(/first ↑ for about half a second/);
        expect(note('spell_sword_brothers')).toMatch(/Hold the ↑ for a full second, let go/);
    });
});

describe('SOTN-84: a spell is told once it’s been cast', () => {
    it('SOTN-84: Ref’s spell table keeps each spell’s name and motion back until the game lists it, then ticks it', () => {
        const spells = section('spells_commands').entries;
        expect(spells.length).toBe(SOTN_SPELLS.length);
        for (const sp of SOTN_SPELLS) {
            const e = entry('spells_commands', `ref_${sp.id}`);
            expect(views(e, save())[0], sp.id).not.toBe('shown');
            expect(views(e, save())[2], sp.id).toBe('shown');
            expect(views(e, save({ [sp.flagId]: true }))[0], sp.id).toBe('shown');
        }
    });
});

describe('SOTN-100: Ref is the game’s manual, a page at a time', () => {
    const pages = cat.manual?.sections ?? [];
    const listed = (s: GameState, showsAll = false) => {
        const ctx = createEvaluationContext(cat, s);
        return listedManualSections(cat.manual, cat.reference ?? [], {
            shown: e => !e.when || evaluate(e.when, s, ctx) !== 'unmet',
            actorCount: 146,
            whenHolds: c => !c || evaluate(c, s, ctx) !== 'unmet',
        })
            .filter(p => manualSectionRevealed(p, { result: p.revealWhen ? evaluate(p.revealWhen, s, ctx) : 'unknown', showsAll }))
            .map(p => p.title);
    };
    const TEN = ['Story', 'Characters', 'Controls', 'On screen', 'How to play', 'Relics', 'Weapons', 'Spells', 'Enemies', 'Castle'];

    it('SOTN-100: the maintainer’s nine in their order, How to play after On screen (SOTN-124), then the shop and what comes later', () =>
        expect(pages.map(p => p.title)).toEqual([...TEN, 'Librarian', 'Later on', 'How it ends']));

    it('SOTN-100: every section of Ref is on one page, and none is left off', () => {
        const held = pages.flatMap(p => (p.kind === 'onScreen' ? [] : p.kind === 'story' ? [p.ref, p.soFar ?? ''] : [p.ref]));
        expect([...held].sort()).toEqual([...(cat.reference ?? []).map(r => r.id), cat.actorNotes?.reference?.id ?? ''].sort());
    });

    it('SOTN-100: the logo opens the story, and the pictures are the ones the disc’s build makes', () => {
        expect(cat.manual?.logo).toBe('sotn_title_logo');
        const screen = pages.find(p => p.kind === 'onScreen');
        expect(screen?.kind === 'onScreen' && [screen.picture, screen.callouts.map(c => c.label)]).toEqual([
            'sotn_screen',
            ['Life', 'Magic', 'Hearts', 'Sub-weapon', 'What you picked up', 'The enemy’s name', 'Your hit', 'What happened to you', 'Level up', 'Where you are', 'Whose display this is'],
        ]);
    });

    it('SOTN-100: the bar lists no page of the second castle or the endings before their time, and no Relics or Weapons with none held', () => {
        const start = save({ ta_28: false });
        expect(listed(start)).toEqual([...TEN.filter(t => t !== 'Relics' && t !== 'Weapons'), 'Librarian']);
        expect(listed(save({ invertedCastleUnlocked: true, ta_28: false }))).toEqual([...TEN.filter(t => t !== 'Relics' && t !== 'Weapons'), 'Librarian', 'Later on', 'How it ends']);
        expect(listed(save({ isRichter: true, richterGame: true, ta_28: false }))).toEqual([...TEN.filter(t => t !== 'Relics' && t !== 'Weapons'), 'Librarian', 'How it ends']);
    });

    /* Regression: the prologue is played as Richter too, and a new game's first minutes told of his own game's ending */
    it.each<[string, Record<string, boolean>, boolean]>([
        ['the prologue', { isRichter: true, richterGame: false, ta_28: false }, false],
        ['Alucard’s game', { isRichter: false, richterGame: false, ta_28: false }, false],
        ['Richter’s own game', { isRichter: true, richterGame: true, ta_28: false }, true],
        ['the game beaten', { isRichter: false, richterGame: false, ta_28: true }, true],
        ['the prologue again, the game beaten', { isRichter: true, richterGame: false, ta_28: true }, true],
    ])('SOTN-100: the ending of Richter’s own game, and its page, in %s', (_, flags, told) => {
        const s = save(flags);
        expect(reveal(entry('endings', 'ending_richter'), s)).toBe(told ? 'met' : 'unmet');
        expect(listed(s).includes('How it ends')).toBe(told);
    });

    it('SOTN-100: a player who asked to see everything has those two pages from the start', () => {
        const start = save({ ta_28: false });
        expect(listed(start, true)).toEqual([...listed(start), 'Later on', 'How it ends']);
        expect(pages.filter(p => p.when || p.revealWhen).map(p => [p.title, p.when])).toEqual([['Later on', undefined], ['How it ends', undefined]]);
    });

    describe('the relics', () => {
        const relics = section('relics').entries;
        const there = (s: GameState) => relics.filter(e => e.when && evaluate(e.when, s) !== 'unmet').map(e => e.id);

        it('SOTN-100: one for each relic a player can find', () =>
            expect(relics.map(e => e.id)).toEqual(SOTN_RELICS.filter(r => r.group !== 'extra').map(r => `ref_${r.id}`)));

        it('SOTN-100: each is told once it’s found, and has no place on the page before', () => {
            expect(there(save())).toEqual([]);
            for (const r of SOTN_RELICS.filter(x => x.group !== 'extra')) {
                const s = save(inSecondCastle(r.locationId) ? { invertedCastleUnlocked: true } : {}, [r.id]);
                expect(there(s), r.id).toEqual([`ref_${r.id}`]);
                expect(views(entry('relics', `ref_${r.id}`), s), r.id).toEqual(['shown', 'shown', 'shown']);
            }
        });
    });
});
