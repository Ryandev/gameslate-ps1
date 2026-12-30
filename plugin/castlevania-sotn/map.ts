import {
    append,
    extent,
    type Condition,
    type FloorplanDrawingOutput,
    type FloorplanLayer,
    type LocalManifest,
    type MapLandmark,
    type PlaceName,
} from '@mabelguide/sdk';
import { PADDING, VIEW_WIDTH, type Vec3 } from '../topdown.js';
import { SOTN_LAST_ARENA } from './addresses.js';
import {
    castleCellId,
    cellEntered,
    cellOnGameMap,
    roomCells,
    type SotnCell,
} from './castle-map.js';

export { castleCellId } from './castle-map.js';
import { inSecondCastle, SOTN_RELICS } from './items.js';
import { sotnDoorPins } from './door-pins.js';
import { sotnBossPins, type SotnBossPlacement } from './bosses.js';
import { insideRoom, sotnNpcPins, type SotnNpcPlacement } from './npcs.js';
import { sotnPickupPins, type SotnPickup } from './pickups.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { sotnSwitchPins, type SotnSwitchPlacement } from './switches.js';
import {
    roomTag,
    SOTN_CELL_PX,
    type SotnCastleBlueprintCell,
    type SotnMergedSpan,
    type SotnParsedRoom,
    type SotnParsedZone,
    type SotnRelicPlacement,
} from './stage.js';
import { isZoneOnCastleMap } from './places.js';

/*
 * 2D side-view Metroidvania floorplans for Castlevania: Symphony of the Night (`SLUS-00067`):
 * - Continuous Castle world coordinates: `x = castlePxX` (`+X` = East / Right) and `z = -castlePxY`
 *   (`+Z` = Up / Top of Castle), so `affine = [+scale, 0, dx, 0, -scale, dz]` maps `+castlePxY`
 *   downwards on screen just like the in-game Castle Map (`SELECT`).
 * - Player `facingLeft` (`0` = facing Right / 90° CW, `1` = facing Left / 270° CW) uses
 *   `headingDeg = facingLeft ? 270 : 90`, `headingSign = 1`, `headingOffsetDeg = 0`.
 * - Every Castle zone builds two coordinated layers in the exact same coordinate space:
 *   1. `priority: 2` (`rooms: [...all zone room indices]`): the zone's Local map
 *      showing every room's 16x16 solid walls/slopes, one-way platforms, water pools, spikes/mist
 *      grates, Save Rooms, Warp Rooms, inter-zone exits, Boss pins, and Relic pins.
 *   2. `priority: 1` (`rooms: []`): Full `64x64` Normal Castle or Inverted Castle blueprint map
 *      decoded from `F_MAP.BIN`, the Whole map, selectable anytime from the layer switcher.
 */

export const SOTN_HEADING_SIGN: 1 | -1 = 1;
export const SOTN_HEADING_OFFSET_DEG = 0;
export const SOTN_NORMAL_OVERVIEW_ID = 'sotn-normal-castle';
export const SOTN_INVERTED_OVERVIEW_ID = 'sotn-inverted-castle';
const HYSTERESIS_MS = 200;
const MIN_LANDMARKS = 3;

export const SOTN_MAP_COLOURS = {
    roomFill: '#1a2346',
    saveRoomFill: '#6b1d2f',
    warpRoomFill: '#6e4718',
    transitionFill: '#151b33',
    solidFill: '#394878',
    platformFill: '#7a8ec9',
    waterFill: '#1d4d73',
    hazardFill: '#8f3a52',
    roomBorder: '#9cb0f0',
    castleWall: '#dfe6ff',
} as const;

export type SotnLocationMeta = LocalManifest['locations'][string];

export interface SotnFit {
    readonly scale: number;
    readonly dx: number;
    readonly dz: number;
}

const fmt = (n: number): string => (Math.round(n * 10) / 10).toString();

export function sotnCastlePxToWorld(castlePxX: number, castlePxY: number): Vec3 {
    return [castlePxX, 0, -castlePxY];
}

