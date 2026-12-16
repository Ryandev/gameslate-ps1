import fs from 'node:fs';
import {
    createEvaluationContext,
    evaluate,
    filterHintGraph,
    getActiveChips,
    HintGraphSchema,
    isMissionAvailable,
    type Condition,
    type GameState,
} from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { inSecondCastle, SOTN_KEY_GEAR, SOTN_MILESTONES, SOTN_RELICS } from './items.js';
import { sotnPack } from './pack.js';
import { SOTN_CASTLE_FLAGS_BYTES } from './addresses.js';
import { castleFlagsToState, SECOND_CASTLE_OPEN } from './story.js';

/*
 * The story's twists stay out of what shows before the player reaches them (the 2026-12-16
 * spoiler audit; gameslate-gamecube's TWW-48 is the pattern). Always shown: mission titles,
 * places and section notes (for missions reached before the throne room), the walkthrough's
 * chapter and step titles, Ref and item-guide entries with no revealWhen, the catalogue's
 * "where" lines, checklist rows whose counter is always there, grid titles and their ungated
 * slots, counter labels and the chips not gated on the second castle. A step's text shows only
 * behind its Hint, so it's left out.
 */
const REVEALS: readonly RegExp[] = [
    /\bShaft/,
    /\bInverted\b/i,
    /\bReverse\b/i,
    /\bVlad\b/,
    /possess/i,
    /mind[- ]control/i,
    /green orb|Shaft’s orb/i,
    /\b200(\.6)?%/,
];

const NOT_TEXT: ReadonlySet<string> = new Set([
    'id', 'item', 'locationId', 'needs', 'needItems', 'done', 'revealWhen', 'when', 'availableWhen',
    'collectedBy', 'icon', 'pinId', 'counter', 'flag', 'steps', 'text', 'group', 'section',
]);
const prose = (value: unknown): string[] =>
    typeof value === 'string'
        ? [value]
        : Array.isArray(value)
          ? value.flatMap(prose)
          : value !== null && typeof value === 'object'
            ? Object.entries(value).flatMap(([k, v]) => (NOT_TEXT.has(k) ? [] : prose(v)))
            : [];

const mentionsSecondCastle = (c: Condition | undefined): boolean =>
    c !== undefined && JSON.stringify(c).includes(JSON.stringify(SECOND_CASTLE_OPEN));

const { catalogue } = sotnPack;
const HINTS = HintGraphSchema.parse(
    JSON.parse(
        fs.readFileSync(new URL('../registry/games/castlevania-sotn/hints.json', import.meta.url), 'utf8'),
    ),
);
const GATED_COUNTERS: ReadonlySet<string> = new Set(['secondCastleRelics', 'vladRelics']);
const label = (where: string) => (t: string): [string, string] => [where, t];
const itemLabel = (id: string) => catalogue.items.find(i => i.id === id)?.label ?? id;

export const SHOWN: readonly [string, string][] = [
    ...catalogue.missions
        .filter(m => !mentionsSecondCastle(m.availableWhen))
        .flatMap(m => prose(m).map(label(`mission ${m.id}`))),
    ...prose(catalogue.missionSections).map(label('mission section')),
    ...(catalogue.walkthrough?.chapters ?? []).flatMap(c => [
        [`chapter ${c.id}`, c.title] as [string, string],
        ...c.steps.map(s => [`step ${s.id}`, s.title] as [string, string]),
    ]),
    ...(catalogue.reference ?? []).flatMap(r => [
        [`ref ${r.id}`, r.title] as [string, string],
        ...r.entries.filter(e => !e.revealWhen).flatMap(e => prose(e).map(label(`ref ${e.id}`))),
    ]),
    ...(catalogue.itemGuide ?? [])
        .filter(g => !g.revealWhen)
        .flatMap(g => prose(g).map(label(`item guide ${g.id}`))),
    ...catalogue.items.flatMap(i => (i.source ? [[`item ${i.id}`, i.source] as [string, string]] : [])),
    ...(catalogue.collectibles ?? [])
        .filter(set => !set.counter || !GATED_COUNTERS.has(set.counter))
        .flatMap(set => prose(set).map(label(`set ${set.id}`))),
    /* a grid whose every slot waits for the second castle is left out until one shows */
    ...(catalogue.inventoryLayouts ?? [])
        .filter(l => l.kind !== 'slotGrid' || l.slots.some(s => typeof s === 'string'))
        .flatMap(l => [
        [`layout ${l.id}`, l.title ?? ''] as [string, string],
        ...(l.kind === 'slotGrid'
            ? l.slots.flatMap(s => (typeof s === 'string' ? [[`slot ${s}`, itemLabel(s)] as [string, string]] : []))
            : []),
    ]),
    ...catalogue.counters
        .filter(c => !GATED_COUNTERS.has(c.id))
        .map(c => [`counter ${c.id}`, c.label] as [string, string]),
    ...(catalogue.counterRow ?? []).flatMap(c =>
        c.kind === 'count' && GATED_COUNTERS.has(c.counter) ? [] : [[`counter row`, c.label ?? ''] as [string, string]],
    ),
    ...(catalogue.chips ?? [])
        .filter(c => !mentionsSecondCastle(c.when))
        .flatMap(c => [label(`chip ${c.id}`)(c.label), label(`chip ${c.id}`)(c.prompt)]),
    ...HINTS.hints.flatMap(h => Object.values(h.tiers).map(label(`hint ${h.id}`))),
];

