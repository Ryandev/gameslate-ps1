import type { GameState } from '@mabelguide/sdk';
import type { GamePlugin } from '@mabelguide/sdk/plugin';
import { re3Packed } from '../resident-evil-3/flag-sets.js';
import { re3AreaFlag, re3BeenFlag, re3HaveFlag, re3HereFlag, re3RoomNumber, re3ShownFlag } from '../resident-evil-3/places.js';
import { re3HeadingOf } from '../resident-evil-3/source.js';
import { RE1_BEEN, RE1_BUILD, RE1_GAME_ID, RE1_ILL, RE1_PUT_DOWN, RE1_SAVED, RE1_STATUS, RE1_SYSTEM, RE1_WHO } from './addresses.js';
import { RE1_TRACKED, type Re1EvidenceGroup } from './evidence.js';
import { RE1_FLAG_SETS } from './flag-sets.js';
import { RE1_ITEMS } from './items.js';
import { readRe1Raw, type Re1Raw, type Re1Slot } from './raw.js';
import { re1AreaOf, RE1_AREAS, re1FloorOf, re1SheetOf, RE1_STAGES } from './rooms-named.js';
import { re1InDots } from './rooms-on-map.js';
import { RE1_STORIES } from './stories.js';
import { re1IsSingle } from './things.js';

type Tracked = ReadonlySet<Re1EvidenceGroup>;
type Phase = GameState['phase'];

export const RE1_MENUS_ID = 'menus';
/** A thing in the item box is counted by its name with this before it. */
export const RE1_BOX = 'box-';

const has = (word: number, bits: number): boolean => (word & bits) !== 0;
const isDead = ({ system, life }: Pick<Re1Raw, 'system' | 'life'>): boolean => life < 0 || has(system, RE1_SYSTEM.ended);

export function re1Phase(raw: Pick<Re1Raw, 'system' | 'status' | 'isTitle' | 'isInUse' | 'life' | 'most'>): Phase {
    const { system, status, isTitle, isInUse, most } = raw;
    if (isTitle || !isInUse || most === 0 || has(status, RE1_STATUS.demo)) return 'title';
    if (has(system, RE1_SYSTEM.door)) return 'loading';
    if (isDead(raw)) return 'cutscene';
    if (has(system, RE1_SYSTEM.screen) || has(status, RE1_STATUS.saving)) return 'paused';
    return has(system, RE1_SYSTEM.dark) ? 'loading' : 'in_stage';
}

/**
 * The word for the condition, by the program's own steps: a quarter of the most there is to each, less one. The upper two both read Fine
 * on the game's screen, the second in yellow.
 */
export function re1Condition({ life, most, condition }: Pick<Re1Raw, 'life' | 'most' | 'condition'>): 'fine' | 'caution' | 'danger' | 'poison' {
    if (has(condition, RE1_ILL)) return 'poison';
    const quarter = most >> 2;
    const step = life <= 0 || quarter === 0 ? 0 : Math.floor((life - 1) / quarter);
    if (step >= 2) return 'fine';
    return step === 0 ? 'danger' : 'caution';
}

const idsIn = (slots: readonly Re1Slot[]): string[] => [...new Set(slots.flatMap(({ id }) => RE1_ITEMS.get(id) ?? []))];

/** How many of each thing, by `<prefix><thing>`; the same thing in two slots is added up. The game shows no number for a key, and keeps 0 for some. */
function countsIn(slots: readonly Re1Slot[], prefix: string): Record<string, number> {
    const counts = new Map<string, number>();
    for (const { id, count } of slots) {
        const item = RE1_ITEMS.get(id);
        if (item !== undefined) counts.set(prefix + item, (counts.get(prefix + item) ?? 0) + (re1IsSingle(id) ? 1 : count));
    }
    return Object.fromEntries(counts);
}

/** Each room the save has a mark for, with the number of that mark. */
export const RE1_EVERY_PLACE = RE1_BEEN.counts.flatMap((count, sheet) =>
    Array.from({ length: count }, (_, place) => {
        const floor = re1FloorOf(sheet, place);
        return { sheet, place, floor, area: re1AreaOf(sheet, floor), mark: (RE1_BEEN.rooms[sheet] ?? 0) + place };
    }));

/** The floors each map the game has shows, in the order of their marks: the others have none, and come up as they are walked. */
const MAP_SHOWS: readonly (readonly (readonly [sheet: number, floor: number])[])[] = [[[0, 0]], [[1, 0]], [[2, 0]], [[2, 1]], [[3, 0], [3, 1]], [[4, 1], [4, 2]]];

interface Here {
    readonly sheet: number;
    readonly place: number;
}
function mapFlags(been: readonly number[], isMapTold: boolean, here: Here): Record<string, boolean> {
    const mapped = new Set(MAP_SHOWS.flatMap((floors, i) => (isMapTold && been.includes(RE1_BEEN.maps + i) ? floors.map(([sheet, floor]) => `${sheet} ${floor}`) : [])));
    const rooms = RE1_EVERY_PLACE.map(({ sheet, place, floor, area, mark }) => {
        const isHere = sheet === here.sheet && place === here.place;
        const isBeen = isHere || been.includes(mark);
        return { sheet, place, area, isHere, isBeen, isShown: isBeen || mapped.has(`${sheet} ${floor}`) };
    });
    const areas = new Set(rooms.flatMap(r => (r.isShown && r.area !== undefined ? [r.area] : [])));
    return Object.fromEntries([
        ...rooms.flatMap(({ sheet, place, isHere, isBeen, isShown }) => [[re3ShownFlag(sheet, place), isShown], [re3BeenFlag(sheet, place), isBeen], [re3HereFlag(sheet, place), isHere]] as const),
        ...RE1_AREAS.map(area => [re3AreaFlag(area), areas.has(area)] as const),
    ]);
}

