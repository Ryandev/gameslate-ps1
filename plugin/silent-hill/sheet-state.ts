import { guardNotNull, type GameState } from '@gameslate/sdk';
import type { GameMemory } from '@gameslate/sdk/plugin';
import { SH_MAP_FILE_BASE, readShMapEvents } from './map-tables.js';
import { SH_MENUS_ID, type ShPlace } from './places.js';
import type { ShRaw } from './raw.js';
import { SH_ON, shFloorFlag, shMarkFlag, shOwnSheet, shSheetFlag } from './sheet-maps.js';
import { shSheetsOf } from './sheet-numbers.js';
import { shArrow } from './sheets/arrow.js';
import { readShSheets, SH_SHEET_NUMBERS, shMarksDrawn, type ShSheet } from './sheets/marks.js';
import { SH_SHEET_PARTS, shProgram, type ShProgram } from './sheets/program.js';
import { shHeadingOffset, shOffSheet, shPlaced, shPlacer, shSheetAffine, shSquareOf, type ShAffine, type ShPlacer } from './world/placing.js';
import { SH_IN, shInFlag } from './world/world-map.js';
import { shTogether, shWorldOf } from './world/worlds.js';

/** What the running game's own program says of its paper maps, and of where the squares of its world lie. */
export interface ShSheets {
    readonly program: ShProgram;
    readonly sheets: readonly ShSheet[];
    readonly affineOf: (sheet: number) => ShAffine;
    /** Where the squares of the map he is in belong; null for a map that isn't drawn from the world, or while one loads. */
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
        if (map === null || shTogether(map).length === 0) return { ...kept, placer: null };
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
function inWorld({ player }: ShRaw, sheet: number, placer: ShPlacer): GameState['position'] {
    const placing = placer(shSquareOf(player));
    return placing && { ...shPlaced(placing, player), y: player.height, headingDeg: turnedBy(player.facingDeg + placing.quarters * QUARTER_DEG), roomId: sheet };
}

/** Where there is only the paper he is where the game's own arrow is; nowhere without the sheet, or where the game has no arrow. */
function onPaper({ sheet, map, player, sheets }: ShRaw, own: number, { program, affineOf }: ShSheets): GameState['position'] {
    /* the game shows no sheet he hasn't got, and the Map no floor without its own */
    if (!holds({ sheets }, sheet) || !holds({ sheets }, own)) return null;
    const arrow = shArrow(program, { sheet, map, x: player.x, z: player.z, headingDeg: player.facingDeg });
    const affine = affineOf(own);
    return arrow && { ...shOffSheet(affine, arrow.x, arrow.y), y: 0, headingDeg: turnedBy(arrow.headingDeg - shHeadingOffset(affine)), roomId: own };
}

/** Where he is on the Map, in metres, on the floor of the sheet the game has up. */
export function shPosition(raw: ShRaw, place: ShPlace, read: ShSheets): GameState['position'] {
    const [only, ...others] = shSheetsOf(place);
    /* before the first door the game has no sheet up at all, but a place with one floor needs none */
    const own = shOwnSheet(place, raw.sheet) ?? (read.placer && others.length === 0 ? only : undefined);
    if (own === undefined) return null;
    return read.placer ? inWorld(raw, own, read.placer) : onPaper(raw, own, read);
}

/** Which square of the world and which floor he is in, for a place that is drawn from it. */
export function shInFlags({ player }: Pick<ShRaw, 'player'>, place: ShPlace, { roomId: sheet }: NonNullable<GameState['position']>): Record<string, boolean> {
    const world = shWorldOf(place);
    guardNotNull(world, () => `${place} isn't drawn from the world`);
    guardNotNull(sheet, 'his place on the Map is on a sheet');
    return { [shInFlag(world, shSquareOf(player))]: true, [shFloorFlag(sheet)]: true };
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
