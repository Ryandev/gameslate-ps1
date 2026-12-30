import {
    append,
    type FloorplanDrawingOutput,
    type FloorplanLayer,
    type LocalManifest,
    type MapLandmark,
} from '@mabelguide/sdk';
import { PADDING, VIEW_WIDTH, type Vec3 } from '../topdown.js';
import { treasurePins } from '../treasure-pins.js';
import { wayInGoal } from '../ways-in.js';
import { ctChestBit } from './checklists.js';
import { CT_WAYS_IN, type CtFieldLocationSpec } from './places.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { ctPickupAbsent, ctPickupTaken } from './pickups.js';
import type { CtFieldRoomGrid, CtOverworldGrid } from './terrain.js';

/*
 * 2D vector floorplans & Era World Maps for Chrono Trigger (`SLUS-01363`):
 * - Unified pixel-aligned world space `[pixelX, 0, -pixelY]`:
 *   - `+X` = East / Right (`pixelX`)
 *   - `+Z` = North / Up (`-pixelY`)
 * - Facing (`0`=Up/North `0°`, `3`=Right/East `90°`, `1`=Down/South `180°`, `2`=Left/West `270°`)
 *   uses `headingSign = 1`, `headingOffsetDeg = 0`.
 * - Field tiles are `16 x 16` pixels (`world = [(tileX + 0.5) * 16, 0, -(tileY + 0.5) * 16]`),
 *   matching live `KOK.BIN` `8.8` fixed-point coordinates (`pixel = u16 >>> 4`) 1:1.
 * - Era Overworld maps are `96 x 64` `16x16` metatiles (`1536 x 1024` pixels), matching live
 *   `KAZ.BIN` Overworld `pixelX / pixelY` (`0x8002E283` / `0x8002E285`) and `8x8` exit tiles
 *   (`pixel = tile8 * 8 + 4`) 1:1.
 */

export const CT_HEADING_SIGN: 1 | -1 = 1;
export const CT_HEADING_OFFSET_DEG = 0;
export const CT_FIELD_TILE_PX = 16;
const HYSTERESIS_MS = 200;

export const CT_MAP_COLOURS = {
    fieldBlocked: '#14201a',
    fieldFloor: '#2f5241',
    fieldStairs: '#5c8f6e',
    fieldOutline: '#bfe5c8',
    owOcean: '#14324a',
    owLand: '#3a6b48',
    owForest: '#284f36',
    owMountain: '#5f5547',
    owBorder: '#c9e8cf',
} as const;

export type CtLocationMeta = LocalManifest['locations'][string];

export interface CtFit {
    readonly scale: number;
    readonly dx: number;
    readonly dz: number;
}

const fmt = (n: number): string => (Math.round(n * 10) / 10).toString();

/*
 * Objective pins: which room holds each is ours to say (map ids commit), but no position is
 * traced from the game. The pin sits at the centre of the room's floorplan as the player's disc
 * builds it, so nothing here is a game coordinate (.claude/rules/data-licensing.md).
 */
const CT_OBJECTIVE_ROOMS: ReadonlyMap<number, { readonly id: string; readonly label: string }> =
    new Map([
        [0x008, { id: 'obj_telepod_exhibit', label: "Lucca's Telepod Time Portal" }],
        [0x1d0, { id: 'obj_end_of_time_gaspar', label: 'Gaspar & Pillars of Light' }],
        [0x10c, { id: 'obj_mother_brain', label: 'Mother Brain Core' }],
        [0x0b5, { id: 'obj_ozzie_throne', label: 'Ozzie, Flea & Slash Showdown' }],
    ]);

export function ctFacingToHeadingDeg(facing: number): number {
    const f = facing & 0x03;
    if (f === 0) return 0; // Up (North)
    if (f === 3) return 90; // Right (East)
    if (f === 1) return 180; // Down (South)
    return 270; // Left (West)
}

export function ctFieldPixelToWorld(px: number, py: number): Vec3 {
    return [px, 0, -py];
}

export function ctFieldTileToWorld(tileX: number, tileY: number): Vec3 {
    return [(tileX + 0.5) * CT_FIELD_TILE_PX, 0, -(tileY + 0.5) * CT_FIELD_TILE_PX];
}

export function ctOverworldPixelToWorld(px: number, py: number): Vec3 {
    return [px, 0, -py];
}

export const ctPxAt = (f: CtFit, [x, , z]: Vec3): [number, number] => [
    x * f.scale + f.dx,
    -z * f.scale + f.dz,
];

const fmtAt = (f: CtFit, v: Vec3): string => {
    const [u, w] = ctPxAt(f, v);
    return `${fmt(u)} ${fmt(w)}`;
};

export const ctAffineOf = (
    f: CtFit,
): [number, number, number, number, number, number] => [f.scale, 0, f.dx, 0, -f.scale, f.dz];

