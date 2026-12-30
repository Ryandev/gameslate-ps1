import fs from 'node:fs';
import {
    createEvaluationContext,
    evaluate,
    filterHintGraph,
    getActiveChips,
    HintGraphSchema,
    spoilerProblems,
    type Condition,
    type GameState,
} from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { SOTN_BAG_ITEMS } from './equipment.js';
import { inSecondCastle, SOTN_KEY_GEAR, SOTN_MILESTONES, SOTN_SUBWEAPONS, SOTN_RELICS } from './items.js';
import { sotnPack } from './pack.js';
import { SOTN_CASTLE_FLAGS_BYTES } from './addresses.js';
import { castleFlagsToState, SECOND_CASTLE_OPEN } from './story.js';
import { withStepsHeldByCastle } from './step-turns.fixtures.js';

/*
 * The story's twists stay out of what shows before the player reaches them (the 2026-12-16
 * spoiler audit; mabelguide-gamecube's TWW-48 is the pattern). Always shown: mission titles,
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
    /* a first one says there is a second */
    /\bfirst[- ]castle\b/i,
    /\bVlad\b/,
    /possess/i,
    /mind[- ]control/i,
    /green orb|Shaft’s orb/i,
    /\b200(\.6)?%/,
    /* the game going on past the throne-room fight is the twist itself; more than one ending says so too */
    /\b(after|past|beyond)\b[^.]*\bthrone[- ]room\b/i,
    /\bendings\b|\b(other|another|bad|good|true|best|worst|second|alternate)\s+ending\b/i,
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

const { catalogue } = sotnPack;
const HINTS = HintGraphSchema.parse(
    JSON.parse(
        fs.readFileSync(new URL('../registry/games/castlevania-sotn/hints.json', import.meta.url), 'utf8'),
    ),
);
const label = (where: string) => (t: string): [string, string] => [where, t];
const ungated = <T extends { revealWhen?: Condition }>(x: T) => !x.revealWhen;
const shownItem = (id: string) => catalogue.items.find(i => i.id === id && !i.revealWhen);
/*
 * the bag's pieces (SOTN-47): each is drawn only by its slot, which is there only while he owns it
 * (`equipment.test.ts`), so its name, the Reverse cloak's say, and its card are drawn only once found.
 * Its count is the slot's ×N, and stands in no layout of its own
 */
const OWNED_ONLY: ReadonlySet<string> = new Set(
    (catalogue.inventoryLayouts ?? []).flatMap(l =>
        l.kind === 'slotGrid' && l.id.startsWith('bag_')
            ? l.slots.flatMap(s =>
                  typeof s !== 'string' && 'when' in s && JSON.stringify(s.when).includes(JSON.stringify({ has: s.id })) ? [s.id] : [],
              )
            : [],
    ),
);
const COUNT_ONLY: ReadonlySet<string> = new Set(
    catalogue.items.flatMap(i => {
        if (!OWNED_ONLY.has(i.id) || i.count === undefined) return [];
        const elsewhere = JSON.stringify({ ...catalogue, counters: [], items: [] }).includes(`"${i.count}"`);
        return elsewhere ? [] : [i.count];
    }),
);
const pieceCards = (catalogue.itemGuide ?? []).filter(g => g.item !== undefined && OWNED_ONLY.has(g.item));
const chipGated = (c: Condition | undefined) =>
    c !== undefined && JSON.stringify(c).includes(JSON.stringify(SECOND_CASTLE_OPEN));

