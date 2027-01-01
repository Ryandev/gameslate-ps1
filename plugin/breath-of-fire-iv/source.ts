import type { GameState } from '@mabelguide/sdk';
import type { GamePlugin } from '@mabelguide/sdk/plugin';
import { BOF4_BUILD, BOF4_MODE } from './addresses.js';
import { BOF4_TRACKED, type Bof4EvidenceGroup } from './evidence.js';
import { BOF4_HELD_LISTS } from './names.js';
import { BOF4_ELSEWHERE_ID, BOF4_GAME_ID, BOF4_MENUS_ID, bof4PlaceOf, bof4Room, BOF4_WORLD } from './places.js';
import { bof4MapName } from './map-number.js';
import { BOF4_CHESTS_SET, BOF4_FINDS_SET } from './treasure.js';
import { BOF4_FEATS, bof4Gave } from './feats.js';
import { BOF4_MASTERS, BOF4_SHAPES_COUNTER, bof4FeatCounter, bof4GaveCounter, bof4ShapeFlag } from './masters.js';
import { BOF4_MARKS_SET } from './marks.js';
import { bof4FoeKey, bof4IsNamed, BOF4_KINDS_SET } from './foe-notes.js';
import { bof4Known, bof4KnownCount, BOF4_KNOWN_COUNTER, BOF4_KNOWN_SET } from './skill-list.js';
import { bof4EverHad, BOF4_HAD_COUNTER, bof4HadCount, BOF4_HAD_SET } from './thing-list.js';
import { withBof4Next } from './next-flag.js';
import { readBof4Raw, type Bof4Person, type Bof4Raw } from './raw.js';

type Tracked = ReadonlySet<Bof4EvidenceGroup>;
type PersonKey = Exclude<keyof Bof4Person, 'experience' | 'magic'>;
const HEALTH = ['who', 'hp', 'maxHp', 'ap', 'maxAp'] as const satisfies readonly PersonKey[];
const NEXT = ['toNext'] as const satisfies readonly PersonKey[];
const GEAR = ['level', 'weapon', 'armor', 'other'] as const satisfies readonly PersonKey[];
/** What is said of each in the party. */
export const BOF4_PERSON_KEYS = ['who', 'level', 'toNext', 'hp', 'maxHp', 'ap', 'maxAp', 'weapon', 'armor', 'other'] as const satisfies readonly PersonKey[];
export const bof4PersonCounter = (slot: number, key: PersonKey): string => `member${slot + 1}_${key}`;
const MINUTE_MS = 60_000;

const heldCounters = ({ held }: Bof4Raw): Record<string, number> => {
    const counters: Record<string, number> = {};
    for (const { list, item, count } of held) {
        const id = `${BOF4_HELD_LISTS[list] ?? 'thing'}_${item}`;
        counters[id] = (counters[id] ?? 0) + count;
    }
    return counters;
};
const partyCounters = ({ party }: Bof4Raw, keys: readonly PersonKey[]): Record<string, number> => Object.fromEntries(party.flatMap((person, slot) => keys.flatMap((key): [string, number][] => {
    const value = person[key];
    return value === null ? [] : [[bof4PersonCounter(slot, key), value]];
})));

const masterCounters = ({ deeds: { feats, gave } }: Bof4Raw): Record<string, number> => Object.fromEntries<number>([
    ...BOF4_FEATS.map((feat): [string, number] => [bof4FeatCounter(feat), feats[feat]]),
    ...BOF4_MASTERS.map(({ marks }, i): [string, number] => [bof4GaveCounter(i), bof4Gave(gave[i] ?? 0, marks.length)]),
]);

/** How far from the player those of a fight are drawn, in the map's own squares: a few steps, on the same floor. */
const STEPS_OFF = 2;
/** One with more is there for a scene, and its bar would never move. */
const MOST_HP = 1_000_000;
/**
 * Those of a fight on the Map, each with its name and its bar. The game fights where one stands but says nowhere here how they stand, so they are
 * drawn in a ring round the player: that they are here is the game's, and where in the ring is ours (README).
 */
function foesOnMap({ foes }: Bof4Raw, position: GameState['position']): NonNullable<GameState['enemies']> {
    if (position === null) return [];
    return foes.map(({ slot, name, hp, maxHp, ownHp }, i) => {
        const turn = (2 * Math.PI * (i + 0.5)) / foes.length;
        return {
            id: `foe_${slot}`, label: bof4IsNamed(name) ? name : 'Enemy', notes: bof4FoeKey(name, ownHp),
            x: position.x + STEPS_OFF * Math.cos(turn), y: position.y, z: position.z + STEPS_OFF * Math.sin(turn),
            ...(position.roomId === undefined ? {} : { roomId: position.roomId }),
            ...(maxHp < MOST_HP ? { health: { left: hp, full: maxHp } } : {}),
        };
    });
}

