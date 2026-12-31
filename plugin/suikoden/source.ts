import type { GameState } from '@mabelguide/sdk';
import type { GamePlugin } from '@mabelguide/sdk/plugin';
import { SUIKODEN_BUILD, SUIKODEN_JOINED, SUIKODEN_MODE } from './addresses.js';
import { SUIKODEN_TRACKED, type SuikodenEvidenceGroup } from './evidence.js';
import { SUIKODEN_ITEMS, SUIKODEN_PEOPLE, SUIKODEN_STARS } from './names.js';
import { SUIKODEN_CALLS_SET, SUIKODEN_FILMS, SUIKODEN_GAME_ID, SUIKODEN_JOINED_SET, SUIKODEN_MARKS_SET, SUIKODEN_MENUS_ID, SUIKODEN_MET_SET, suikodenFileOf, suikodenPlaceOf, suikodenRoom, suikodenWorldOf } from './places.js';
import { readSuikodenRaw, type SuikodenGame, type SuikodenRaw } from './raw.js';
import { suikodenCalls } from './recruits.js';

type Tracked = ReadonlySet<SuikodenEvidenceGroup>;

export const SUIKODEN_SLOTS = 6;
export const SUIKODEN_WORN = ['head', 'body', 'shield', 'other', 'other2'] as const;
export const SUIKODEN_PERSON_KEYS = ['who', 'level', 'hp', 'maxHp', 'magic1', 'magic2', 'magic3', 'magic4', 'weapon', ...SUIKODEN_WORN] as const;
/** One of the six places in the party, and what is told of who stands there. */
export const suikodenSlotCounter = (slot: number, key: (typeof SUIKODEN_PERSON_KEYS)[number]): string => `member${slot + 1}_${key}`;

const isHere = (mark: number | undefined): boolean => mark !== undefined && (mark & (SUIKODEN_JOINED.here | SUIKODEN_JOINED.gone)) === SUIKODEN_JOINED.here;

function partyCounters({ party }: SuikodenGame): Record<string, number> {
    const counters: Record<string, number> = {};
    for (const [slot, member] of party.entries()) {
        if (member === null) continue;
        const { who, level, hp, maxHp, magic, weaponLevel, things } = member;
        const values: Partial<Record<(typeof SUIKODEN_PERSON_KEYS)[number], number>> = { who, level, hp, maxHp, magic1: magic[0], magic2: magic[1], magic3: magic[2], magic4: magic[3], weapon: weaponLevel };
        for (const { item, worn } of things) {
            const place = SUIKODEN_WORN[worn - 1];
            if (place !== undefined) values[place] = item;
        }
        for (const key of SUIKODEN_PERSON_KEYS) {
            const value = values[key];
            if (value !== undefined) counters[suikodenSlotCounter(slot, key)] = value;
        }
    }
    return counters;
}

/** Everything within reach: the bag, what the party and everyone who has joined carries and wears, and the vault. */
function heldOf({ bag, vault, people, party, joined }: SuikodenGame): { inventory: string[]; counters: Record<string, number> } {
    const held = new Map<number, number>();
    const add = (item: number, count: number): void => {
        if (item > 0 && item < SUIKODEN_ITEMS.length && count > 0) held.set(item, (held.get(item) ?? 0) + count);
    };
    for (const item of bag) add(item, 1);
    for (const [item, count] of vault.entries()) add(item, count);
    const isWithUs = (who: number): boolean => (who < SUIKODEN_STARS && isHere(joined[who])) || party.some(m => m?.who === who);
    for (const { things } of people.filter(p => isWithUs(p.who))) for (const { item, count } of things) add(item, count);
    const items = [...held].sort(([a], [b]) => a - b);
    return { inventory: items.map(([id]) => `item_${id}`), counters: Object.fromEntries(items.map(([id, count]) => [`item_${id}`, count])) };
}

/** Whom the player has met as one of theirs: someone in the party now needn't be on the game's own list. */
const metOf = ({ party, behind, joined }: SuikodenGame): number[] =>
    SUIKODEN_PEOPLE.map((_, who) => ((joined[who] ?? 0) & SUIKODEN_JOINED.here) !== 0 || behind === who || party.some(m => m?.who === who) ? 1 : 0);

interface Where {
    readonly phase: GameState['phase'];
    readonly locationId: string;
    readonly room: number;
}
const { world, area, fight, justBegun, other, over, lost } = SUIKODEN_MODE;
const ENDED: ReadonlySet<number> = new Set([over, lost]);
const KNOWN: ReadonlySet<number> = new Set([justBegun, world, area, fight, other]);