/* the text drawn before the second castle opens, at the default level and above it */
export const SHOWN: readonly [string, string][] = [
    /* a first-castle mission shows at level 2 whether reached or not */
    ...catalogue.missions
        .filter(m => !chipGated(m.revealWhen))
        .flatMap(m => prose(m).map(label(`mission ${m.id}`))),
    ...prose(catalogue.missionSections).map(label('mission section')),
    ...(catalogue.walkthrough?.chapters ?? []).filter(ungated).flatMap(c => [
        [`chapter ${c.id}`, c.title] as [string, string],
        ...c.steps.filter(ungated).map(s => [`step ${s.id}`, s.title] as [string, string]),
    ]),
    /*
     * a Ref section's heading and intro are drawn at every level whatever its entries gate: the
     * sdk's ReferenceSection has no revealWhen of its own, and the core's ReferenceSections draws
     * every heading
     */
    ...(catalogue.reference ?? []).flatMap(r => [
        [`ref ${r.id}`, r.title] as [string, string],
        ...(r.intro ? [[`ref ${r.id} intro`, r.intro] as [string, string]] : []),
        ...(r.badge ? [[`ref ${r.id} badge`, r.badge] as [string, string]] : []),
        /* a row with a reveal of its own is held back at every level until it's met (PADREF-34) */
        ...r.entries.filter(ungated).flatMap(e => prose({ ...e, rows: e.rows?.filter(ungated) }).map(label(`ref ${e.id}`))),
    ]),
    ...(catalogue.itemGuide ?? []).filter(g => !pieceCards.includes(g)).filter(ungated).flatMap(g => prose(g).map(label(`item guide ${g.id}`))),
    ...catalogue.items
        .filter(ungated)
        .flatMap(i => [[`item ${i.id}`, i.label] as [string, string], ...(i.source ? [[`item ${i.id}`, i.source] as [string, string]] : [])]),
    /*
     * a row whose `when` is the second castle opening isn't in the list until it opens (ITEMS-43);
     * one also behind a revealWhen stays unnamed where `when` can't be read (the test below)
     */
    ...(catalogue.collectibles ?? [])
        .filter(ungated)
        .flatMap(set =>
            prose({ ...set, entries: set.entries?.filter(e => !(chipGated(e.when) && e.revealWhen)) }).map(
                label(`set ${set.id}`),
            ),
        ),
    ...(catalogue.inventoryLayouts ?? []).filter(ungated).flatMap(l => [
        [`layout ${l.id}`, l.title ?? ''] as [string, string],
        ...(l.kind === 'slotGrid'
            ? l.slots.flatMap(s => {
                  const item = typeof s === 'string' ? shownItem(s) : undefined;
                  return item ? [[`slot ${item.id}`, item.label] as [string, string]] : [];
              })
            : []),
    ]),
    ...catalogue.counters
        .filter(ungated)
        .filter(c => !COUNT_ONLY.has(c.id))
        .map(c => [`counter ${c.id}`, c.label] as [string, string]),
    ...(catalogue.counterRow ?? []).map(c => [`counter row`, c.label ?? ''] as [string, string]),
    ...(catalogue.chips ?? [])
        .filter(c => !chipGated(c.when))
        .flatMap(c => [label(`chip ${c.id}`)(c.label), label(`chip ${c.id}`)(c.prompt)]),
    ...HINTS.hints.flatMap(h => Object.values(h.tiers).map(label(`hint ${h.id}`))),
];

describe('SOTN-47: what is left out of the always-shown text', () => {
    it('is exactly the bag’s pieces and their counts, so widening the set is deliberate', () => {
        expect([...OWNED_ONLY].sort()).toEqual(SOTN_BAG_ITEMS.map(b => b.id).sort());
        expect([...COUNT_ONLY].sort()).toEqual(SOTN_BAG_ITEMS.map(b => b.countId).sort());
    });

    it('SOTN-142: and past its own name, a piece’s card says no twist until the row that does is reached', () => {
        const said = pieceCards.flatMap(({ title, ...e }) =>
            prose({ ...e, rows: e.rows?.filter(ungated) }).map((t): [string, string] => [title, t]),
        );
        expect(said.length).toBeGreaterThan(SOTN_BAG_ITEMS.length);
        expect(said.filter(([, t]) => REVEALS.some(r => r.test(t)))).toEqual([]);
    });
});

