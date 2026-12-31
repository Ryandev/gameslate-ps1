import type { GameState } from '@mabelguide/sdk';
import type { GamePlugin } from '@mabelguide/sdk/plugin';
import { FFIV_BUILD, FFIV_RUNNING } from './addresses.js';
import { FFIV_TRACKED, type FfivEvidenceGroup } from './evidence.js';
import { countFfivChests, FFIV_CHESTS_OPENED, FFIV_SPELLS_KNOWN } from './lists.js';
import { FFIV_PEOPLE, findFfivThing } from './names.js';
import { FFIV_CHESTS_SET, FFIV_EVENTS_SET, FFIV_FILMS, FFIV_GAME_ID, FFIV_MENUS_ID, FFIV_OWNED_SET, FFIV_WORLDS, ffivPlaceOf } from './places.js';
import { readFfivRaw, type FfivGame, type FfivMember, type FfivRaw } from './raw.js';
import { FFIV_SPELLS_SET, ffivSpellMarks } from './spells.js';

type Tracked = ReadonlySet<FfivEvidenceGroup>;

export const FFIV_SLOTS = 5;
export const FFIV_WORN = ['right', 'left', 'head', 'body', 'arms'] as const;
export const FFIV_MEMBER_KEYS = ['who', 'level', 'hp', 'maxHp', 'mp', 'maxMp', 'experience', ...FFIV_WORN] as const;
export type FfivMemberKey = (typeof FFIV_MEMBER_KEYS)[number];
/** One of the five places in the party, and what is told of who stands there. */
export const ffivSlotCounter = (slot: number, key: FfivMemberKey): string => `member${slot + 1}_${key}`;
export const ffivItemId = (item: number): string => `item_${item}`;

const WORN: ReadonlySet<string> = new Set(FFIV_WORN);
/** Nothing where there is nothing to tell: an empty hand, or a number no thing has. */
const isTold = (key: FfivMemberKey, value: number): boolean => !WORN.has(key) || findFfivThing(value) !== undefined;

/** A fight's own numbers for somebody, once it has them set up. */
const inFight = (member: FfivMember, fighter: FfivMember | null | undefined): FfivMember =>
    fighter?.who === member.who && fighter.maxHp === member.maxHp ? { ...member, hp: fighter.hp, mp: fighter.mp } : member;

function partyCounters({ party, fighting }: FfivGame, isFightTracked: boolean): Record<string, number> {
    const counters: Record<string, number> = {};
    for (const [slot, member] of party.entries()) {
        if (member === null || FFIV_PEOPLE[member.who] === undefined) continue;
        const now = isFightTracked ? inFight(member, fighting?.[slot]) : member;
        for (const key of FFIV_MEMBER_KEYS) if (isTold(key, now[key])) counters[ffivSlotCounter(slot, key)] = now[key];
    }
    return counters;
}

/** What is in the bag. Two of its places have what sorts it and what throws things away: no things. */
function heldOf({ bag }: FfivGame): { inventory: string[]; counters: Record<string, number> } {
    const held = new Map<number, number>();
    for (const { item, count } of bag) if (count > 0 && findFfivThing(item)) held.set(item, (held.get(item) ?? 0) + count);
    const items = [...held].sort(([a], [b]) => a - b);
    return { inventory: items.map(([id]) => ffivItemId(id)), counters: Object.fromEntries(items.map(([id, count]) => [ffivItemId(id), count])) };
}

/** A mark for each thing that is in the bag or on somebody now. */
function ownedOf({ bag, party }: FfivGame): number[] {
    const things = [...bag.filter(slot => slot.count > 0).map(slot => slot.item), ...party.flatMap(member => (member ? FFIV_WORN.map(key => member[key]) : []))];
    const marks = Array.from({ length: 32 }, () => 0);
    for (const thing of things) marks[thing >> 3] = (marks[thing >> 3] ?? 0) | (1 << (thing & 7));
    return marks;
}

