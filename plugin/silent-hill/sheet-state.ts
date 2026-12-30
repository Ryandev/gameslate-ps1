import { guardNotNull, type GameState } from '@mabelguide/sdk';
import type { GameMemory } from '@mabelguide/sdk/plugin';
import { SH_MAP_FILE_BASE, readShMapEvents } from './map-tables.js';
import { SH_MENUS_ID, shPlaceOf, type ShPlace } from './places.js';
import type { ShRaw } from './raw.js';
import { SH_ON, shFloorFlag, shMarkFlag, shOwnSheet, shSheetFlag } from './sheet-maps.js';
import { shSheetsOf } from './sheet-numbers.js';
import { readShSheets, SH_SHEET_NUMBERS, shMarksDrawn, type ShSheet } from './sheets/marks.js';
import { SH_SHEET_PARTS, shProgram, type ShProgram } from './sheets/program.js';
import { shAsOnDisc, shPlaced, shPlacer, shRoomPlacer, shSheetAffine, shSquareOf, type ShAffine, type ShPlacer } from './world/placing.js';
import { SH_IN, shInFlag, shRoomId } from './world/world-map.js';
import { hasShPaper, shTogether, shWorldOf, type ShSharedWorld } from './world/worlds.js';

/** What the running game's own program says of its paper maps, and of where the squares of its world lie. */
export interface ShSheets {
    readonly program: ShProgram;
    readonly sheets: readonly ShSheet[];
    readonly affineOf: (sheet: number) => ShAffine;
    /** Where the squares of the map he is in belong; null while one loads, and for the maps no door leads to. */
    readonly placer: ShPlacer | null;
}
/** `map` is the one he is in, null while another loads: its lists aren't whole then. Null when a read failed. */
export type ShSheetReader = (map: number | null) => ShSheets | null;

/** The longest of the game's map files, with room. Past the end of a shorter one is only what was there before. */
const MAP_FILE_BYTES = 0x2d000;

function readProgram(memory: GameMemory): Omit<ShSheets, 'placer'> | null {
    const parts = SH_SHEET_PARTS.flatMap(({ address, length }) => {
        const bytes = memory.read(BigInt(address), length);
        return bytes ? [{ address, bytes: bytes.data }] : [];
    });
    if (parts.length < SH_SHEET_PARTS.length) return null;
    const program = shProgram(parts);
    const affines = new Map<number, ShAffine>();
    return {
        program,
        sheets: readShSheets(program),
        affineOf: sheet => {
            const affine = affines.get(sheet) ?? shSheetAffine(program, sheet);
            affines.set(sheet, affine);
            return affine;
        },
    };
}

/** What tells one map's file from another: where its own lists are. */
const MAP_HEAD_BYTES = 0x40;

/** What the lists of the map he is in say, kept until another file is loaded over it. Null when a read failed. */
function placerReader(memory: GameMemory): (program: ShProgram, map: number) => ShPlacer | null {
    let last: { readonly head: string; readonly placer: ShPlacer } | null = null;
    return (program, map) => {
        const read = memory.read(BigInt(SH_MAP_FILE_BASE), MAP_HEAD_BYTES);
        if (!read) return null;
        const head = [map, ...read.data].join();
        if (last?.head === head) return last.placer;
        const file = memory.read(BigInt(SH_MAP_FILE_BASE), MAP_FILE_BYTES);
        if (!file) return null;
        const placer = shPlacer(program, { map, together: shTogether(map).map(m => m.map), events: readShMapEvents(file.data) });
        last = { head, placer };
        return placer;
    };
}

/** The program never changes while a game is played, so one good read of it is kept. */
export function shSheetReader(memory: GameMemory): ShSheetReader {
    let kept: Omit<ShSheets, 'placer'> | null = null;
    const placerOf = placerReader(memory);
    return map => {
        kept ??= readProgram(memory);
        if (!kept) return null;
        const place = map === null ? undefined : shPlaceOf(map);
        const world = place === undefined ? undefined : shWorldOf(place);
        if (map === null || !world) return { ...kept, placer: null };
        if (!hasShPaper(world)) return { ...kept, placer: world.kind === 'nowhere' ? shRoomPlacer : shAsOnDisc };
        const placer = placerOf(kept.program, map);
        return placer && { ...kept, placer };
    };
}