describe('SOTN-02: always-shown text names no twist', () => {
    it('SOTN-25: every row held back for the second castle is also named only once reached, and unmet while it is shut', () => {
        const held = (catalogue.collectibles ?? []).flatMap(s => (s.entries ?? []).filter(e => chipGated(e.when)));
        expect(held.length).toBeGreaterThan(0);
        expect(held.filter(e => !e.revealWhen).map(e => e.id)).toEqual([]);
        const shut = { ...castleFlagsToState(new Uint8Array(SOTN_CASTLE_FLAGS_BYTES)) };
        const state: GameState = {
            phase: 'in_stage',
            provenance: { source: 'ram', asOf: 0 },
            locationId: 'castle-entrance',
            position: null,
            inventory: [],
            objectives: {},
            flags: shut,
            counters: {},
        };
        expect(held.filter(e => e.when && evaluate(e.when, state) !== 'unmet').map(e => e.id)).toEqual([]);
    });

    it('reads the text it checks', () => {
        expect(SHOWN.length).toBeGreaterThan(200);
        const texts = SHOWN.map(([, t]) => t);
        expect(texts).toContain('The Keep’s throne room');
        expect(texts).toContain('Soul of Bat');
    });

    it('reads every Ref section’s heading, intro and badge, those of sections whose every entry waits on a reveal too', () => {
        const sections = catalogue.reference ?? [];
        expect(sections.some(r => r.entries.every(e => e.revealWhen))).toBe(true);
        const texts = SHOWN.map(([, t]) => t);
        for (const r of sections) {
            expect(texts, r.id).toContain(r.title);
            if (r.intro) expect(texts, r.id).toContain(r.intro);
            if (r.badge) expect(texts, r.id).toContain(r.badge);
        }
    });

    /*
     * A section whose every entry waits on a reveal still draws its heading, intro and count at
     * every level, and a reworded heading can tell a twist no word list knows, so they're pinned
     * here for a reviewer to read. The count is as the core's ReferenceSections (countBadge) draws
     * it before anything is done or revealed: the pack's badge, else the rows the save ticks off,
     * else every row.
     */
    it('a section held back whole tells nothing by its heading, intro or count', () => {
        const drawn = (catalogue.reference ?? [])
            .filter(r => r.entries.every(e => e.revealWhen))
            .map(r => {
                const tracked = r.entries.filter(e => e.item ?? e.done).length;
                const count = r.badge ?? `0/${tracked > 0 ? tracked : r.entries.length}`;
                return [r.id, r.title, r.intro ?? '', count];
            });
        expect(drawn).toEqual([
            ['spells_commands', 'Alucard Spells & Button Inputs', 'Each opens once you’ve cast it or bought it. A is an attack button, Square or Circle, and the arrows are for facing right: turn them round when you face left. Most motions work from the start, if you have the MP.', '0/8'],
            ['weapons', 'Weapons', 'What you have now, and what each can do. Motions are for facing right: turn them round when you face left. The ones that start with ↓ need the ground, and with too little MP you get the plain attack.', ''],
            ['second_castle', 'Later on', '', '0/2'],
            ['endings', 'How it ends', 'Each entry opens as you get there.', ''],
        ]);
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
        ['After the throne room', '/\\b(after|past|beyond)\\b[^.]*\\bthrone[- ]room\\b/i'],
        ['Endings', '/\\bendings\\b|\\b(other|another|bad|good|true|best|worst|second|alternate)\\s+ending\\b/i'],
        ['the true ending', '/\\bendings\\b|\\b(other|another|bad|good|true|best|worst|second|alternate)\\s+ending\\b/i'],
        ['How it ends', ''],
        ['The Keep’s throne room', ''],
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

describe('SOTN-03: a mission is named once its place is reached', () => {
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
    ])('%s', (_, id, flags, shown) => {
        const reveal = mission(id).revealWhen;
        expect(reveal).toBeDefined();
        if (reveal) expect(evaluate(reveal, state({ flags })) === 'met').toBe(shown);
    });

    it('every mission but the prologue waits on a place', () => {
        const always = catalogue.missions.filter(m => !m.revealWhen).map(m => m.id);
        expect(always).toEqual(SOTN_MILESTONES.filter(ms => ms.locationId === 'prologue-bloodlines').map(ms => ms.id));
    });

    it('every second-castle mission waits on the second castle', () => {
        for (const ms of SOTN_MILESTONES.filter(m => inSecondCastle(m.locationId)))
            expect(mission(ms.id).revealWhen, ms.id).toEqual(ms.group === 'side' ? { all: [SECOND_CASTLE_OPEN, expect.anything()] } : SECOND_CASTLE_OPEN);
    });
});

describe('SOTN-02: second-castle things wait for it', () => {
    const SECOND = [...SOTN_RELICS, ...SOTN_KEY_GEAR].filter(r => inSecondCastle(r.locationId));

    it('a relic or heirloom from the second castle is revealed with it', () => {
        expect(SECOND.length).toBeGreaterThan(10);
        for (const r of SECOND)
            expect(catalogue.items.find(i => i.id === r.id)?.revealWhen, r.id).toEqual(SECOND_CASTLE_OPEN);
    });

    it("the second castle's set, counters and chapter are revealed with it", () => {
        const gate = (x: { revealWhen?: Condition } | undefined) => x?.revealWhen;
        expect(gate(catalogue.collectibles.find(c => c.id === 'second_castle_relics'))).toEqual(SECOND_CASTLE_OPEN);
        for (const id of ['secondCastleRelics', 'vladRelics'])
            expect(gate(catalogue.counters.find(c => c.id === id)), id).toEqual(SECOND_CASTLE_OPEN);
        expect(gate(catalogue.walkthrough?.chapters.at(-1))).toEqual(SECOND_CASTLE_OPEN);
    });

    /* a grid kept back whole is drawn as a box with no heading, which says nothing at all */
    it('SOTN-157: every relic grid has its heading from the start, and the late one holds nothing but relics each kept back by its own reveal', () => {
        const grids = catalogue.inventoryLayouts.flatMap(l => (l.kind === 'slotGrid' ? [l] : []));
        expect(grids.filter(l => l.revealWhen).map(l => l.id)).toEqual([]);
        const late = grids.find(l => l.title === 'Late-Game Relics');
        const ids = late?.slots.flatMap(s => (typeof s === 'string' ? [s] : 'chain' in s ? s.chain : [s.id])) ?? [];
        expect(ids.length).toBe(5);
        for (const id of ids) expect(catalogue.items.find(i => i.id === id)?.revealWhen, id).toEqual(SECOND_CASTLE_OPEN);
    });

    it('SOTN-02: spoilerProblems finds no always-drawn title or chip names what a reveal keeps back', () => {
        /* Ref names all nine sub-weapons from the start (SOTN-103): their reveal only waits for a save to be read (SOTN-111) */
        expect(spoilerProblems(withStepsHeldByCastle(catalogue), { allowedNames: SOTN_SUBWEAPONS.map(s => s.label) })).toEqual([]);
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

    it("no step before the second castle's says, in its title or its text, what the throne room's fight hides", () => {
        const steps = (catalogue.walkthrough?.chapters ?? []).filter(c => !c.revealWhen).flatMap(c => c.steps);
        expect(steps.length).toBeGreaterThan(40);
        /* that the glasses show something else to strike, or that the man in the Keep is Richter: the prologue's step plays as him */
        const hidden = [...REVEALS, /what (they|the glasses) show/i, /\binstead of (the man|him|Richter)\b/i, /\bthe man you\b/i, /\borb above\b/i];
        const told = steps.flatMap(s =>
            [...hidden, ...(s.id === 'prologue_dracula' ? [] : [/\bRichter\b/])].filter(r => r.test(`${s.title} ${s.text}`)).map(r => `${s.id}: ${r}`),
        );
        expect(told).toEqual([]);
        expect(steps.find(s => s.id === 'throne_room')?.text).toMatch(/Wear the Holy Glasses in the fight\.$/);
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