/** Where the party is; a fight, and another program, are where they were begun. Null for what isn't known. */
function whereIs(raw: SuikodenGame): Where | null {
    if (ENDED.has(raw.mode)) return { phase: 'cutscene', locationId: SUIKODEN_MENUS_ID, room: 0 };
    if (!KNOWN.has(raw.mode)) return null;
    if (raw.mode === world || (raw.mode !== area && raw.isOnWorld)) {
        const part = suikodenWorldOf(raw.zone);
        return part ? { phase: 'in_stage', locationId: part.id, room: 0 } : null;
    }
    const file = suikodenFileOf(raw.zone, raw.area);
    if (file === null) return null;
    if (SUIKODEN_FILMS.has(file)) return { phase: 'cutscene', locationId: SUIKODEN_MENUS_ID, room: 0 };
    const place = suikodenPlaceOf(file);
    return place ? { phase: 'in_stage', locationId: place.id, room: suikodenRoom(file, raw.screen) } : null;
}

function positionOf({ hero, mode, isOnWorld }: SuikodenGame, { phase, room }: Where, tracked: Tracked): GameState['position'] {
    if (hero === null || phase !== 'in_stage' || !tracked.has(mode === world || (mode === fight && isOnWorld) ? 'worldMap' : 'position')) return null;
    return { x: hero.x, y: 0, z: hero.y, headingDeg: hero.facingDeg, roomId: room };
}

/** The state, or null when what is running isn't known, or isn't proven yet. */
export function suikodenState(raw: SuikodenRaw, asOf: number, tracked: Tracked = SUIKODEN_TRACKED): GameState | null {
    if (!tracked.has('place')) return null;
    const provenance = { source: 'ram', asOf } as const;
    if (raw === 'title') return { phase: 'title', provenance, locationId: SUIKODEN_MENUS_ID, position: null, objectives: {}, flags: { bagRead: false }, counters: {} };
    const where = whereIs(raw);
    if (where === null) return null;
    const isRead = tracked.has('items') && tracked.has('party') && tracked.has('joined');
    const held = isRead ? heldOf(raw) : null;
    const stars = raw.joined.slice(0, SUIKODEN_STARS).filter(isHere).length;
    const known = tracked.has('fight') || raw.mode !== fight ? raw : { ...raw, party: raw.party.map(m => m && { ...m, hp: raw.people.find(p => p.who === m.who)?.hp ?? m.hp }) };
    return {
        phase: where.phase,
        provenance,
        locationId: where.locationId,
        position: positionOf(raw, where, tracked),
        ...(held ? { inventory: held.inventory } : {}),
        flagSets: {
            ...(tracked.has('marks') ? { [SUIKODEN_MARKS_SET]: [...raw.marks] } : {}),
            ...(tracked.has('joined') && tracked.has('party') ? { [SUIKODEN_JOINED_SET]: [...raw.joined], [SUIKODEN_MET_SET]: metOf(raw) } : {}),
            ...(isRead && tracked.has('marks') && tracked.has('potch') ? { [SUIKODEN_CALLS_SET]: suikodenCalls(raw, stars) } : {}),
        },
        objectives: {},
        flags: { bagRead: held !== null, inBattle: raw.mode === fight },
        counters: {
            ...(tracked.has('potch') ? { potch: raw.potch } : {}),
            ...(tracked.has('playtime') ? { playtimeMs: raw.seconds * 1000 } : {}),
            ...(tracked.has('joined') ? { stars, castle: raw.castle } : {}),
            ...(tracked.has('party') ? partyCounters(known) : {}),
            ...(held?.counters ?? {}),
        },
    };
}

export const suikodenSourceFor = (tracked: Tracked = SUIKODEN_TRACKED): GamePlugin => ({
    gameId: SUIKODEN_GAME_ID,
    stateSchemaVersion: 2,
    capabilities: ['location', 'map_2d', 'inventory', 'stats', 'objectives', 'chat_chips'],
    supportedBuildIds: new Map([[SUIKODEN_BUILD, { region: 'Suikoden (US, first release)' }]]),
    executableHints: [],
    createSession: memory => ({
        poll: () => {
            const raw = readSuikodenRaw(memory);
            return raw ? suikodenState(raw, Date.now(), tracked) : null;
        },
        close: () => undefined,
    }),
});

export const suikodenSource: GamePlugin = suikodenSourceFor();