describe('SOTN-02: always-shown text names no twist', () => {
    it('reads the text it checks', () => {
        expect(SHOWN.length).toBeGreaterThan(200);
        const texts = SHOWN.map(([, t]) => t);
        expect(texts).toContain('The throne room');
        expect(texts).toContain('Soul of Bat');
    });

    it.each(REVEALS.map(r => [String(r), r] as const))('names no %s', (_, reveal) =>
        expect(SHOWN.filter(([, t]) => reveal.test(t))).toEqual([]),
    );

    it.each<[string, string]>([
        ['Free Richter Belmont from Shaft’s orb', '/\\bShaft/,/green orb|Shaft’s orb/i'],
        ['Inverted Castle & Five Relics of Vlad', '/\\bInverted\\b/i,/\\bVlad\\b/'],
        ['Confront Shaft & Dracula in Reverse Castle Center', '/\\bShaft/,/\\bReverse\\b/i'],
        ['Reveals the green orb', '/green orb|Shaft’s orb/i'],
        ['under mind control', '/mind[- ]control/i'],
        ['Unlocking the Inverted Castle (200.6% Route)', '/\\bInverted\\b/i,/\\b200(\\.6)?%/'],
        ['Richter is possessed', '/possess/i'],
        ['Shatter the Relic orb in the Long Library', ''],
    ])('flags %j', (line, want) => expect(REVEALS.filter(r => r.test(line)).map(String).join()).toBe(want));
});

/* every flag the decoder writes, unset: an absent flag reads as unknown, not as unset */
const UNSET: Record<string, boolean> = {
    isRichter: false,
    ...castleFlagsToState(new Uint8Array(SOTN_CASTLE_FLAGS_BYTES)),
    ...Object.fromEntries(SOTN_MILESTONES.map(ms => [ms.flagId, false])),
};
const state = (over: Omit<Partial<GameState>, 'flags'> & { flags?: Record<string, boolean> }): GameState => ({
    phase: 'in_stage',
    provenance: { source: 'ram', asOf: 0 },
    locationId: 'castle-entrance',
    position: null,
    inventory: [],
    counters: {},
    objectives: {},
    ...over,
    flags: { ...UNSET, ...over.flags },
});
const ctx = (s: GameState) => createEvaluationContext(catalogue, s);
const mission = (id: string) => {
    const m = catalogue.missions.find(x => x.id === id);
    if (!m) throw new Error(`no mission ${id}`);
    return m;
};

describe('SOTN-03: a mission shows once its place is reached', () => {
    const throneRoom = SOTN_MILESTONES.find(ms => ms.flagId === 'ta_14');
    const glasses = SOTN_MILESTONES.find(ms => ms.flagId === 'ta_24');
    const finale = SOTN_MILESTONES.find(ms => ms.flagId === 'ta_28');
    if (!throneRoom || !glasses || !finale) throw new Error('missing milestone');

    it.each<[string, string, Record<string, boolean>, boolean]>([
        ['the throne room, Keep unseen', throneRoom.id, {}, false],
        ['the throne room, Keep seen', throneRoom.id, { 'seen_castle-keep': true }, true],
        ['the Holy Glasses, floor shut', glasses.id, {}, false],
        ['the Holy Glasses, floor open', glasses.id, { cenOpen: true }, true],
        ['the finale, second castle shut', finale.id, { 'seen_castle-keep': true, cenOpen: true }, false],
        ['the finale, second castle open', finale.id, { invertedCastleUnlocked: true }, true],
    ])('%s', (_, id, flags, shown) =>
        expect(isMissionAvailable(mission(id), state({ flags }), ctx(state({ flags })))).toBe(shown),
    );

    it('every mission but the prologue waits on a place', () => {
        const always = catalogue.missions.filter(m => !m.availableWhen).map(m => m.id);
        expect(always).toEqual(SOTN_MILESTONES.filter(ms => ms.locationId === 'prologue-bloodlines').map(ms => ms.id));
    });

    it('every second-castle mission waits on the second castle', () => {
        for (const ms of SOTN_MILESTONES.filter(m => inSecondCastle(m.locationId)))
            expect(mission(ms.id).availableWhen, ms.id).toEqual(SECOND_CASTLE_OPEN);
    });
});