export function sotnCellCenterToWorld(tileX: number, tileY: number): Vec3 {
    return sotnCastlePxToWorld(
        tileX * SOTN_CELL_PX + SOTN_CELL_PX / 2,
        tileY * SOTN_CELL_PX + SOTN_CELL_PX / 2,
    );
}

export const sotnPxAt = (f: SotnFit, [x, , z]: Vec3): [number, number] => [
    x * f.scale + f.dx,
    -z * f.scale + f.dz,
];

const fmtAt = (f: SotnFit, v: Vec3): string => {
    const [u, w] = sotnPxAt(f, v);
    return `${fmt(u)} ${fmt(w)}`;
};

export const sotnAffineOf = (
    f: SotnFit,
): [number, number, number, number, number, number] => [f.scale, 0, f.dx, 0, -f.scale, f.dz];

function fitCastleBounds(minCx: number, maxCx: number, minCy: number, maxCy: number): SotnFit {
    const minX = minCx;
    const maxX = maxCx;
    const minZ = -maxCy;
    const maxZ = -minCy;
    const span = Math.max(SOTN_CELL_PX, maxX - minX, maxZ - minZ);
    const scale = (VIEW_WIDTH - 2 * PADDING) / span;
    return {
        scale,
        dx: VIEW_WIDTH / 2 - scale * ((minX + maxX) / 2),
        dz: VIEW_WIDTH / 2 + scale * ((minZ + maxZ) / 2),
    };
}

function castleRectPath(
    fit: SotnFit,
    cx0: number,
    cy0: number,
    cx1: number,
    cy1: number,
): string {
    const a = sotnCastlePxToWorld(cx0, cy0);
    const b = sotnCastlePxToWorld(cx1, cy0);
    const c = sotnCastlePxToWorld(cx1, cy1);
    const d = sotnCastlePxToWorld(cx0, cy1);
    return `M${fmtAt(fit, a)}L${fmtAt(fit, b)}L${fmtAt(fit, c)}L${fmtAt(fit, d)}Z`;
}

function spansToPaths(fit: SotnFit, spans: readonly SotnMergedSpan[]): string[] {
    return spans.map(s => castleRectPath(fit, s.x0, s.y0, s.x1, s.y1));
}

function padLandmarks(
    fit: SotnFit,
    pins: readonly MapLandmark[],
    prefix: string,
): MapLandmark[] {
    const out: MapLandmark[] = [];
    append(out, pins);
    const missing = Math.max(0, MIN_LANDMARKS - out.length);
    if (missing === 0) return out;
    const toWorld = (u: number, w: number): Vec3 => [
        (u - fit.dx) / fit.scale,
        0,
        (fit.dz - w) / fit.scale,
    ];
    const corners: Vec3[] = [
        toWorld(0, 0),
        toWorld(VIEW_WIDTH, 0),
        toWorld(0, VIEW_WIDTH),
    ];
    for (let i = 0; i < missing; i++) {
        const world = corners[i];
        if (!world) continue;
        out.push({
            id: `cal_${prefix}_${i}`,
            label: 'Map corner',
            world,
            kind: 'calibration',
        });
    }
    return out;
}

export interface SotnCastleOverview {
    /** the asset, the drawing, the picture and every zone's whole-map layer share it */
    readonly id: string;
    readonly name: string;
    readonly fit: SotnFit;
    readonly drawing: FloorplanDrawingOutput;
    readonly landmarks: readonly MapLandmark[];
    /** each zone's name, drawn as text over its rooms (SOTN-20, MAP-31) */
    readonly placeNames: readonly PlaceName[];
    /** each cell's drawing waits for the player to enter it (MAP-19) */
    readonly exploredWhen: Readonly<Record<string, Condition>>;
    /** cells drawn as nothing, not even as unexplored, until the save has been in them (MAP-170, SOTN-91) */
    readonly secretWhen: Readonly<Record<string, Condition>>;
}

/*
 * The whole map's layer name: the first castle's names no other castle (SOTN-02); the second's
 * shows only in its own zones, whose names already say where the player is (SOTN-21).
 */
export const sotnWholeMapName = (inverted: boolean): string =>
    inverted ? 'Whole map (Inverted Castle)' : 'Whole map';

