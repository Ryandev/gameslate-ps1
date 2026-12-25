import type { CollectibleEntry, Condition } from '@gameslate/sdk';
import { castleCellId, cellEntered, neighboursPassages, roomCells } from './castle-map.js';
import { isZoneOnCastleMap } from './places.js';
import { roomTag, SOTN_CELL_PX, type SotnCastleBlueprintCell, type SotnParsedZone } from './stage.js';
import { placeReachedWhen, SECOND_CASTLE_OPEN } from './story.js';

/*
 * The rooms list a tap on Rooms Explored opens (design rule 12, SOTN-22): every cell of each
 * castle's own map (`F_MAP.BIN`, the game's blueprint, `second-castle-map.ts`), grouped by the zone whose stage rooms
 * cover it, ticked off by the cell's entered bit in `g_CastleMap`, the bit `g_RoomCount` counts.
 * Built from the player's disc at asset time and never committed (data-licensing.md).
 */

export const ROOMS_ASSET_ID = 'rooms';
export const SOTN_ROOMS_FILE = `notes/${ROOMS_ASSET_ID}.json`;
/** the key the rooms sit under in the file, the set's `localSource.key` */
export const SOTN_ROOMS_KEY = 'rooms';

/** The zones whose cells are on the game's castle maps: the prologue and the nightmare aren't. */
const onCastleMap = (zone: SotnParsedZone): boolean => isZoneOnCastleMap(zone.spec.id);

const cellKey = (x: number, y: number): number => y * 64 + x;

/** The game names no room, so a room is its place on the map: column and row of the castle grid. */
export const sotnRoomName = (tileX: number, tileY: number): string =>
    `Column ${tileX}, row ${tileY}`;

/** The cells just past a zone's passages, where the next stage loads. */
const waysOutOf = (zone: SotnParsedZone) =>
    zone.exits.map(e => ({ left: Math.floor(e.castleX / SOTN_CELL_PX), top: Math.floor(e.castleY / SOTN_CELL_PX) }));

/**
 * One castle's rooms: each cell its blueprint draws, in the first zone (by `SOTN_ZONES` order)
 * whose stage rooms cover it, a room before a passage, which goes to one of its two areas
 * as the live count has it (`neighboursPassages`), with the map pin of the stage room it's in, where it has one
 * (`unexplored_<zone>_r<n>`, the Rooms Not Explored pins). A blueprint cell no stage covers is a
 * disc we don't understand: it throws. One nobody can enter has no row (`sealed-rooms.ts`).
 */
function castleRooms(
    zones: readonly SotnParsedZone[],
    blueprint: readonly SotnCastleBlueprintCell[],
    inverted: boolean,
): CollectibleEntry[] {
    const owner = new Map<number, { zone: SotnParsedZone; isSealed: boolean; pinId?: string }>();
    const mapped = zones.filter(z => z.spec.inverted === inverted && onCastleMap(z));
    const notMine = new Map(
        mapped.map(z => [z.spec.id, neighboursPassages(z.rooms.filter(r => r.isTransitionRoom), waysOutOf(z), inverted)]),
    );
    /* a stage's own rooms first, so a passage between stages never takes a cell a room (and
       its pin) covers; passages then fill what's left */
    for (const passages of [false, true])
        for (const zone of mapped)
        for (const room of zone.rooms.filter(r => r.isTransitionRoom === passages))
            for (const cell of roomCells([room], inverted)) {
                const key = cellKey(cell.tileX, cell.tileY);
                if (owner.has(key) || notMine.get(zone.spec.id)?.has(castleCellId(cell))) continue;
                owner.set(key, {
                    zone,
                    isSealed: room.isSealed,
                    ...(passages ? {} : { pinId: `unexplored_${zone.spec.id}_${roomTag(zone, room)}` }),
                });
            }
    const drawn = blueprint.map(cell => {
        const at = owner.get(cellKey(cell.tileX, cell.tileY));
        if (!at)
            throw new RangeError(
                `castle map cell ${cell.tileX},${cell.tileY}${inverted ? ' (second castle)' : ''} is in no stage's rooms`,
            );
        return { cell, at };
    });
    /* a room with no way in would stay on the list for ever (SOTN-77) */
    const placed = drawn.filter(({ at }) => !at.isSealed);
    const reveals = zoneReveals(placed, inverted);
    return placed.map(({ cell, at }) => {
        const reveal = reveals.get(at.zone.spec.id);
        const here = { tileX: cell.tileX, tileY: cell.tileY, inverted };
        return {
            id: castleCellId(here),
            name: sotnRoomName(cell.tileX, cell.tileY),
            /* the cell on both maps: its row opens the map on it, and "Areas not explored" veils it (SOTN-34) */
            mapCell: castleCellId(here),
            locationId: at.zone.spec.id,
            locationName: at.zone.spec.name,
            collectedBy: cellEntered({ tileX: cell.tileX, tileY: cell.tileY, inverted }),
            revealWhen: reveal,
            /* the second castle's rooms join the list when it opens, as the totals do (SOTN-04) */
            ...(inverted ? { when: SECOND_CASTLE_OPEN } : {}),
            ...(at.pinId ? { pinId: at.pinId } : {}),
        };
    });
}

/**
 * When each zone's rooms are named (SOTN-22): once the zone is reached, by its name card, the
 * entrance's first room, the Center's opening or the second castle's (SOTN-03); a zone with none of those (the Colosseum,
 * the Catacombs, the warp rooms) once any of its own rooms is entered, the game's own record of
 * having been there, rather than from the start.
 */
function zoneReveals(
    placed: ReadonlyArray<{ cell: SotnCastleBlueprintCell; at: { zone: SotnParsedZone } }>,
    inverted: boolean,
): Map<string, Condition> {
    const reveals = new Map<string, Condition>();
    for (const { at } of placed) {
        const id = at.zone.spec.id;
        if (reveals.has(id)) continue;
        reveals.set(
            id,
            placeReachedWhen(id) ?? {
                any: placed
                    .filter(p => p.at.zone.spec.id === id)
                    .map(p => cellEntered({ tileX: p.cell.tileX, tileY: p.cell.tileY, inverted })),
            },
        );
    }
    return reveals;
}

/** The rooms file: both castles' rooms, the first castle's first. */
export function sotnRoomsFile(
    zones: readonly SotnParsedZone[],
    normalBlueprint: readonly SotnCastleBlueprintCell[],
    invertedBlueprint: readonly SotnCastleBlueprintCell[],
): { [SOTN_ROOMS_KEY]: CollectibleEntry[] } {
    return {
        [SOTN_ROOMS_KEY]: [
            ...castleRooms(zones, normalBlueprint, false),
            ...castleRooms(zones, invertedBlueprint, true),
        ],
    };
}
