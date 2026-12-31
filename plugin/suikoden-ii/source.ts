import type { GameState } from '@mabelguide/sdk';
import type { GamePlugin } from '@mabelguide/sdk/plugin';
import { SUIKODEN2_BUILD, SUIKODEN2_JOINED } from './addresses.js';
import { SUIKODEN2_TRACKED, type Suikoden2EvidenceGroup } from './evidence.js';
import { SUIKODEN2_PEOPLE } from './people.js';
import {
    isSuikoden2World, SUIKODEN2_CALLS_SET, SUIKODEN2_GAME_ID, SUIKODEN2_JOINED_SET, SUIKODEN2_MARKS_SET, SUIKODEN2_MENUS_ID, SUIKODEN2_MET_SET, SUIKODEN2_TAKEN_SET, SUIKODEN2_TOWNS_SET,
    suikoden2FileOf, suikoden2PlaceOf, suikoden2Room, suikoden2WorldOf,
} from './places.js';
import { readSuikoden2Raw, type Suikoden2Game, type Suikoden2Raw } from './raw.js';
import { everJoined2, hasJoined2, SUIKODEN2_RECRUITS, suikoden2Calls } from './recruits.js';
import { SUIKODEN2_STAR_PEOPLE } from './stars.js';

type Tracked = ReadonlySet<Suikoden2EvidenceGroup>;

export const SUIKODEN2_SLOTS = 6;
export const SUIKODEN2_PERSON_KEYS = ['who', 'level', 'hp', 'maxHp', 'weapon'] as const;
/** One of the six places in the party, and what is told of who stands there. */
export const suikoden2SlotCounter = (slot: number, key: (typeof SUIKODEN2_PERSON_KEYS)[number]): string => `member${slot + 1}_${key}`;

/** Where the party is, or null for a place that isn't known. */
function whereIs({ zone, area, screen }: Suikoden2Game): { locationId: string; room: number } | null {
    if (isSuikoden2World(zone)) {
        const part = suikoden2WorldOf(zone, area);
        return part ? { locationId: part.id, room: 0 } : null;
    }
    const file = suikoden2FileOf(zone, area);
    const place = file === null ? undefined : suikoden2PlaceOf(file);
    return file !== null && place ? { locationId: place.id, room: suikoden2Room(file, screen) } : null;
}

const ASKED: ReadonlySet<number> = new Set(SUIKODEN2_RECRUITS.map(r => r.who));
/** Whom the player has met as one of theirs, or whose name somebody who can be asked has told. */
const metOf = (raw: Suikoden2Game): number[] => SUIKODEN2_PEOPLE.map((_, who) => {
    const isWithUs = raw.behind.includes(who) || raw.party.some(m => m?.who === who);
    const hasSaid = ASKED.has(who) && ((raw.joined[who] ?? 0) & SUIKODEN2_JOINED.named) !== 0;
    return who > 0 && (everJoined2(raw, who) || isWithUs || hasSaid) ? 1 : 0;
});

const partyCounters = ({ party }: Suikoden2Game): Record<string, number> =>
    Object.fromEntries(party.flatMap((member, slot) => (member === null ? [] : SUIKODEN2_PERSON_KEYS.map(key => [suikoden2SlotCounter(slot, key), member[key]]))));

/** What must be known before it can be said who can join. */
const CALLS_NEED: readonly Suikoden2EvidenceGroup[] = ['marks', 'towns', 'joined', 'castle', 'party'];
/** The game without what no run has shown: whoever waits for that is told to wait, never that they can join. */
const withoutUnproved = (raw: Suikoden2Game, tracked: Tracked): Suikoden2Game => ({
    ...raw, bag: tracked.has('bag') ? raw.bag : [], ...(tracked.has('asked') ? {} : { liking: [], escapes: 0, kinds: [] }),
});

/** The state, or null when what is running isn't known, or isn't proven yet. */
export function suikoden2State(raw: Suikoden2Raw, asOf: number, tracked: Tracked = SUIKODEN2_TRACKED): GameState | null {
    if (!tracked.has('place')) return null;
    const provenance = { source: 'ram', asOf } as const;
    if (raw === 'title') return { phase: 'title', provenance, locationId: SUIKODEN2_MENUS_ID, position: null, objectives: {}, flags: {}, counters: {} };
    const where = whereIs(raw);
    if (where === null) return null;
    const stars = SUIKODEN2_STAR_PEOPLE.filter(who => hasJoined2(raw, who)).length;
    const isPlaced = raw.hero !== null && tracked.has(isSuikoden2World(raw.zone) ? 'worldMap' : 'position');
    const isAskable = CALLS_NEED.every(group => tracked.has(group));
    return {
        phase: 'in_stage', provenance, locationId: where.locationId,
        position: isPlaced && raw.hero ? { x: raw.hero.x, y: 0, z: raw.hero.y, headingDeg: raw.hero.facingDeg, roomId: where.room } : null,
        objectives: {},
        flags: { inBattle: raw.isFighting },
        flagSets: {
            ...(tracked.has('marks') ? { [SUIKODEN2_MARKS_SET]: [...raw.marks] } : {}),
            ...(tracked.has('taken') ? { [SUIKODEN2_TAKEN_SET]: [...raw.taken] } : {}),
            ...(tracked.has('towns') ? { [SUIKODEN2_TOWNS_SET]: [...raw.towns] } : {}),
            ...(tracked.has('joined') && tracked.has('party') ? { [SUIKODEN2_JOINED_SET]: [...raw.joined], [SUIKODEN2_MET_SET]: metOf(raw) } : {}),
            ...(isAskable ? { [SUIKODEN2_CALLS_SET]: suikoden2Calls(withoutUnproved(raw, tracked), stars) } : {}),
        },
        counters: {
            ...(tracked.has('potch') ? { potch: raw.potch } : {}),
            ...(tracked.has('playtime') ? { playtimeMs: raw.seconds * 1000 } : {}),
            ...(tracked.has('joined') ? { stars } : {}),
            ...(tracked.has('castle') ? { castle: raw.castle } : {}),
            ...(tracked.has('party') && (tracked.has('fight') || !raw.isFighting) ? partyCounters(raw) : {}),
        },
    };
}

export const suikoden2SourceFor = (tracked: Tracked = SUIKODEN2_TRACKED): GamePlugin => ({
    gameId: SUIKODEN2_GAME_ID,
    stateSchemaVersion: 2,
    capabilities: ['location', 'map_2d', 'stats', 'objectives', 'chat_chips'],
    supportedBuildIds: new Map([[SUIKODEN2_BUILD, { region: 'Suikoden II (US)' }]]),
    executableHints: [],
    createSession: memory => ({
        poll: () => {
            const raw = readSuikoden2Raw(memory);
            return raw ? suikoden2State(raw, Date.now(), tracked) : null;
        },
        close: () => undefined,
    }),
});
export const suikoden2Source: GamePlugin = suikoden2SourceFor();