/** Where a room or a world of `width` x `height` game pixels sits on its square, in game pixels. */
export interface CtFrame {
    readonly sizePx: number;
    readonly leftPx: number;
    readonly topPx: number;
}

/**
 * The square is a whole number of the game's pixels a side, so a picture of it at one pixel each
 * (`render.ts`) and the plan's lines are the same drawing.
 */
export function ctFrameOf(width: number, height: number): CtFrame {
    const span = Math.max(CT_FIELD_TILE_PX * 4, width, height);
    const margin = Math.ceil((span * PADDING) / (VIEW_WIDTH - 2 * PADDING));
    return {
        sizePx: span + 2 * margin,
        leftPx: margin + Math.floor((span - width) / 2),
        topPx: margin + Math.floor((span - height) / 2),
    };
}

function fitWorldBounds(minX: number, maxX: number, minZ: number, maxZ: number): CtFit {
    const { sizePx, leftPx, topPx } = ctFrameOf(maxX - minX, maxZ - minZ);
    const scale = VIEW_WIDTH / sizePx;
    return { scale, dx: (leftPx - minX) * scale, dz: (topPx + maxZ) * scale };
}

function rectPath(fit: CtFit, x0: number, z0: number, x1: number, z1: number): string {
    return `M${fmtAt(fit, [x0, 0, z0])}L${fmtAt(fit, [x1, 0, z0])}L${fmtAt(fit, [x1, 0, z1])}L${fmtAt(fit, [x0, 0, z1])}Z`;
}

/** Merges contiguous 2D grid cells of `target` into maximal axis-aligned rectangles for compact SVGs. */
function mergedGridPaths<T>(
    grid: readonly T[],
    cols: number,
    rows: number,
    target: T,
    originX: number,
    originY: number,
    cellPx: number,
    fit: CtFit,
): string[] {
    const paths: string[] = [];
    let active = new Map<string, { x0: number; x1: number; y0: number; y1: number }>();

    for (let y = 0; y < rows; y++) {
        const next = new Map<string, { x0: number; x1: number; y0: number; y1: number }>();
        let x = 0;
        while (x < cols) {
            if (grid[y * cols + x] !== target) {
                x++;
                continue;
            }
            const xStart = x;
            while (x < cols && grid[y * cols + x] === target) x++;
            const key = `${xStart}:${x}`;
            const prev = active.get(key);
            if (prev) {
                active.delete(key);
                next.set(key, { x0: prev.x0, x1: prev.x1, y0: prev.y0, y1: y + 1 });
            } else {
                next.set(key, { x0: xStart, x1: x, y0: y, y1: y + 1 });
            }
        }
        for (const r of active.values()) {
            const wx0 = originX + r.x0 * cellPx;
            const wx1 = originX + r.x1 * cellPx;
            const wz0 = -(originY + r.y1 * cellPx);
            const wz1 = -(originY + r.y0 * cellPx);
            paths.push(rectPath(fit, wx0, wz0, wx1, wz1));
        }
        active = next;
    }
    for (const r of active.values()) {
        const wx0 = originX + r.x0 * cellPx;
        const wx1 = originX + r.x1 * cellPx;
        const wz0 = -(originY + r.y1 * cellPx);
        const wz1 = -(originY + r.y0 * cellPx);
        paths.push(rectPath(fit, wx0, wz0, wx1, wz1));
    }
    return paths;
}

/** What a room's plan and its picture are both filed under: its layer on the place's map. */
export const ctDrawingId = (place: Pick<CtFieldLocationSpec, 'id' | 'mapIds'>, mapId: number): string =>
    place.mapIds.length === 1 ? place.id : `${place.id}-m${mapId}`;