export function buildSotnCastleOverview(
    cells: readonly SotnCastleBlueprintCell[],
    inverted: boolean,
    relicPlacements: readonly SotnRelicPlacement[],
    /* each named over its rooms (SOTN-20) */
    zones: readonly SotnParsedZone[],
): SotnCastleOverview {
    const id = inverted ? SOTN_INVERTED_OVERVIEW_ID : SOTN_NORMAL_OVERVIEW_ID;
    const name = sotnWholeMapName(inverted);
    const xs = extent(
        cells.flatMap(c => [c.tileX * SOTN_CELL_PX, (c.tileX + 1) * SOTN_CELL_PX]),
        `${id} X bounds`,
    );
    const ys = extent(
        cells.flatMap(c => [c.tileY * SOTN_CELL_PX, (c.tileY + 1) * SOTN_CELL_PX]),
        `${id} Y bounds`,
    );
    const fit = fitCastleBounds(xs.min, xs.max, ys.min, ys.max);

    const normalRooms = new CellPaths();
    const saveRooms = new CellPaths();
    const warpRooms = new CellPaths();
    const wallSegments = new CellPaths();
    const landmarks: MapLandmark[] = [];
    const exploredWhen: Record<string, Condition> = {};
    const secretWhen: Record<string, Condition> = {};
    const lastArena = new Set(
        zones
            .filter(z => z.spec.id === SOTN_LAST_ARENA.zoneId)
            .flatMap(z => roomCells(z.rooms.filter(r => r.isSealed && r.isOffMap), z.spec.inverted))
            .map(castleCellId),
    );
    const sealed = new Set(zones.flatMap(z => roomCells(z.rooms.filter(r => r.isSealed), z.spec.inverted)).map(castleCellId));

    for (const cell of cells) {
        const x0 = cell.tileX * SOTN_CELL_PX;
        const y0 = cell.tileY * SOTN_CELL_PX;
        const x1 = x0 + SOTN_CELL_PX;
        const y1 = y0 + SOTN_CELL_PX;
        const rect = castleRectPath(fit, x0, y0, x1, y1);
        const at: SotnCell = { tileX: cell.tileX, tileY: cell.tileY, inverted };
        const cellId = castleCellId(at);
        /* what nobody can enter would stay unexplored for ever (SOTN-77, SOTN-91) */
        const isSecret = cell.isOffMap === true || sealed.has(cellId);
        /* the game never records the last fight's arena, so its fight draws it, as on the Local map */
        (isSecret ? secretWhen : exploredWhen)[cellId] = lastArena.has(cellId)
            ? { any: [cellEntered(at), { flag: SOTN_LAST_ARENA.begunFlag }] }
            : cellEntered(at);
        if (isSecret) {
            normalRooms.add(cellId, rect);
        } else if (cell.kind === 4) {
            saveRooms.add(cellId, rect);
            landmarks.push({
                id: `ov_save_${cell.tileX}_${cell.tileY}`,
                label: 'Save Room',
                world: sotnCellCenterToWorld(cell.tileX, cell.tileY),
                kind: 'poi',
                category: PIN_CATEGORIES.saves,
                ...roomPinReveal(cellId, [at]),
            });
        } else if (cell.kind === 5) {
            warpRooms.add(cellId, rect);
            landmarks.push({
                id: `ov_warp_${cell.tileX}_${cell.tileY}`,
                label: 'Warp Room',
                world: sotnCellCenterToWorld(cell.tileX, cell.tileY),
                kind: 'poi',
                category: PIN_CATEGORIES.warps,
                ...roomPinReveal(cellId, [at]),
            });
        } else {
            normalRooms.add(cellId, rect);
        }

        const seg = (ax: number, ay: number, bx: number, by: number): string =>
            `M${fmtAt(fit, sotnCastlePxToWorld(ax, ay))}L${fmtAt(fit, sotnCastlePxToWorld(bx, by))}`;
        if (!cell.openTop) wallSegments.add(cellId, seg(x0, y0, x1, y0));
        if (!cell.openBottom) wallSegments.add(cellId, seg(x0, y1, x1, y1));
        if (!cell.openLeft) wallSegments.add(cellId, seg(x0, y0, x0, y1));
        if (!cell.openRight) wallSegments.add(cellId, seg(x1, y0, x1, y1));
    }

    const exactByRelic = new Map(relicPlacements.map(r => [r.relicIndex, r]));
    for (const relic of SOTN_RELICS) {
        /* each castle pins its own relics, whatever placements it's handed */
        if (relic.group === 'extra' || inSecondCastle(relic.locationId) !== inverted) continue;
        const exact = exactByRelic.get(relic.relicIndex);
        if (!exact) continue;
        landmarks.push({
            id: `ov_${relic.id}`,
            label: `Relic: ${relic.label}`,
            world: sotnCastlePxToWorld(exact.castleX, exact.castleY),
            kind: 'poi',
            category: PIN_CATEGORIES.relics,
            collectedBy: { has: relic.id },
            context: `${relic.summary} ${relic.where}`,
            ...NOT_IN_RICHTERS_GAME,
            ...relicPinReveal(relic.locationId, exact),
        });
    }

    /*
     * The castle's people stay on their zones' maps: on the whole map, three would stand on a
     * zone's name, and nine like tokens read as nothing at that size (the UI review, 2026-12-17).
     */

    const layers: FloorplanLayer[] = [];
    if (!normalRooms.empty) layers.push({ fill: SOTN_MAP_COLOURS.roomFill, ...normalRooms.layer() });
    if (!saveRooms.empty) layers.push({ fill: SOTN_MAP_COLOURS.saveRoomFill, ...saveRooms.layer() });
    if (!warpRooms.empty) layers.push({ fill: SOTN_MAP_COLOURS.warpRoomFill, ...warpRooms.layer() });
    if (!wallSegments.empty) {
        layers.push({
            stroke: SOTN_MAP_COLOURS.castleWall,
            strokeWidth: 1.5,
            lineCap: 'square',
            ...wallSegments.layer(),
        });
    }

    return {
        id,
        name,
        fit,
        drawing: { width: VIEW_WIDTH, height: VIEW_WIDTH, layers },
        landmarks: padLandmarks(fit, landmarks, id),
        placeNames: zoneNames(sotnCastleZones(zones, inverted), inverted),
        exploredWhen,
        secretWhen,
    };
}

