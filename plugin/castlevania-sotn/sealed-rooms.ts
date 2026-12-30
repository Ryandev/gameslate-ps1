import { guard, guardNotNull } from '@mabelguide/sdk';
import { SOTN_ARRIVAL_STAGE, SOTN_TRAP_DOOR } from './addresses.js';
import { castleCellId, roomCells } from './castle-map.js';
import { readSotnLayoutEntities } from './layout.js';
import { onCastleMap } from './map.js';
import { SOTN_CELL_PX, SOTN_TILE_PX, type SotnCastleBlueprintCell, type SotnParsedRoom, type SotnParsedZone } from './stage.js';

/*
 * The rooms under the Castle Entrance's trap door, which the castle's map draws and nobody can enter,
 * and their mirrors in the second castle. They are why the game counts 942 rooms for a map of 945.
 *
 * The trap door (sotn-decomp `st/e_trapdoor.h`) opens only when touched from below: met from above
 * it takes itself away and leaves solid floor, and nothing else leads below. The Saturn release put
 * an area there; on the PlayStation a shaft and a save room are left. The second castle has plain
 * stone where the door would be.
 *
 * Nothing here says where they are: the disc's layout gives the door, and its walls what lies behind.
 */

const CASTLE_TILES = 64 * (SOTN_CELL_PX / SOTN_TILE_PX);

const tileKey = (x: number, y: number): number => y * CASTLE_TILES + x;
const tileOf = (castlePx: number): number => Math.floor(castlePx / SOTN_TILE_PX);

/* the tiles of a castle's rooms with no wall in them; outside every room there is only rock */
function openTiles(zones: readonly SotnParsedZone[]): Set<number> {
    const open = new Set<number>();
    for (const room of zones.flatMap(z => z.rooms)) {
        const walls = new Set<number>();
        for (const s of room.solidSpans)
            for (let x = tileOf(s.x0); x < tileOf(s.x1); x++) walls.add(tileKey(x, tileOf(s.y0)));
        for (let y = tileOf(room.top * SOTN_CELL_PX); y < tileOf((room.bottom + 1) * SOTN_CELL_PX); y++)
            for (let x = tileOf(room.left * SOTN_CELL_PX); x < tileOf((room.right + 1) * SOTN_CELL_PX); x++)
                if (!walls.has(tileKey(x, y))) open.add(tileKey(x, y));
    }
    return open;
}

function tilesReachedFrom(start: number, open: ReadonlySet<number>): Set<number> {
    const reached = new Set([start]);
    /* a Set's loop takes in what's added to it on the way */
    for (const at of reached)
        for (const next of [at - 1, at + 1, at - CASTLE_TILES, at + CASTLE_TILES]) if (open.has(next)) reached.add(next);
    return reached;
}

function markCastle(zones: readonly SotnParsedZone[], door: { x: number; y: number }, behind: 1 | -1): SotnParsedZone[] {
    const open = openTiles(zones);
    const start = tileKey(door.x, door.y + behind);
    guard(!open.has(tileKey(door.x, door.y)), 'the Castle Entrance’s trap door stands open on the disc');
    guard(open.has(start), 'nothing lies behind the Castle Entrance’s trap door');
    const reached = tilesReachedFrom(start, open);
    guard(!reached.has(tileKey(door.x, door.y - behind)), 'the rooms behind the Castle Entrance’s trap door have another way in');
    return zones.map(zone => ({
        ...zone,
        rooms: zone.rooms.map(room => {
            const holds = (x: number, y: number): boolean => {
                const [cx, cy] = [Math.floor((x * SOTN_TILE_PX) / SOTN_CELL_PX), Math.floor((y * SOTN_TILE_PX) / SOTN_CELL_PX)];
                return room.left <= cx && cx <= room.right && room.top <= cy && cy <= room.bottom;
            };
            /* the shaft starts in the door's own room, which is entered like any other */
            if (holds(door.x, door.y)) return room;
            const isSealed = [...reached].some(t => holds(t % CASTLE_TILES, Math.floor(t / CASTLE_TILES)));
            return isSealed ? { ...room, isSealed } : room;
        }),
    }));
}

/** The disc's zones with the rooms nobody can enter marked, in both castles (SOTN-77). */
export function markSealedRooms(zones: ReadonlyMap<string, SotnParsedZone>): ReadonlyMap<string, SotnParsedZone> {
    const { zoneId, stageDir, entityId } = SOTN_TRAP_DOOR;
    const overlay = zones.get(zoneId)?.stageBins.get(stageDir);
    guardNotNull(overlay, `no ${stageDir}.BIN for ${zoneId}`);
    const doors = readSotnLayoutEntities(overlay, stageDir).filter(e => e.entityId === entityId);
    const [placed] = doors;
    guard(placed !== undefined && doors.length === 1, `${stageDir} places ${doors.length} trap doors, not 1`);
    const door = { x: tileOf(placed.castleX), y: tileOf(placed.castleY) };
    const mirrored = { x: CASTLE_TILES - 1 - door.x, y: CASTLE_TILES - 1 - door.y };
    const drawn = [...zones.values()].filter(onCastleMap);
    const marked = new Map(
        [
            ...markCastle(drawn.filter(z => !z.spec.inverted), door, 1),
            ...markCastle(drawn.filter(z => z.spec.inverted), mirrored, -1),
        ].map(z => [z.spec.id, z]),
    );
    return new Map([...zones].map(([id, zone]) => [id, marked.get(id) ?? zone]));
}

/*
 * Whether Alucard walks the room though no map has it: the road he comes in by, the arrival stage's
 * own (`dra/5087C.c`: "Entrance Forest Spawn Point"). The gate shuts behind him and the stage every
 * later visit loads has no road. The one-cell rooms at the road's ends hold no tiles of their own:
 * their layout is the next room's.
 */
const isArrivalRoad = (room: SotnParsedRoom): boolean =>
    room.stageDir === SOTN_ARRIVAL_STAGE && room.fg?.left === room.left && room.fg.top === room.top;

/**
 * The disc's zones with the rooms the castles' maps draw nothing of marked (SOTN-91): off the map, and,
 * but for the road Alucard comes in by, sealed. The second castle's gate is always shut
 * (`st/e_castle_door.h`), so its road is never reached. The room beyond each castle's centre is the
 * last fight's arena, which that fight alone enters; the first castle's is its mirror, which nothing does.
 */
export function markOffMapRooms(
    zones: ReadonlyMap<string, SotnParsedZone>,
    /** each castle's own map, without a stage's extra cells */
    maps: { readonly normal: readonly SotnCastleBlueprintCell[]; readonly inverted: readonly SotnCastleBlueprintCell[] },
): ReadonlyMap<string, SotnParsedZone> {
    const mapped = new Set([
        ...maps.normal.map(c => castleCellId({ ...c, inverted: false })),
        ...maps.inverted.map(c => castleCellId({ ...c, inverted: true })),
    ]);
    return new Map(
        [...zones].map(([id, zone]) => {
            if (!onCastleMap(zone)) return [id, zone];
            const rooms = zone.rooms.map(room => {
                const cells = roomCells([room], zone.spec.inverted).map(castleCellId);
                const offMapCells = new Set(cells.filter(id => !mapped.has(id)));
                return offMapCells.size < cells.length
                    ? { ...room, offMapCells }
                    : { ...room, offMapCells, isOffMap: true, isSealed: !isArrivalRoad(room) };
            });
            return [id, { ...zone, rooms }];
        }),
    );
}
