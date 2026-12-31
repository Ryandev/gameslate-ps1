import type { GameState } from '@mabelguide/sdk';
import type { GamePlugin } from '@mabelguide/sdk/plugin';
import { RE3_BUILD, RE3_CARRIED, RE3_CONDITION, RE3_GAME_ID, RE3_PLAYER_MARKS, RE3_SYSTEM } from './addresses.js';
import { RE3_TRACKED, type Re3EvidenceGroup } from './evidence.js';
import { RE3_FLAG_SETS } from './flag-sets.js';
import { RE3_ITEMS } from './items.js';
import { re3FloorOf } from './pages.js';
import { re3AreaFlag, re3AreaOf, RE3_AREAS, re3BeenFlag, re3HaveFlag, re3HereFlag, re3RoomNumber, re3ShownFlag } from './places.js';
import { re3PlaceOf, re3PlacesReader, RE3_STAGES, type Re3Place, type Re3Places } from './program.js';
import { readRe3Raw, type Re3Raw, type Re3Slot } from './raw.js';
import { re3InDots, RE3_SHEETS } from './sheets.js';

type Tracked = ReadonlySet<Re3EvidenceGroup>;
type Phase = GameState['phase'];

export const RE3_MENUS_ID = 'menus';
/** A thing in the item box is counted by its name with this before it. */
export const RE3_BOX = 'box-';
/** As many places as the game has marks for on a sheet: each has its flags told, on or off, for the Map draws nothing by one that isn't told. */
export const RE3_MOST_PLACES = RE3_CARRIED.wordsASheet * 32;

const has = (word: number, bits: number): boolean => (word & bits) !== 0;

const isDead = ({ system, life, marks }: Pick<Re3Raw, 'system' | 'life' | 'marks'>): boolean =>
    life < 0 || has(marks, RE3_PLAYER_MARKS.dead) || has(system, RE3_SYSTEM.ended);

/** What the player is doing. A scene isn't told from play: no one mark of the program is known to say so. */
export function re3Phase(raw: Pick<Re3Raw, 'system' | 'isDoor' | 'isScreen' | 'life' | 'most' | 'marks'>): Phase {
    const { system, isDoor, isScreen, most } = raw;
    if (!has(system, RE3_SYSTEM.playing) || has(system, RE3_SYSTEM.demo) || most <= 0) return 'title';
    if (isDoor || has(system, RE3_SYSTEM.reading)) return 'loading';
    if (isDead(raw)) return 'cutscene';
    return isScreen || has(system, RE3_SYSTEM.saving) ? 'paused' : 'in_stage';
}

/** The word for Condition, by the program's own steps. It has two shades of caution, and two words for being ill; each pair is one here. */
export function re3Condition({ life, marks }: Pick<Re3Raw, 'life' | 'marks'>): 'fine' | 'caution' | 'danger' | 'poison' {
    if (has(marks, RE3_PLAYER_MARKS.ill)) return 'poison';
    if (life > RE3_CONDITION.caution) return 'fine';
    return life > RE3_CONDITION.danger ? 'caution' : 'danger';
}

/** 0 looks along x and a quarter turn from there is down the page, as in Resident Evil 2. */
const TURN = 4096;
const headingOf = (facing: number): number => ((((facing * 360) / TURN + 90) % 360) + 360) % 360;

const idsIn = (slots: readonly Re3Slot[]): string[] => [...new Set(slots.flatMap(({ id }) => RE3_ITEMS.get(id) ?? []))];

/** How many of each thing, by `<prefix><thing>`; the same thing in two slots is added up. */
function countsIn(slots: readonly Re3Slot[], prefix: string): Record<string, number> {
    const counts = new Map<string, number>();
    for (const { id, count } of slots) {
        const item = RE3_ITEMS.get(id);
        if (item !== undefined) counts.set(prefix + item, (counts.get(prefix + item) ?? 0) + count);
    }
    return Object.fromEntries(counts);
}

const EVERY_PLACE = Array.from({ length: RE3_SHEETS * RE3_MOST_PLACES }, (_, i) => {
    const [sheet, place] = [Math.floor(i / RE3_MOST_PLACES), i % RE3_MOST_PLACES];
    return { sheet, place, area: re3AreaOf(sheet, re3FloorOf(sheet, place)) };
});

function mapFlags({ roomsBeen, mapsHeld }: Pick<Re3Raw, 'roomsBeen' | 'mapsHeld'>, here: Re3Place): Record<string, boolean> {
    const rooms = EVERY_PLACE.map(({ sheet, place, area }) => {
        const isHere = sheet === here.sheet && place === here.place;
        const isBeen = isHere || (roomsBeen[sheet]?.includes(place) ?? false);
        return { sheet, place, area, isHere, isBeen, isShown: isBeen || mapsHeld.includes(sheet) };
    });
    const areas = new Set(rooms.flatMap(r => (r.isShown && r.area !== undefined ? [r.area] : [])));
    return Object.fromEntries([
        ...rooms.flatMap(({ sheet, place, isHere, isBeen, isShown }) => [[re3ShownFlag(sheet, place), isShown], [re3BeenFlag(sheet, place), isBeen], [re3HereFlag(sheet, place), isHere]] as const),
        ...RE3_AREAS.map(area => [re3AreaFlag(area), areas.has(area)] as const),
    ]);
}