/** The zones a castle's whole map draws: its own, on the game's castle map. */
export const sotnCastleZones = (zones: readonly SotnParsedZone[], inverted: boolean): SotnParsedZone[] =>
    zones.filter(z => z.spec.inverted === inverted && onCastleMap(z));

/* Warp rooms stand apart across the castle: one name at their middle would sit in another zone. */
const WARP_ZONES: ReadonlySet<string> = new Set(['castle-warp', 'reverse-warp']);

/*
 * Each zone's name over its zone on the whole map, at the cell of its rooms nearest their middle
 * (a middle can fall outside an L-shaped zone). A place name, not a pin: the core draws it as text,
 * never grouped into a count at the overview zoom, as the pins it was until 0.4.13 were (MAP-31,
 * the maintainer 2026-12-17: "under the Whole map I didnt see the area names"). It carries the
 * zone as its `area`, so below level 3 it waits for the player to reach the zone (SOTN-20).
 */
function zoneNames(zones: readonly SotnParsedZone[], inverted: boolean): PlaceName[] {
    return zones.flatMap(zone => {
        if (WARP_ZONES.has(zone.spec.id)) return [];
        const cells = roomCells(
            zone.rooms.filter(r => !r.isTransitionRoom && !r.isOffMap),
            inverted,
        );
        if (cells.length === 0) throw new RangeError(`${zone.spec.id} has no rooms to name`);
        const midX = cells.reduce((sum, c) => sum + c.tileX, 0) / cells.length;
        const midY = cells.reduce((sum, c) => sum + c.tileY, 0) / cells.length;
        const nearest = cells.reduce((best, c) =>
            (c.tileX - midX) ** 2 + (c.tileY - midY) ** 2 < (best.tileX - midX) ** 2 + (best.tileY - midY) ** 2
                ? c
                : best,
        );
        return [
            {
                label: zone.spec.name,
                world: sotnCellCenterToWorld(nearest.tileX, nearest.tileY),
                area: zone.spec.id,
            },
        ];
    });
}