interface Where {
    readonly phase: GameState['phase'];
    readonly locationId: string;
    readonly room: number;
}
const FILM: Where = { phase: 'cutscene', locationId: FFIV_MENUS_ID, room: 0 };
const KNOWN: ReadonlySet<number> = new Set([FFIV_RUNNING.walking, FFIV_RUNNING.fight, FFIV_RUNNING.scene]);

/** Where the party is; a fight is where it was begun. Null for what isn't known. */
function whereIs({ running, where }: FfivGame): Where | null {
    if (!KNOWN.has(running)) return null;
    if (running === FFIV_RUNNING.scene) return FILM;
    if (where.on === 'world') {
        const world = FFIV_WORLDS[where.world];
        return world ? { phase: 'in_stage', locationId: world.id, room: 0 } : null;
    }
    if (FFIV_FILMS.has(where.map)) return FILM;
    const place = ffivPlaceOf(where.map);
    return place ? { phase: 'in_stage', locationId: place.id, room: where.map } : null;
}

const QUARTER_DEG = 90;
/** In the middle of the square the party is on. */
function positionOf({ where, x, y, facing }: FfivGame, { phase, room }: Where, tracked: Tracked): GameState['position'] {
    if (phase !== 'in_stage' || !tracked.has(where.on === 'world' ? 'worldMap' : 'position')) return null;
    return { x: x + 0.5, y: 0, z: y + 0.5, headingDeg: (facing & 3) * QUARTER_DEG, roomId: room };
}

/** The state, or null when what is running isn't known, or isn't proven yet. */
export function ffivState(raw: FfivRaw, asOf: number, tracked: Tracked = FFIV_TRACKED): GameState | null {
    if (!tracked.has('place')) return null;
    const provenance = { source: 'ram', asOf } as const;
    if (raw === 'title') return { phase: 'title', provenance, locationId: FFIV_MENUS_ID, position: null, objectives: {}, flags: { bagRead: false }, counters: {} };
    const where = whereIs(raw);
    if (where === null) return null;
    const held = tracked.has('items') ? heldOf(raw) : null;
    const spells = tracked.has('spells') ? ffivSpellMarks(raw.spells) : null;
    return {
        phase: where.phase,
        provenance,
        locationId: where.locationId,
        position: positionOf(raw, where, tracked),
        ...(held ? { inventory: held.inventory } : {}),
        flagSets: {
            ...(tracked.has('events') ? { [FFIV_EVENTS_SET]: [...raw.events] } : {}),
            ...(tracked.has('chests') ? { [FFIV_CHESTS_SET]: [...raw.chests] } : {}),
            ...(tracked.has('items') && tracked.has('party') ? { [FFIV_OWNED_SET]: ownedOf(raw) } : {}),
            ...(spells ? { [FFIV_SPELLS_SET]: spells.marks } : {}),
        },
        objectives: {},
        flags: { bagRead: held !== null, inBattle: raw.running === FFIV_RUNNING.fight },
        counters: {
            ...(tracked.has('gil') ? { gil: raw.gil } : {}),
            ...(tracked.has('playtime') ? { playtimeMs: raw.seconds * 1000 } : {}),
            ...(tracked.has('party') ? partyCounters(raw, tracked.has('fight')) : {}),
            ...(tracked.has('chests') ? { [FFIV_CHESTS_OPENED]: countFfivChests(raw.chests) } : {}),
            ...(spells ? { [FFIV_SPELLS_KNOWN]: spells.known } : {}),
            ...(held?.counters ?? {}),
        },
    };
}

export const ffivSourceFor = (tracked: Tracked = FFIV_TRACKED): GamePlugin => ({
    gameId: FFIV_GAME_ID,
    stateSchemaVersion: 2,
    capabilities: ['location', 'map_2d', 'inventory', 'objectives', 'stats', 'chat_chips'],
    supportedBuildIds: new Map([[FFIV_BUILD, { region: 'Final Fantasy IV, in Final Fantasy Chronicles (US, first release)' }]]),
    executableHints: [],
    createSession: memory => ({
        poll: () => {
            const raw = readFfivRaw(memory);
            return raw ? ffivState(raw, Date.now(), tracked) : null;
        },
        close: () => undefined,
    }),
});

export const ffivSource: GamePlugin = ffivSourceFor();