/** Told of every thing there is: one that is in no slot is not had, which is not the same as not being read. */
function haveFlags({ bag, box }: NonNullable<Re3Raw['things']>): Record<string, boolean> {
    const had = new Set([...idsIn(bag), ...idsIn(box)]);
    return Object.fromEntries([...new Set(RE3_ITEMS.values())].map(id => [re3HaveFlag(id), had.has(id)]));
}

function flagsOf(raw: Re3Raw, here: Re3Place, tracked: Tracked): Record<string, boolean> {
    const read = isDead(raw) ? undefined : re3Condition(raw);
    /* a mark nobody has seen the game's word for: no word, rather than the one the health alone would have */
    const condition = read === 'poison' && !tracked.has('ill') ? undefined : read;
    return {
        bagRead: tracked.has('bag'),
        ...(raw.things && tracked.has('bag') && tracked.has('box') ? haveFlags(raw.things) : {}),
        ...(tracked.has('condition') ? { fine: condition === 'fine', caution: condition === 'caution', danger: condition === 'danger' } : {}),
        ...(tracked.has('condition') && tracked.has('ill') ? { poisoned: condition === 'poison' } : {}),
        ...(tracked.has('gameOver') ? { gameOver: isDead(raw) } : {}),
        ...(tracked.has('explored') ? mapFlags({ roomsBeen: raw.roomsBeen, mapsHeld: tracked.has('maps') ? raw.mapsHeld : [] }, here) : {}),
    };
}

/** Mark n at bit n % 8 of byte n / 8. */
const MARK_BYTES = 32;
function packed(marks: readonly number[]): number[] {
    const bytes = Array.from({ length: MARK_BYTES }, () => 0);
    for (const mark of marks) bytes[mark >> 3] = (bytes[mark >> 3] ?? 0) | (1 << (mark & 7));
    return bytes;
}
const flagSetsOf = (raw: Re3Raw, tracked: Tracked): Record<string, number[]> => ({
    ...(tracked.has('doors') ? { [RE3_FLAG_SETS.doors]: packed(raw.doorsUnlocked) } : {}),
    ...(tracked.has('pickups') ? { [RE3_FLAG_SETS.pickups]: packed(raw.pickups) } : {}),
    ...(tracked.has('latePickups') ? { [RE3_FLAG_SETS.latePickups]: packed(raw.latePickups) } : {}),
    ...(tracked.has('story') ? { [RE3_FLAG_SETS.story]: packed(raw.story) } : {}),
});

/**
 * The state, or null when what is running isn't known. The position is within the room, in dots of the page: where on it the room lies is in
 * the file of the game's map, which the game reads only while its map is open. `readPlaces` is asked only in a room; null from it is a failed read.
 */
export function re3State(raw: Re3Raw, asOf: number, readPlaces: () => Re3Places | null, tracked: Tracked = RE3_TRACKED): GameState | null {
    if (!tracked.has('place')) return null;
    const phase = re3Phase(raw);
    const provenance = { source: 'ram', asOf } as const;
    if (phase === 'title') {
        return { phase, provenance, locationId: RE3_MENUS_ID, position: null, objectives: {}, flags: { bagRead: false }, counters: {} };
    }
    const { system, stage, room, x, z, things } = raw;
    /* the game beside the main one has rules and rooms of its own */
    if (has(system, RE3_SYSTEM.otherGame) || stage < 0 || stage >= RE3_STAGES || room < 0 || things === null) return null;
    const places = readPlaces();
    if (places === null) return null;
    const here = re3PlaceOf(places, { stage, room }, x);
    const locationId = re3AreaOf(here.sheet, re3FloorOf(here.sheet, here.place));
    if (locationId === undefined) return null;
    /* behind a door the room may be the next one already while the player still stands where the last one had them */
    const isPlaced = tracked.has('position') && phase !== 'loading';
    const [across, down] = re3InDots(here, x, z);
    return {
        phase,
        provenance,
        locationId,
        position: isPlaced ? { x: across, y: 0, z: down, headingDeg: headingOf(raw.facing), roomId: re3RoomNumber(here.sheet, here.place) } : null,
        ...(tracked.has('bag') ? { inventory: idsIn(things.bag) } : {}),
        objectives: {},
        flags: flagsOf(raw, here, tracked),
        flagSets: flagSetsOf(raw, tracked),
        counters: { ...(tracked.has('bag') ? countsIn(things.bag, '') : {}), ...(tracked.has('box') ? countsIn(things.box, RE3_BOX) : {}) },
    };
}

export const re3Source: GamePlugin = {
    gameId: RE3_GAME_ID,
    stateSchemaVersion: 2,
    capabilities: ['location', 'map_2d', 'inventory', 'stats', 'objectives', 'chat_chips'],
    supportedBuildIds: new Map([[RE3_BUILD, { region: 'Resident Evil 3: Nemesis (US)' }]]),
    executableHints: [],
    createSession: memory => {
        const readPlaces = re3PlacesReader(memory);
        return {
            poll: () => {
                const raw = readRe3Raw(memory);
                return raw ? re3State(raw, Date.now(), readPlaces) : null;
            },
            close: () => undefined,
        };
    },
};