/** Whether the zone is drawn on the game's castle map: the prologue and the nightmare aren't. */
export const onCastleMap = (zone: Pick<SotnParsedZone, 'spec'>): boolean =>
    isZoneOnCastleMap(zone.spec.id);

/** A zone room's id in its drawing: the room is drawn once the player has entered any of its cells. */
const roomCellId = (zone: SotnParsedZone, room: SotnParsedRoom): string =>
    `${zone.spec.id}-${roomTag(zone, room)}`;

/** Paths and the cell each draws, kept in step for a floorplan layer's `cells` (MAP-19). */
class CellPaths {
    private readonly paths: string[] = [];
    private readonly cells: string[] = [];

    add(cell: string, path: string): void {
        this.paths.push(path);
        this.cells.push(cell);
    }

    addAll(cell: string, paths: readonly string[]): void {
        for (const path of paths) this.add(cell, path);
    }

    get empty(): boolean {
        return this.paths.length === 0;
    }

    layer(): { paths: string[]; cells: string[] } {
        return { paths: [...this.paths], cells: [...this.cells] };
    }
}

/*
 * Richter's game starts with every relic marked found, and a relic marked found has no orb: he has none to
 * take, so a pin would stand ticked for one he never saw (sotn-decomp `dra/5F60C.c`, `st/e_collect.h`; SOTN-112).
 */
const NOT_IN_RICHTERS_GAME: Pick<MapLandmark, 'hiddenWhen'> = { hiddenWhen: { flag: 'richterGame' } };

/*
 * A relic's pin is named once the game's own map shows its cell (entered, or the bought map), and
 * it sits in its zone, unseen until the player has been there (SOTN-12, SPOILERS-12).
 */
function relicPinReveal(
    locationId: string,
    at: { castleX: number; castleY: number },
): Pick<MapLandmark, 'area' | 'revealWhen'> {
    return {
        area: locationId,
        revealWhen: cellOnGameMap({
            tileX: Math.floor(at.castleX / SOTN_CELL_PX),
            tileY: Math.floor(at.castleY / SOTN_CELL_PX),
            inverted: inSecondCastle(locationId),
        }),
    };
}

/*
 * A save or warp room's pin is named once the game's own map shows the room, as a relic's is, and goes
 * with its room where "Only what I've found" doesn't draw it (SOTN-92, MAP-99).
 */
const roomPinReveal = (cellId: string, cells: readonly SotnCell[]): Pick<MapLandmark, 'cell' | 'revealWhen'> => ({
    cell: cellId,
    revealWhen: { any: cells.map(cellOnGameMap) },
});

/*
 * When a sealed room is drawn at all: once the save has been in it, as only a glitch does; or, for the
 * last fight's own arena, which the game never records (its layout's "hide on the map" bit), once
 * the fight there has begun, after Dracula's talk (SOTN-91).
 */
function sealedRoomShownWhen(zone: SotnParsedZone, room: SotnParsedRoom): Condition {
    const entered = roomCells([room], zone.spec.inverted).map(cellEntered);
    const isLastArena = room.isOffMap && zone.spec.id === SOTN_LAST_ARENA.zoneId;
    return { any: [...entered, ...(isLastArena ? [{ flag: SOTN_LAST_ARENA.begunFlag }] : [])] };
}