export function buildCtFieldLocationMap(
    loc: { readonly id: string; readonly name: string },
    rooms: readonly CtFieldRoomGrid[],
): {
    drawings: Array<{ id: string; drawing: FloorplanDrawingOutput }>;
    location: CtLocationMeta;
} {
    if (rooms.length === 0) {
        throw new Error(`${loc.id}: no rooms found on Chrono Trigger disc`);
    }

    const built = rooms.map((room, idx) => {
        const cols = room.maxX - room.minX + 1;
        const rows = room.maxY - room.minY + 1;
        const wx0 = room.minX * CT_FIELD_TILE_PX;
        const wx1 = (room.maxX + 1) * CT_FIELD_TILE_PX;
        const wy0 = room.minY * CT_FIELD_TILE_PX;
        const wy1 = (room.maxY + 1) * CT_FIELD_TILE_PX;
        const wz0 = -wy1;
        const wz1 = -wy0;

        const fit = fitWorldBounds(wx0, wx1, wz0, wz1);
        const blockedPaths = mergedGridPaths(
            room.tiles,
            cols,
            rows,
            'blocked',
            wx0,
            wy0,
            CT_FIELD_TILE_PX,
            fit,
        );
        const floorPaths = mergedGridPaths(
            room.tiles,
            cols,
            rows,
            'floor',
            wx0,
            wy0,
            CT_FIELD_TILE_PX,
            fit,
        );
        const stairPaths = mergedGridPaths(
            room.tiles,
            cols,
            rows,
            'stairs',
            wx0,
            wy0,
            CT_FIELD_TILE_PX,
            fit,
        );
        const border = rectPath(fit, wx0, wz0, wx1, wz1);

        const layers: FloorplanLayer[] = [];
        if (blockedPaths.length > 0) {
            layers.push({ fill: CT_MAP_COLOURS.fieldBlocked, paths: blockedPaths });
        }
        if (floorPaths.length > 0) {
            layers.push({ fill: CT_MAP_COLOURS.fieldFloor, paths: floorPaths });
        }
        if (stairPaths.length > 0) {
            layers.push({ fill: CT_MAP_COLOURS.fieldStairs, paths: stairPaths });
        }
        layers.push({ stroke: CT_MAP_COLOURS.fieldOutline, strokeWidth: 2, paths: [border] });

        const landmarks: MapLandmark[] = [];
        const objective = CT_OBJECTIVE_ROOMS.get(room.mapId);
        if (objective) {
            landmarks.push({
                ...objective,
                world: ctFieldTileToWorld((room.minX + room.maxX) / 2, (room.minY + room.maxY) / 2),
                kind: 'objective',
                category: PIN_CATEGORIES.objectives,
            });
        }
        for (const chest of room.chests) {
            const pins = treasurePins({
                id: `chest_${chest.chestIndex}`,
                label: 'Treasure chest',
                contents: chest.contents,
                world: ctFieldTileToWorld(chest.tileX, chest.tileY),
                kind: 'poi',
                category: PIN_CATEGORIES.chests,
                collectedBy: ctChestBit(chest.chestIndex),
            });
            append(landmarks, pins);
        }

        for (const pickup of room.pickups) {
            const absent = ctPickupAbsent(pickup);
            const pins = treasurePins({
                id: pickup.id,
                label: pickup.label,
                contents: pickup.contents,
                world: ctFieldPixelToWorld(pickup.pixelX, pickup.pixelY),
                kind: 'poi',
                ...(pickup.look === 'sealed'
                    ? { category: PIN_CATEGORIES.sealed_chests }
                    : { category: PIN_CATEGORIES.pickups }),
                collectedBy: ctPickupTaken(pickup),
                ...(absent ? { hiddenWhen: absent } : {}),
                ...(pickup.context ? { context: pickup.context } : {}),
            });
            append(landmarks, pins);
        }

        for (const ex of room.exits) {
            landmarks.push({
                id: `m${room.mapId}_exit_${ex.exitIndex}`,
                label: ex.label,
                world: ctFieldTileToWorld(ex.tileX, ex.tileY),
                kind: 'exit',
                category: PIN_CATEGORIES.exits,
                ...(ex.toLocationId !== loc.id
                    ? { links: [{ label: ex.label, to: ex.toLocationId }] }
                    : {}),
            });
        }

        landmarks.push(
            {
                id: `m${room.mapId}_cal_nw`,
                label: `NW (${room.minX}, ${room.minY})`,
                world: ctFieldTileToWorld(room.minX, room.minY),
                kind: 'calibration',
            },
            {
                id: `m${room.mapId}_cal_se`,
                label: `SE (${room.maxX}, ${room.maxY})`,
                world: ctFieldTileToWorld(room.maxX, room.maxY),
                kind: 'calibration',
            },
            {
                id: `m${room.mapId}_cal_ne`,
                label: `NE (${room.maxX}, ${room.minY})`,
                world: ctFieldTileToWorld(room.maxX, room.minY),
                kind: 'calibration',
            },
        );

        const drawingId = ctDrawingId({ id: loc.id, mapIds: rooms.map(r => r.mapId) }, room.mapId);
        return {
            id: drawingId,
            drawing: {
                width: VIEW_WIDTH,
                height: VIEW_WIDTH,
                layers,
            },
            layer: {
                id: drawingId,
                name:
                    rooms.length === 1 && room.title === loc.name
                        ? loc.name
                        : `${loc.name} — ${room.title}`,
                priority: idx + 1,
                rooms: [room.mapId],
                svg: `maps/${drawingId}.svg`,
                affine: ctAffineOf(fit),
                headingOffsetDeg: CT_HEADING_OFFSET_DEG,
                headingSign: CT_HEADING_SIGN,
                landmarks,
            },
        };
    });

    return {
        drawings: built.map(b => ({ id: b.id, drawing: b.drawing })),
        location: {
            name: loc.name,
            map: {
                viewBox: [VIEW_WIDTH, VIEW_WIDTH],
                hysteresisMs: HYSTERESIS_MS,
                layers: built.map(b => b.layer),
            },
        },
    };
}

