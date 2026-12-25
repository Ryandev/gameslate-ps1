import {
    createEvaluationContext,
    evaluate,
    padUses,
    referenceFound,
    spoilerView,
    type GameState,
    type ReferenceEntry,
} from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { SOTN_CASTLE_FLAGS_BYTES } from './addresses.js';
import { SOTN_MILESTONES, SOTN_RELICS } from './items.js';
import { SOTN_STORY_SECTION_ID, storyEntryId } from './manual.js';
import type { SotnStoryStage } from './manual-text.js';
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
const MANUAL_IDS = ['backstory', SOTN_STORY_SECTION_ID, 'people', 'how_to_play'];
const MANUAL = MANUAL_IDS.map(section);
const ALL_TEXT = MANUAL.flatMap(s => [s.title, s.intro ?? '', ...s.entries.flatMap(textOf)]);

/* a save with every flag the decoder writes, unset (an absent flag reads unknown), then these */
const UNSET: Record<string, boolean> = {
    isRichter: false,
    ...castleFlagsToState(new Uint8Array(SOTN_CASTLE_FLAGS_BYTES)),
    ...Object.fromEntries(SOTN_MILESTONES.map(ms => [ms.flagId, false])),
};
const save = (flags: Record<string, boolean> = {}, inventory: string[] = []): GameState => ({
    phase: 'in_stage',
    provenance: { source: 'ram', asOf: 1 },
    locationId: 'castle-entrance',
    position: null,
    inventory,
    counters: {},
    objectives: {},
    flags: { ...UNSET, ...flags },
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
            'movement_gates',
            'second_castle',
            'endings',
            'librarian',
            'richter_moves',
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
        const shown = MANUAL.flatMap(s => [s.title, s.intro ?? '', ...s.entries.filter(e => !e.revealWhen).flatMap(textOf)]);
        expect(shown.filter(t => TWISTS.test(t))).toEqual([]);
    });

    /* every line of the held-back parts, but these, which tell no turn on their own */
    const NEUTRAL = new Set([
        'Richter in the Keep',
        'Alucard goes up after him.',
        'Collect all five and the road to its heart opens.',
        'Father and son',
        'Alucard turns his father down and beats him.',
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

describe('SOTN-45: how to play gives the PlayStation’s buttons three sources agree on', () => {
    it('SOTN-45: gives exactly the agreed rows, no more', () =>
        expect(section('how_to_play').entries.map(h => [h.id, h.rows?.map(r => `${r.label}: ${r.detail}`) ?? []])).toEqual([
            [
                'how_controls',
                [
                    'Move: Directional buttons',
                    'Jump: Cross',
                    'Use what’s in the right hand: Square',
                    'Use what’s in the left hand: Circle',
                    'Back dash: Triangle',
                    'Pause and the menu: Start',
                    'The map: Select',
                    'Save, in a save room: Up, under the floating shape',
                ],
            ],
            ['how_double-jump', ['Jump again in the air: Cross']],
            ['how_bat', ['Turn into a bat: R1']],
            ['how_wolf', ['Turn into a wolf: R2']],
            ['how_mist', ['Turn into mist: L1']],
            ['how_hearts', []],
            ['how_relics', []],
            ['how_spells', []],
            ['how_levels', []],
            ['how_map', []],
        ]));

    it.each([
        ['how_double-jump', 'relic_leap_stone'],
        ['how_bat', 'relic_soul_of_bat'],
        ['how_wolf', 'relic_soul_of_wolf'],
        ['how_mist', 'relic_form_of_mist'],
    ])('SOTN-45: %s shows once %s is found, and not before', (id, relic) => {
        const e = entry('how_to_play', id);
        expect(views(e, save())).toEqual(['withheld', 'masked', 'shown']);
        expect(reveal(e, save({}, [relic]))).toBe('met');
    });

    /* what the pad draws at the level that shows only what's found, and at the one that masks the rest */
    const usesOf = (s: GameState, button: string) =>
        ([0, 1] as const).map(level =>
            (padUses('ps', section('how_to_play').entries, e => views(e, s)[level] ?? 'withheld').byButton.get(button) ?? []).map(u => u.text),
        );
    it.each([
        ['Cross', 'relic_leap_stone', ['Jump'], ['Jump', 'Jump again']],
        ['R1', 'relic_soul_of_bat', [], ['Turn into a bat']],
        ['R2', 'relic_soul_of_wolf', [], ['Turn into a wolf']],
        ['L1', 'relic_form_of_mist', [], ['Turn into mist']],
    ])('SOTN-45, PAD-03: on the pad, %s tells of no move before %s is found', (button, relic, before, after) => {
        expect(usesOf(save(), button)).toEqual([before, before]);
        /* every other move's relic held, so only its own can open it */
        const others = ['relic_leap_stone', 'relic_soul_of_bat', 'relic_soul_of_wolf', 'relic_form_of_mist'].filter(r => r !== relic);
        expect(usesOf(save({}, others), button)).toEqual([before, before]);
        expect(usesOf(save({}, [relic]), button)).toEqual([after, after]);
    });

    it('SOTN-45: shows the rest of How to Play from the start', () =>
        expect(section('how_to_play').entries.filter(e => e.revealWhen).map(e => e.id)).toEqual([
            'how_double-jump',
            'how_bat',
            'how_wolf',
            'how_mist',
        ]));
});