/* a room the game's map hasn't marked entered: hidden once every cell of it that map draws is (SOTN-12, SOTN-97) */
function unexploredRoomPin(
    zone: SotnParsedZone,
    room: SotnParsedRoom,
    castleX: number,
    castleY: number,
): MapLandmark {
    const entered = roomCells([room], zone.spec.inverted)
        .filter(c => !room.offMapCells.has(castleCellId(c)))
        .map(cellEntered);
    return {
        id: `unexplored_${zone.spec.id}_${roomTag(zone, room)}`,
        label: 'Room not explored',
        world: sotnCastlePxToWorld(castleX, castleY),
        kind: 'poi',
        category: PIN_CATEGORIES.unexplored,
        area: zone.spec.id,
        /* the Clock Room's floor never opens in Richter's game: it takes both rings worn (`st/no0/clock_room.c`) */
        hiddenWhen: zone.spec.id === 'center-cube' ? { any: [{ all: entered }, { flag: 'richterGame' }] } : { all: entered },
    };
}

/*
 * The zone's castle cells as areas the map never draws (sdk `cellAreas`): the Local map draws a
 * room whole, but the game counts its rooms cell by cell, so "Areas not explored" and a Rooms row mark
 * the very cell, under the id the whole map gives it (SOTN-34, MAP-29). A zone off the castle
 * map counts no cells.
 */
function castleCellAreas(zone: SotnParsedZone, fit: SotnFit): FloorplanLayer | null {
    if (!onCastleMap(zone)) return null;
    const areas = new CellPaths();
    for (const cell of roomCells(zone.rooms, zone.spec.inverted)) {
        const x0 = cell.tileX * SOTN_CELL_PX;
        const y0 = cell.tileY * SOTN_CELL_PX;
        areas.add(castleCellId(cell), castleRectPath(fit, x0, y0, x0 + SOTN_CELL_PX, y0 + SOTN_CELL_PX));
    }
    return areas.empty ? null : { cellAreas: true, ...areas.layer() };
}

/** A zone's map as `buildSotnZoneMap` makes it. */
export interface SotnZoneMap {
    readonly drawing: FloorplanDrawingOutput;
    readonly location: SotnLocationMeta;
    /** castle pixels to the drawing's: what the zone's rendered picture is framed by */
    readonly fit: SotnFit;
}

/** What the disc places in the rooms, each pinned on its own zone's map. */
export interface SotnPlacedThings {
    readonly npcs: readonly SotnNpcPlacement[];
    /** the Max-Ups and items (SOTN-25) */
    readonly pickups: readonly SotnPickup[];
    /** the levers, lifts and hidden ways (SOTN-55) */
    readonly switches: readonly SotnSwitchPlacement[];
    /** where each boss is fought (SOTN-94) */
    readonly bosses: readonly SotnBossPlacement[];
}