export function buildCtOverworldMap(grid: CtOverworldGrid): {
    drawings: Array<{ id: string; drawing: FloorplanDrawingOutput }>;
    location: CtLocationMeta;
} {
    const maxPxW = grid.widthMetatiles * CT_FIELD_TILE_PX; // 1536
    const maxPxH = grid.heightMetatiles * CT_FIELD_TILE_PX; // 1024
    const wx0 = 0;
    const wx1 = maxPxW;
    const wz0 = -maxPxH;
    const wz1 = 0;

    const fit = fitWorldBounds(wx0, wx1, wz0, wz1);
    const oceanPaths = mergedGridPaths(
        grid.tiles,
        grid.widthMetatiles,
        grid.heightMetatiles,
        'ocean',
        0,
        0,
        CT_FIELD_TILE_PX,
        fit,
    );
    const landPaths = mergedGridPaths(
        grid.tiles,
        grid.widthMetatiles,
        grid.heightMetatiles,
        'land',
        0,
        0,
        CT_FIELD_TILE_PX,
        fit,
    );
    const forestPaths = mergedGridPaths(
        grid.tiles,
        grid.widthMetatiles,
        grid.heightMetatiles,
        'forest',
        0,
        0,
        CT_FIELD_TILE_PX,
        fit,
    );
    const mountainPaths = mergedGridPaths(
        grid.tiles,
        grid.widthMetatiles,
        grid.heightMetatiles,
        'mountain',
        0,
        0,
        CT_FIELD_TILE_PX,
        fit,
    );
    const border = rectPath(fit, wx0, wz0, wx1, wz1);

    const layers: FloorplanLayer[] = [];
    if (oceanPaths.length > 0) layers.push({ fill: CT_MAP_COLOURS.owOcean, paths: oceanPaths });
    if (landPaths.length > 0) layers.push({ fill: CT_MAP_COLOURS.owLand, paths: landPaths });
    if (forestPaths.length > 0) layers.push({ fill: CT_MAP_COLOURS.owForest, paths: forestPaths });
    if (mountainPaths.length > 0) {
        layers.push({ fill: CT_MAP_COLOURS.owMountain, paths: mountainPaths });
    }
    layers.push({ stroke: CT_MAP_COLOURS.owBorder, strokeWidth: 2.2, paths: [border] });

    const landmarks: MapLandmark[] = grid.entrances.map((ent, idx) => {
        const base = {
            id: `ow_${grid.mapId}_${idx}`,
            label: ent.label,
            world: ctOverworldPixelToWorld(ent.tile8X * 8 + 4, ent.tile8Y * 8 + 4),
            kind: 'exit' as const,
            links: [{ label: ent.label, to: ent.toLocationId }],
            ...wayInGoal(CT_WAYS_IN, ent.toLocationId, ent.label),
        };
        if (ent.kind === 'time_gate') {
            return { ...base, category: PIN_CATEGORIES.time_gates };
        }
        if (ent.kind === 'dungeon') {
            return { ...base, category: PIN_CATEGORIES.dungeons };
        }
        return { ...base, category: PIN_CATEGORIES.towns };
    });

    landmarks.push(
        {
            id: `ow_${grid.mapId}_cal_nw`,
            label: 'NW Corner',
            world: ctOverworldPixelToWorld(8, 8),
            kind: 'calibration',
        },
        {
            id: `ow_${grid.mapId}_cal_se`,
            label: 'SE Corner',
            world: ctOverworldPixelToWorld(maxPxW - 8, maxPxH - 8),
            kind: 'calibration',
        },
        {
            id: `ow_${grid.mapId}_cal_ne`,
            label: 'NE Corner',
            world: ctOverworldPixelToWorld(maxPxW - 8, 8),
            kind: 'calibration',
        },
    );

    const drawingId = grid.id;
    return {
        drawings: [
            {
                id: drawingId,
                drawing: {
                    width: VIEW_WIDTH,
                    height: VIEW_WIDTH,
                    layers,
                },
            },
        ],
        location: {
            name: grid.name,
            map: {
                viewBox: [VIEW_WIDTH, VIEW_WIDTH],
                hysteresisMs: HYSTERESIS_MS,
                layers: [
                    {
                        id: drawingId,
                        name: grid.name,
                        priority: 1,
                        rooms: [grid.mapId],
                        svg: `maps/${drawingId}.svg`,
                        affine: ctAffineOf(fit),
                        headingOffsetDeg: CT_HEADING_OFFSET_DEG,
                        headingSign: CT_HEADING_SIGN,
                        landmarks,
                    },
                ],
            },
        },
    };
}
