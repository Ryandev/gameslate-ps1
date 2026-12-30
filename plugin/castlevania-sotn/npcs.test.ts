import { evaluate, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { SOTN_CASTLE_FLAG, SOTN_CASTLE_FLAGS_BYTES } from './addresses.js';
import { stageOverlay, type Entry } from './layout.fixtures.js';
import { sotnCastlePxToWorld } from './map.js';
import { findSotnNpcs, sotnNpcPins, SOTN_NPCS, type SotnDiscFile } from './npcs.js';
import { SOTN_NPC_PIN_IDS } from './npcs.fixtures.js';
import { SOTN_ZONES } from './places.js';
import { SOTN_MILESTONES } from './items.js';
import { room } from './render.fixtures.js';
import type { SotnParsedZone } from './stage.js';
import { castleFlagsToState } from './story.js';

/*
 * A made-up disc: each person's stage has one room at cells 10,20..12,21 placing them as the
 * pack expects (the ferry landings twice each), and the boss overlay's one room is 30,5..31,5.
 */
const ROOM: [number, number, number, number] = [10, 20, 12, 21];
const BOSS_ROOM: [number, number, number, number] = [30, 5, 31, 5];

function entriesFor(stageDir: string): Entry[] {
    return SOTN_NPCS.flatMap(spec => {
        const { source } = spec;
        if ('bossDir' in source || source.stageDir !== stageDir) return [];
        return Array.from({ length: spec.places }, (_, i) => ({
            px: 40 + i * 300,
            py: 100,
            entityId: source.entityId,
            params: source.params ?? 0,
        }));
    });
}

const discOf = (overrides: Record<string, Uint8Array> = {}): SotnDiscFile => path => {
    const over = overrides[path];
    if (over) return over;
    const boss = /^BOSS\/(\w+)\//.exec(path);
    if (boss) return stageOverlay({ room: BOSS_ROOM, emptyRoom: false });
    const stage = /^ST\/(\w+)\//.exec(path)?.[1] ?? '';
    /* a stranger nobody asked for, in every stage: only the pack's ids are read */
    return stageOverlay({ room: ROOM, entries: [...entriesFor(stage), { px: 5, py: 5, entityId: 0x7f, params: 0 }] });
};

function zones(): Map<string, SotnParsedZone> {
    return new Map(
        SOTN_ZONES.map(spec => [
            spec.id,
            {
                spec,
                stageBins: new Map(),
                rooms: [
                    room({ left: ROOM[0], top: ROOM[1], right: ROOM[2], bottom: ROOM[3] }),
                    room({ left: BOSS_ROOM[0], top: BOSS_ROOM[1], right: BOSS_ROOM[2], bottom: BOSS_ROOM[3] }),
                ],
                exits: [],
                relics: [],
            },
        ]),
    );
}

const state = (flags: Record<string, boolean>, castleMap?: number[]): GameState => ({
    phase: 'in_stage',
    provenance: { source: 'ram', asOf: 0 },
    locationId: 'long-library',
    position: null,
    inventory: [],
    counters: {},
    objectives: {},
    /* every flag read, as the source gives them: none set but these */
    flags: {
        ...castleFlagsToState(new Uint8Array(SOTN_CASTLE_FLAGS_BYTES)),
        ...Object.fromEntries(SOTN_MILESTONES.map(m => [m.flagId, false])),
        ...flags,
    },
    ...(castleMap ? { flagSets: { castleMap } } : {}),
});

describe("SOTN-19: the castle's people, where the disc places them", () => {
    it('finds each where their stage places them, the ferry landings twice, a boss scene at its room', () => {
        const found = findSotnNpcs(discOf(), zones());
        expect(found.map(n => n.npcId)).toEqual(SOTN_NPCS.flatMap(s => Array<string>(s.places).fill(s.id)));
        expect(found.find(n => n.npcId === 'librarian')).toEqual({
            npcId: 'librarian',
            castleX: 10 * 256 + 40,
            castleY: 20 * 256 + 100,
        });
        expect(found.filter(n => n.npcId === 'ferryman-left').map(n => n.castleX)).toEqual([10 * 256 + 40, 10 * 256 + 340]);
        /* the Hippogryph's room, 30,5..31,5: its middle */
        expect(found.find(n => n.npcId === 'maria-hippogryph')).toEqual({
            npcId: 'maria-hippogryph',
            castleX: 31 * 256,
            castleY: 5 * 256 + 128,
        });
    });

    it('fails a person the disc places too often, too rarely, or outside their zone', () => {
        const lib = 'ST/LIB/LIB.BIN';
        const twice = stageOverlay({ room: ROOM, entries: [...entriesFor('LIB'), ...entriesFor('LIB')] });
        expect(() => findSotnNpcs(discOf({ [lib]: twice }), zones())).toThrow('librarian: the disc places them 2 times, not 1');
        expect(() => findSotnNpcs(discOf({ [lib]: stageOverlay({ room: ROOM }) }), zones())).toThrow('0 times, not 1');
        const elsewhere = stageOverlay({ room: [40, 40, 40, 40], entries: entriesFor('LIB') });
        expect(() => findSotnNpcs(discOf({ [lib]: elsewhere }), zones())).toThrow("outside long-library's rooms");
        /* every person is in the first castle: a zone of the second is a wrong table */
        const inverted = zones();
        const library = inverted.get('long-library');
        if (!library) throw new Error('no long-library');
        inverted.set('long-library', { ...library, spec: { ...library.spec, inverted: true } });
        expect(() => findSotnNpcs(discOf(), inverted)).toThrow('librarian: long-library is in the second castle');
    });

    const pins = sotnNpcPins(findSotnNpcs(discOf(), zones()), new Set(SOTN_ZONES.map(z => z.id)), sotnCastlePxToWorld, '');
    const pin = (id: string) => {
        const found = pins.find(p => p.id === id);
        if (!found) throw new Error(`no pin ${id}`);
        return found;
    };

    it('pins each as an NPC in their zone, the map\'s NPCs toggle', () => {
        expect(pins.map(p => p.id).sort()).toEqual(SOTN_NPC_PIN_IDS);
        for (const p of pins) expect(p).toMatchObject({ kind: 'npc' });
        expect(pin('npc_librarian')).toMatchObject({ label: 'Librarian', area: 'long-library', world: sotnCastlePxToWorld(2600, 5220) });
        /* only the zones asked for */
        expect(sotnNpcPins(findSotnNpcs(discOf(), zones()), new Set(['long-library']), sotnCastlePxToWorld, 'ov_').map(p => p.id)).toEqual([
            'ov_npc_librarian',
        ]);
    });

    /* the cell 10,20's pair: entered (low bit) or shown by the bought map (high bit) */
    const mapWith = (bits: number): number[] => {
        const map = new Array<number>(0x800).fill(0);
        map[(10 >> 2) + 20 * 16] = bits << ((3 - (10 & 3)) * 2);
        return map;
    };
    it.each<[string, string, GameState, boolean]>([
        ['the Librarian, unmet, his room unseen', 'npc_librarian', state({}, mapWith(0)), false],
        ['the Librarian, his room on the bought map', 'npc_librarian', state({}, mapWith(0b10)), true],
        ['the Librarian, met', 'npc_librarian', state({ metLibrarian: true }, mapWith(0)), true],
        ['a ferryman, his landing entered', 'npc_ferryman-right_0', state({}, mapWith(0b01)), true],
        ['a ferryman, met', 'npc_ferryman-left_1', state({ metFerrymanLeft: true }, mapWith(0)), true],
        ["Maria, her room entered but her scene not seen", 'npc_maria-laboratory', state({}, mapWith(0b01)), false],
        ['Maria, after the scene', 'npc_maria-laboratory', state({ metMariaInNz0: true }), true],
        ['Maria at the Holy Glasses, before', 'npc_maria-center', state({ metMariaInNz0: true }), false],
        ['Maria at the Holy Glasses, after', 'npc_maria-center', state({ metMariaInCen: true }), true],
        ['Death by the gate, before he stops Alucard', 'npc_death-entrance', state({ ta_23: false }, mapWith(0b01)), false],
        ['Death by the gate, after', 'npc_death-entrance', state({ ta_23: true }), true],
        ['Maria in the clock room, before her first scene', 'npc_maria-clock-room', state({ ta_26: false }), false],
        ['Maria in the clock room, after her first scene', 'npc_maria-clock-room', state({ ta_26: true }), true],
    ])('names %s: %s', (_name, id, s, named) => {
        const reveal = pin(id).revealWhen;
        if (!reveal) throw new Error(`${id} has no reveal`);
        expect(evaluate(reveal, s)).toBe(named ? 'met' : 'unmet');
    });

    it("SOTN-95: Maria's pin, or Death's, goes once its own scene has played; the people who stay keep theirs", () => {
        for (const spec of SOTN_NPCS)
            for (const p of pins.filter(q => q.id === `npc_${spec.id}` || q.id.startsWith(`npc_${spec.id}_`))) {
                const gone = (s: GameState) => p.hiddenWhen !== undefined && evaluate(p.hiddenWhen, s) === 'met';
                expect(gone(state({})), `${p.id} before`).toBe(false);
                expect(gone(state({ [spec.met]: true })), `${p.id} after`).toBe(['Maria', 'Death'].includes(spec.label));
                const others = SOTN_NPCS.filter(o => o.met !== spec.met).map(o => [o.met, true] as const);
                expect(gone(state(Object.fromEntries(others))), `${p.id} on the others`).toBe(false);
            }
    });

    it('waits on flags the pack reads, each one the game sets for that meeting', () => {
        const milestones = new Set(SOTN_MILESTONES.map(m => m.flagId));
        for (const spec of SOTN_NPCS)
            expect(Object.hasOwn(SOTN_CASTLE_FLAG, spec.met) || milestones.has(spec.met), spec.id).toBe(true);
        /* the clock room's: the milestone of TIMEATTACK_EVENT_FIRST_MARIA_MEET, the event its scene records */
        expect(SOTN_MILESTONES.find(m => m.flagId === SOTN_NPCS.find(s => s.id === 'maria-clock-room')?.met)?.id).toBe(
            'event_first_maria',
        );
        expect(new Set(SOTN_NPCS.map(s => s.met)).size).toBe(SOTN_NPCS.length);
    });

    /* each person's own meeting, written out, so two swapped flags fail: the decomp's enum names */
    const MET: Record<string, string> = {
        'death-entrance': 'ta_23',
        librarian: 'metLibrarian',
        'ferryman-left': 'metFerrymanLeft',
        'ferryman-right': 'metFerrymanRight',
        'maria-laboratory': 'metMariaInNz0',
        'maria-clock-room': 'ta_26',
        'maria-chapel': 'metMariaInDai',
        'maria-hippogryph': 'metMariaAfterHippogryph',
        'maria-center': 'metMariaInCen',
    };
    it.each(SOTN_NPCS.map(s => [s.id] as const))('names %s on its own meeting, not on the others', id => {
        const ids = pins.filter(p => p.id === `npc_${id}` || p.id.startsWith(`npc_${id}_`));
        expect(ids.length).toBeGreaterThan(0);
        const own = MET[id];
        if (!own) throw new Error(`no meeting for ${id}`);
        for (const p of ids) {
            const reveal = p.revealWhen;
            if (!reveal) throw new Error(`${p.id} has no reveal`);
            /* the room unseen, so only a flag can name them */
            expect(evaluate(reveal, state({ [own]: true }, mapWith(0)))).toBe('met');
            for (const other of Object.values(MET).filter(f => f !== own))
                expect(evaluate(reveal, state({ [other]: true }, mapWith(0))), `${p.id} on ${other}`).toBe('unmet');
        }
    });

    it('SOTN-02: no name or card names a twist', () => {
        const text = SOTN_NPCS.map(s => `${s.label} ${s.context}`).join(' ');
        expect(text).not.toMatch(/inverted|reverse|second castle|shaft|vlad|dracula|galamoth/i);
    });
});