/** For a short while the story is another's, with a bag of their own that isn't the player's to look into. */
const isBagTheirs = ({ who }: Re1Raw): boolean => (who & RE1_WHO.bits) !== RE1_WHO.rebecca;

function flagsOf(raw: Re1Raw, here: Here, tracked: Tracked): Record<string, boolean> {
    const read = isDead(raw) ? undefined : re1Condition(raw);
    /* a mark nobody has seen the game's word for: no word, rather than the one the health alone would have */
    const condition = read === 'poison' && !tracked.has('ill') ? undefined : read;
    const isBagRead = tracked.has('bag') && isBagTheirs(raw);
    const had = new Set([...idsIn(raw.bag), ...idsIn(raw.box)]);
    return {
        bagRead: isBagRead,
        ...(isBagRead && tracked.has('box') ? Object.fromEntries([...new Set(RE1_ITEMS.values())].map(id => [re3HaveFlag(id), had.has(id)])) : {}),
        ...(tracked.has('condition') ? { fine: condition === 'fine', caution: condition === 'caution', danger: condition === 'danger' } : {}),
        ...(tracked.has('condition') && tracked.has('ill') ? { poisoned: condition === 'poison' } : {}),
        ...(tracked.has('gameOver') ? { gameOver: isDead(raw) } : {}),
        ...(tracked.has('explored') ? mapFlags(raw.been, tracked.has('maps'), here) : {}),
    };
}

/** The game marks what is still there; the Map asks what has been taken. */
const takenOf = (left: readonly number[]): number[] =>
    Array.from({ length: RE1_SAVED.marks.left.bits }, (_, mark) => mark).filter(mark => !left.includes(mark) && !RE1_PUT_DOWN.includes(mark));

/** The state, or null when what is running isn't known. The position is within the room, in dots of the page, as in Resident Evil 3. */
export function re1State(raw: Re1Raw, asOf: number, tracked: Tracked = RE1_TRACKED): GameState | null {
    if (!tracked.has('place')) return null;
    const phase = re1Phase(raw);
    const provenance = { source: 'ram', asOf } as const;
    if (phase === 'title') return { phase, provenance, locationId: RE1_MENUS_ID, position: null, objectives: {}, flags: { bagRead: false }, counters: {} };
    if (raw.stage >= RE1_STAGES.inOneGame) return null;
    const here = { sheet: re1SheetOf(raw.stage), place: raw.room };
    const isKnown = here.place < (RE1_BEEN.counts[here.sheet] ?? 0);
    const locationId = re1AreaOf(here.sheet, re1FloorOf(here.sheet, here.place));
    if (!isKnown || locationId === undefined) return null;
    const isJill = (raw.who & RE1_WHO.bits) === RE1_WHO.jill;
    const story = RE1_STORIES.find(s => s.who === Number(isJill) && s.isArranged === has(raw.status, RE1_STATUS.arrange));
    const [across, down] = re1InDots(raw.x, raw.z);
    const isBag = tracked.has('bag') && isBagTheirs(raw);
    return {
        phase,
        provenance,
        locationId,
        ...(story ? { variant: story.id } : {}),
        /* behind a door the room may be the next one already while the player still stands where the last one had them */
        position: tracked.has('position') && phase !== 'loading' ? { x: across, y: 0, z: down, headingDeg: re3HeadingOf(raw.facing), roomId: re3RoomNumber(here.sheet, here.place) } : null,
        ...(isBag ? { inventory: idsIn(raw.bag) } : {}),
        objectives: {},
        flags: flagsOf(raw, here, tracked),
        flagSets: {
            ...(tracked.has('doors') ? { [RE1_FLAG_SETS.doors]: re3Packed(raw.locks) } : {}),
            ...(tracked.has('pickups') ? { [RE1_FLAG_SETS.pickups]: re3Packed(takenOf(raw.left)) } : {}),
            ...(tracked.has('story') ? { [RE1_FLAG_SETS.story]: re3Packed(raw.story) } : {}),
        },
        counters: { ...(isBag ? countsIn(raw.bag, '') : {}), ...(tracked.has('box') ? countsIn(raw.box, RE1_BOX) : {}) },
    };
}

export const re1Source: GamePlugin = {
    gameId: RE1_GAME_ID,
    stateSchemaVersion: 2,
    capabilities: ['location', 'map_2d', 'inventory', 'stats', 'objectives', 'chat_chips'],
    supportedBuildIds: new Map([[RE1_BUILD, { region: 'Resident Evil: Director’s Cut, Dual Shock Ver. (US)' }]]),
    executableHints: [],
    createSession: memory => ({
        poll: () => {
            const raw = readRe1Raw(memory);
            return raw ? re1State(raw, Date.now()) : null;
        },
        close: () => undefined,
    }),
};