/** The state, or null while the place isn't proven yet. */
export function bof4State(raw: Bof4Raw | 'title', asOf: number, tracked: Tracked = BOF4_TRACKED): GameState | null {
    if (!tracked.has('place')) return null;
    if (raw === 'title') return { phase: 'title', provenance: { source: 'ram', asOf }, locationId: BOF4_MENUS_ID, position: null, inventory: [], objectives: {}, flags: {} };
    const file = bof4MapName(raw.map);
    const place = bof4PlaceOf(file);
    const { leader } = raw;
    const held = tracked.has('items') ? heldCounters(raw) : {};
    const everHad = bof4EverHad(raw);
    const known = bof4Known(raw);
    const flagSets = {
        ...(tracked.has('marks') ? { [BOF4_MARKS_SET]: [...raw.marks] } : {}),
        ...(tracked.has('treasure') ? { [BOF4_CHESTS_SET]: [...raw.chests], [BOF4_FINDS_SET]: [...raw.finds] } : {}),
        ...(tracked.has('had') ? { [BOF4_HAD_SET]: everHad } : {}),
        ...(tracked.has('magic') ? { [BOF4_KNOWN_SET]: known } : {}),
        ...(tracked.has('kinds') ? { [BOF4_KINDS_SET]: [...raw.kinds] } : {}),
    };
    const position = place && leader && tracked.has('position') ? { x: leader.x, y: leader.height, z: leader.z, headingDeg: leader.facingDeg, roomId: bof4Room(raw.map, raw.section + leader.floor) } : null;
    const state: GameState = {
        phase: raw.mode === BOF4_MODE.event ? 'cutscene' : 'in_stage',
        provenance: { source: 'ram', asOf },
        locationId: place?.id ?? (file === BOF4_WORLD.file ? BOF4_WORLD.id : BOF4_ELSEWHERE_ID),
        position,
        ...(tracked.has('foes') && raw.mode === BOF4_MODE.battle ? { enemies: foesOnMap(raw, position) } : {}),
        inventory: Object.keys(held),
        objectives: {},
        flags: { inBattle: raw.mode === BOF4_MODE.battle, ...(tracked.has('shapes') ? Object.fromEntries(raw.deeds.shapes.map((has, i) => [bof4ShapeFlag(i), has])) : {}) },
        ...(Object.keys(flagSets).length > 0 ? { flagSets } : {}),
        counters: {
            ...(tracked.has('zenny') ? { zenny: raw.zenny } : {}),
            ...(tracked.has('playtime') ? { playtimeMs: raw.minutes * MINUTE_MS } : {}),
            ...(tracked.has('party') ? partyCounters(raw, HEALTH) : {}),
            ...(tracked.has('gear') ? partyCounters(raw, GEAR) : {}),
            ...(tracked.has('next') ? partyCounters(raw, NEXT) : {}),
            ...held,
            ...(tracked.has('had') ? { [BOF4_HAD_COUNTER]: bof4HadCount(everHad) } : {}),
            ...(tracked.has('magic') ? { [BOF4_KNOWN_COUNTER]: bof4KnownCount(known) } : {}),
            ...(tracked.has('masters') ? masterCounters(raw) : {}),
            ...(tracked.has('shapes') ? { [BOF4_SHAPES_COUNTER]: raw.deeds.shapes.filter(Boolean).length } : {}),
        },
    };
    return tracked.has('marks') ? withBof4Next(state) : state;
}

export const bof4SourceFor = (tracked: Tracked = BOF4_TRACKED): GamePlugin => ({
    gameId: BOF4_GAME_ID,
    stateSchemaVersion: 2,
    capabilities: ['location', 'map_2d', 'inventory', 'stats', 'objectives', 'chat_chips'],
    supportedBuildIds: new Map([[BOF4_BUILD, { region: 'Breath of Fire IV (US)' }]]),
    executableHints: [],
    createSession: memory => ({
        poll: () => {
            const raw = readBof4Raw(memory);
            return raw ? bof4State(raw, Date.now(), tracked) : null;
        },
        close: () => undefined,
    }),
});
export const bof4Source: GamePlugin = bof4SourceFor();