describe('SOTN-02: second-castle slots and guide entries wait for it', () => {
    const slotsShown = (open: boolean) =>
        (catalogue.inventoryLayouts ?? []).flatMap(l =>
            l.kind === 'slotGrid'
                ? l.slots.flatMap(s =>
                      typeof s === 'string'
                          ? [s]
                          : 'id' in s && evaluate(s.when, state({ flags: { invertedCastleUnlocked: open } })) === 'met'
                            ? [s.id]
                            : [],
                  )
                : [],
        );

    it('a relic or heirloom from the second castle has no slot until it opens', () => {
        const second = [...SOTN_RELICS, ...SOTN_KEY_GEAR].filter(r => inSecondCastle(r.locationId)).map(r => r.id);
        expect(second.length).toBeGreaterThan(10);
        expect(slotsShown(false).filter(id => second.includes(id))).toEqual([]);
        expect(second.filter(id => !slotsShown(true).includes(id) && catalogue.inventoryLayouts?.some(l => l.kind === 'slotGrid' && l.slots.some(s => typeof s !== 'string' && 'id' in s && s.id === id)))).toEqual([]);
    });

    it('their item-guide entries open with the second castle', () => {
        for (const g of catalogue.itemGuide ?? []) {
            const spec = [...SOTN_RELICS, ...SOTN_KEY_GEAR].find(r => r.id === g.id);
            if (spec && inSecondCastle(spec.locationId)) expect(g.revealWhen, g.id).toEqual(SECOND_CASTLE_OPEN);
        }
    });

    it("the throne room's Ref entry opens with the glasses", () => {
        const entry = catalogue.reference?.flatMap(r => r.entries).find(e => e.id === 'gate_inverted_castle');
        expect(entry?.revealWhen).toEqual({ has: 'gear_holy_glasses' });
    });
});

describe('SOTN-05: a gentle word before the throne room', () => {
    const chipIds = (s: GameState) => getActiveChips(catalogue, s, { location: 'Castle Keep' }, ctx(s)).map(c => c.id);
    const keep = (over: Omit<Partial<GameState>, 'flags'> & { flags?: Record<string, boolean> }) =>
        state({ locationId: 'castle-keep', ...over });

    it.each<[string, GameState, boolean]>([
        ['in the Keep, fight ahead, no glasses', keep({}), true],
        ['elsewhere', keep({ locationId: 'clock-tower' }), false],
        ['glasses held', keep({ inventory: ['gear_holy_glasses'] }), false],
        ['fight done', keep({ flags: { ta_14: true } }), false],
        ["Richter's game", keep({ flags: { isRichter: true } }), false],
    ])('%s', (_, s, shown) => expect(chipIds(s).includes('sotn_before_throne_room')).toBe(shown));

    it('the chip names nothing', () => {
        const chip = catalogue.chips?.find(c => c.id === 'sotn_before_throne_room');
        expect(chip?.prompt).toMatch(/name nothing/);
        expect(`${chip?.label} ${chip?.prompt}`).not.toMatch(/Glasses|Richter|orb|Maria|ending/i);
    });

    it("the walkthrough's step names the room, not the fight", () => {
        const step = catalogue.walkthrough?.chapters.flatMap(c => c.steps).find(s => s.done && JSON.stringify(s.done).includes('ta_14'));
        expect(step?.title).toBe('The Keep’s throne room');
    });
});

describe('SOTN-11: tiered hints for the classic stuck points', () => {
    const known = new Set([...catalogue.items.map(i => i.id), ...Object.keys(UNSET)]);
    it('each hint names only items and flags the pack knows', () => {
        expect(HINTS.gameId).toBe(sotnPack.id);
        expect(HINTS.hints.length).toBeGreaterThanOrEqual(8);
        for (const h of HINTS.hints)
            for (const id of [
                ...(h.requires.inventory ?? []),
                ...(h.requires.flags ?? []),
                ...(h.excludes.inventory ?? []),
                ...(h.excludes.flags ?? []),
            ])
                expect(known.has(id), `${h.id}: ${id}`).toBe(true);
    });

    const offered = (s: GameState) =>
        filterHintGraph(HINTS, s, 3, { shuffled: false }).map(h => [h.id, Object.keys(h.availableTiers).length]);

    it.each<[string, GameState, [string, number][]]>([
        ['SOTN-05: in the Keep, before its fight, without the glasses', state({ locationId: 'castle-keep' }), [['sotn-throne-room', 2]]],
        ['glasses held', state({ locationId: 'castle-keep', inventory: ['gear_holy_glasses'] }), []],
        ['fight done', state({ locationId: 'castle-keep', flags: { ta_14: true } }), []],
        ['both rings, floor shut', state({ locationId: 'clock-tower', inventory: ['gear_gold_ring', 'gear_silver_ring'] }), [['sotn-two-rings', 3]]],
        ['both rings, floor open', state({ locationId: 'clock-tower', inventory: ['gear_gold_ring', 'gear_silver_ring'], flags: { cenOpen: true } }), []],
    ])('%s', (_, s, want) => expect(offered(s)).toEqual(want));
});