const holds = (raw: Pick<ShRaw, 'sheets'>, sheet: number): boolean => (raw.sheets & (1 << sheet)) !== 0;

/** The sheets he has, and each mark drawn on them. One not drawn is left out: the Map draws only what is told. */
export function shSheetFlags(raw: Pick<ShRaw, 'sheets' | 'eventFlags'>, read: Pick<ShSheets, 'sheets'>): Record<string, boolean> {
    const isOn = (flag: number): boolean => ((raw.eventFlags[flag >> 5] ?? 0) & (1 << (flag & 31))) !== 0;
    const held = read.sheets.filter(({ number }) => holds(raw, number));
    return Object.fromEntries([
        ...SH_SHEET_NUMBERS.map(n => [shSheetFlag(n), holds(raw, n)] as const),
        ...held.flatMap(sheet => shMarksDrawn(sheet, isOn)).map(({ flag }) => [shMarkFlag(flag), true] as const),
    ]);
}

const FULL_CIRCLE_DEG = 360;
const QUARTER_DEG = 90;
const turnedBy = (deg: number): number => ((deg % FULL_CIRCLE_DEG) + FULL_CIRCLE_DEG) % FULL_CIRCLE_DEG;

/** In a world he is where he stands, whatever he has picked up. A square nothing leads to has no place on the Map. */
function inWorld({ player }: ShRaw, { sheet, world }: { sheet: number; world: ShSharedWorld }, placer: ShPlacer): GameState['position'] {
    const placing = placer(shSquareOf(player));
    return placing && { ...shPlaced(placing, player), y: player.height, headingDeg: turnedBy(player.facingDeg + placing.quarters * QUARTER_DEG), roomId: shRoomId(world, sheet, shSquareOf(player)) };
}

/** The sheet of the floor he is on. Before the first door the game has none up at all, but a place with one floor needs none; 0 where there is no paper. */
export function shFloorSheet(raw: Pick<ShRaw, 'sheet'>, place: ShPlace): number | undefined {
    const [only = 0, ...others] = shSheetsOf(place);
    return shOwnSheet(place, raw.sheet) ?? (shWorldOf(place) && others.length === 0 ? only : undefined);
}

/** Where he is on the Map, in metres. */
export function shPosition(raw: ShRaw, place: ShPlace, read: Pick<ShSheets, 'placer'>): GameState['position'] {
    const [sheet, world] = [shFloorSheet(raw, place), shWorldOf(place)];
    if (sheet === undefined || !world || !read.placer) return null;
    return inWorld(raw, { sheet, world }, read.placer);
}

/** Which square of the world and which floor he is in. */
export function shInFlags(raw: Pick<ShRaw, 'player' | 'sheet'>, place: ShPlace): Record<string, boolean> {
    const [world, sheet] = [shWorldOf(place), shFloorSheet(raw, place)];
    guardNotNull(world, () => `${place} isn't drawn from the world`);
    return { [shInFlag(world, shSquareOf(raw.player))]: true, ...(sheet ? { [shFloorFlag(sheet)]: true } : {}) };
}

const isInFlag = (flag: string): boolean => flag.startsWith(SH_IN) || flag.startsWith(SH_ON);

/** While a door loads, or a scene has him nowhere, the square he was in last is still the one the Map shows. */
export function shSquareKeeper(): (state: GameState) => GameState {
    let last: Record<string, boolean> = {};
    return state => {
        if (state.position) last = Object.fromEntries(Object.entries(state.flags).filter(([flag]) => isInFlag(flag)));
        return state.position || state.locationId === SH_MENUS_ID ? state : { ...state, flags: { ...state.flags, ...last } };
    };
}