export function buildSotnZoneMap(
    zone: SotnParsedZone,
    overview: SotnCastleOverview | undefined,
    placed: SotnPlacedThings,
): SotnZoneMap {
    const cxValues: number[] = [];
    const cyValues: number[] = [];
    for (const room of zone.rooms) {
        cxValues.push(room.left * SOTN_CELL_PX, (room.right + 1) * SOTN_CELL_PX);
        cyValues.push(room.top * SOTN_CELL_PX, (room.bottom + 1) * SOTN_CELL_PX);
    }
    for (const ex of zone.exits) {
        cxValues.push(ex.castleX);
        cyValues.push(ex.castleY);
    }
    const xs = extent(cxValues, `${zone.spec.id} X bounds`);
    const ys = extent(cyValues, `${zone.spec.id} Y bounds`);
    const fit = fitCastleBounds(xs.min, xs.max, ys.min, ys.max);

    const stdRooms = new CellPaths();
    const saveRooms = new CellPaths();
    const warpRooms = new CellPaths();
    const transRooms = new CellPaths();
    const solidPaths = new CellPaths();
    const platformPaths = new CellPaths();
    const waterPaths = new CellPaths();
    const hazardPaths = new CellPaths();
    const roomOutlines = new CellPaths();
    const landmarks: MapLandmark[] = [];
    const exploredWhen: Record<string, Condition> = {};
    const secretWhen: Record<string, Condition> = {};

    for (const room of zone.rooms) {
        const x0 = room.left * SOTN_CELL_PX;
        const y0 = room.top * SOTN_CELL_PX;
        const x1 = (room.right + 1) * SOTN_CELL_PX;
        const y1 = (room.bottom + 1) * SOTN_CELL_PX;
        const box = castleRectPath(fit, x0, y0, x1, y1);
        const cellId = roomCellId(zone, room);
        roomOutlines.add(cellId, box);
        /* a passage between stages is always drawn, and so is what the game's map doesn't have,
         * which nothing would ever show: the road to the castle, the prologue, the nightmare */
        const isRecorded = !room.isTransitionRoom && !room.isOffMap && !room.isSealed;
        let reveal: Partial<MapLandmark> = { area: zone.spec.id };
        if (isRecorded && onCastleMap(zone)) {
            const cells = roomCells([room], zone.spec.inverted);
            if (cells.length === 0) throw new RangeError(`${cellId} covers no cell`);
            exploredWhen[cellId] = { any: cells.map(cellEntered) };
            reveal = roomPinReveal(cellId, cells);
        }
        if (room.isSealed) secretWhen[cellId] = sealedRoomShownWhen(zone, room);
        /* the road to the castle: Alucard always walks it, and Richter's game starts past its shut gate */
        else if (room.isOffMap) secretWhen[cellId] = { not: { flag: 'richterGame' } };

        if (room.isSealed) {
            stdRooms.add(cellId, box);
        } else if (room.isSaveRoom) {
            saveRooms.add(cellId, box);
            landmarks.push({
                id: `save_${zone.spec.id}_${roomTag(zone, room)}`,
                label: 'Save Room',
                world: sotnCastlePxToWorld((x0 + x1) / 2, (y0 + y1) / 2),
                kind: 'poi',
                category: PIN_CATEGORIES.saves,
                ...reveal,
            });
        } else if (room.isWarpRoom) {
            warpRooms.add(cellId, box);
            landmarks.push({
                id: `warp_${zone.spec.id}_${roomTag(zone, room)}`,
                label: 'Warp Room',
                world: sotnCastlePxToWorld((x0 + x1) / 2, (y0 + y1) / 2),
                kind: 'poi',
                category: PIN_CATEGORIES.warps,
                ...reveal,
            });
        } else if (room.isTransitionRoom) {
            transRooms.add(cellId, box);
        } else {
            stdRooms.add(cellId, box);
        }
        /* the game records no room of the prologue or the nightmare: a pin there would never go */
        if (isRecorded && onCastleMap(zone)) landmarks.push(unexploredRoomPin(zone, room, (x0 + x1) / 2, (y0 + y1) / 2));

        solidPaths.addAll(cellId, spansToPaths(fit, room.solidSpans));
        platformPaths.addAll(cellId, spansToPaths(fit, room.platformSpans));
        waterPaths.addAll(cellId, spansToPaths(fit, room.waterSpans));
        hazardPaths.addAll(cellId, spansToPaths(fit, room.hazardSpans));
    }

    zone.exits.forEach((ex, idx) => {
        landmarks.push({
            id: `exit_${zone.spec.id}_${idx}`,
            label: `To ${ex.destZoneName}`,
            world: sotnCastlePxToWorld(ex.castleX, ex.castleY),
            kind: 'exit',
            category: PIN_CATEGORIES.exits,
            area: ex.destZoneId,
        });
    });

    append(landmarks, sotnDoorPins(zone, sotnCastlePxToWorld));
    append(landmarks, sotnNpcPins(placed.npcs, new Set([zone.spec.id]), sotnCastlePxToWorld, ''));
    append(landmarks, sotnPickupPins(placed.pickups, zone.spec.id, sotnCastlePxToWorld));
    append(landmarks, sotnSwitchPins(placed.switches, zone.spec.id, sotnCastlePxToWorld));
    const drawnCellAt = (castleX: number, castleY: number): string | undefined => {
        const room = zone.rooms.find(r => insideRoom(r, castleX, castleY));
        const cellId = room && roomCellId(zone, room);
        return cellId !== undefined && exploredWhen[cellId] ? cellId : undefined;
    };
    append(landmarks, sotnBossPins(placed.bosses, zone.spec.id, sotnCastlePxToWorld, drawnCellAt));

    /* Relic pins: placed strictly from on-disc `objLayoutHorizontal` `LayoutEntity` coordinates */
    const exactByRelic = new Map(zone.relics.map(r => [r.relicIndex, r]));
    for (const relic of SOTN_RELICS) {
        if (relic.group === 'extra' || relic.locationId !== zone.spec.id) continue;
        const exact = exactByRelic.get(relic.relicIndex);
        if (!exact) continue;
        landmarks.push({
            id: `pin_${relic.id}`,
            label: `Relic: ${relic.label}`,
            world: sotnCastlePxToWorld(exact.castleX, exact.castleY),
            kind: 'poi',
            category: PIN_CATEGORIES.relics,
            collectedBy: { has: relic.id },
            context: `${relic.summary} ${relic.where}`,
            ...NOT_IN_RICHTERS_GAME,
            ...relicPinReveal(relic.locationId, exact),
        });
    }

    const drawingLayers: FloorplanLayer[] = [];
    const fills: ReadonlyArray<[CellPaths, string]> = [
        [stdRooms, SOTN_MAP_COLOURS.roomFill],
        [transRooms, SOTN_MAP_COLOURS.transitionFill],
        [saveRooms, SOTN_MAP_COLOURS.saveRoomFill],
        [warpRooms, SOTN_MAP_COLOURS.warpRoomFill],
        [waterPaths, SOTN_MAP_COLOURS.waterFill],
        [solidPaths, SOTN_MAP_COLOURS.solidFill],
        [platformPaths, SOTN_MAP_COLOURS.platformFill],
        [hazardPaths, SOTN_MAP_COLOURS.hazardFill],
    ];
    for (const [paths, fill] of fills) if (!paths.empty) drawingLayers.push({ fill, ...paths.layer() });
    if (!roomOutlines.empty) {
        drawingLayers.push({
            stroke: SOTN_MAP_COLOURS.roomBorder,
            strokeWidth: 1.6,
            strokeOpacity: 0.75,
            ...roomOutlines.layer(),
        });
    }

    const areas = castleCellAreas(zone, fit);
    if (areas) drawingLayers.push(areas);

    const roomIds: number[] = [];
    for (let i = 0; i < 64; i++) roomIds.push(i);

    const mapLayers: SotnLocationMeta['map'] extends infer M
        ? M extends { layers: infer L }
            ? L
            : never
        : never = [
        {
            id: zone.spec.id,
            /* the floor button drops the place's name, so it reads "Local map" (MAP-15, SOTN-21) */
            name: `${zone.spec.name} (Local map)`,
            priority: 2,
            rooms: roomIds,
            svg: `maps/${zone.spec.id}.svg`,
            affine: sotnAffineOf(fit),
            headingOffsetDeg: SOTN_HEADING_OFFSET_DEG,
            headingSign: SOTN_HEADING_SIGN,
            landmarks: padLandmarks(fit, landmarks, zone.spec.id),
            exploredWhen,
            ...(Object.keys(secretWhen).length > 0 ? { secretWhen } : {}),
        },
    ];

    if (overview && onCastleMap(zone)) {
        /* one id in every zone, so the castle's one picture serves them all (maps/<id>, SOTN-18) */
        mapLayers.push({
            id: overview.id,
            name: overview.name,
            priority: 1,
            rooms: [],
            svg: `maps/${overview.id}.svg`,
            affine: sotnAffineOf(overview.fit),
            headingOffsetDeg: SOTN_HEADING_OFFSET_DEG,
            headingSign: SOTN_HEADING_SIGN,
            landmarks: [...overview.landmarks],
            placeNames: [...overview.placeNames],
            exploredWhen: { ...overview.exploredWhen },
            ...(Object.keys(overview.secretWhen).length > 0 ? { secretWhen: { ...overview.secretWhen } } : {}),
        });
    }

    return {
        fit,
        drawing: { width: VIEW_WIDTH, height: VIEW_WIDTH, layers: drawingLayers },
        location: {
            name: zone.spec.name,
            map: {
                viewBox: [VIEW_WIDTH, VIEW_WIDTH],
                hysteresisMs: HYSTERESIS_MS,
                layers: mapLayers,
            },
        },
    };
}
