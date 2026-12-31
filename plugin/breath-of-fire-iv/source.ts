import type { GameState } from '@mabelguide/sdk';
import type { GamePlugin } from '@mabelguide/sdk/plugin';
import { BOF4_BUILD, BOF4_MODE } from './addresses.js';
import { BOF4_TRACKED, type Bof4EvidenceGroup } from './evidence.js';
import { BOF4_ELSEWHERE_ID, BOF4_GAME_ID, bof4PlaceOf, bof4Room } from './places.js';
import { bof4MapName } from './program.js';
import { readBof4Raw, type Bof4Person, type Bof4Raw } from './raw.js';

type Tracked = ReadonlySet<Bof4EvidenceGroup>;
export const BOF4_MARKS_SET = 'marks';
type PersonKey = Exclude<keyof Bof4Person, 'experience'>;
const HEALTH = ['who', 'hp', 'maxHp', 'ap', 'maxAp'] as const satisfies readonly PersonKey[];
const GEAR = ['level', 'weapon', 'armor', 'other'] as const satisfies readonly PersonKey[];
export const bof4PersonCounter = (slot: number, key: PersonKey): string => `member${slot + 1}_${key}`;
/** The lists of what is held, in the game's order. */
const LISTS = ['item', 'weapon', 'armor', 'other', 'key'] as const;
const MINUTE_MS = 60_000;

const heldCounters = ({ held }: Bof4Raw): Record<string, number> => {
    const counters: Record<string, number> = {};
    for (const { list, item, count } of held) {
        const id = `${LISTS[list] ?? 'thing'}_${item}`;
        counters[id] = (counters[id] ?? 0) + count;
    }
    return counters;
};
const partyCounters = ({ party }: Bof4Raw, keys: readonly PersonKey[]): Record<string, number> => Object.fromEntries(party.flatMap((person, slot) => keys.map(key => [bof4PersonCounter(slot, key), person[key]])));

/** The state, or null while the place isn't proven yet. */
export function bof4State(raw: Bof4Raw, asOf: number, tracked: Tracked = BOF4_TRACKED): GameState | null {
    if (!tracked.has('place')) return null;
    const place = bof4PlaceOf(bof4MapName(raw.map));
    const { leader } = raw;
    const held = tracked.has('items') ? heldCounters(raw) : {};
    return {
        phase: raw.mode === BOF4_MODE.event ? 'cutscene' : 'in_stage',
        provenance: { source: 'ram', asOf },
        locationId: place?.id ?? BOF4_ELSEWHERE_ID,
        position: place && leader && tracked.has('position') ? { x: leader.x, y: leader.height, z: leader.z, headingDeg: leader.facingDeg, roomId: bof4Room(raw.map, raw.section + leader.floor) } : null,
        inventory: Object.keys(held),
        objectives: {},
        flags: { inBattle: raw.mode === BOF4_MODE.battle },
        ...(tracked.has('marks') ? { flagSets: { [BOF4_MARKS_SET]: [...raw.marks] } } : {}),
        counters: {
            ...(tracked.has('zenny') ? { zenny: raw.zenny } : {}),
            ...(tracked.has('playtime') ? { playtimeMs: raw.minutes * MINUTE_MS } : {}),
            ...(tracked.has('party') ? partyCounters(raw, HEALTH) : {}),
            ...(tracked.has('gear') ? partyCounters(raw, GEAR) : {}),
            ...held,
        },
    };
}

export const bof4SourceFor = (tracked: Tracked = BOF4_TRACKED): GamePlugin => ({
    gameId: BOF4_GAME_ID,
    stateSchemaVersion: 2,
    capabilities: ['location', 'map_2d', 'inventory', 'stats'],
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
