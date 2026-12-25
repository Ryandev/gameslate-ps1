import { CT_DISC_OFFSETS } from './addresses.js';
import { ctFrameOf } from './map.js';
import { ctColourRows, ctRoomBlockSets, type CtRoomLayer, type CtRoomPackage } from './room-tiles.js';
import type { CtFieldRoomGrid } from './terrain.js';
import {
    BLOCK_PX,
    ctPicture,
    enlarged,
    LAYER_BITS,
    type CtPicture,
    type CtPictureLayer,
    type CtScreenRules,
} from './tiles.js';
import { CT_WORLD_COLS, CT_WORLD_ROWS, type CtWorldPictures } from './world-tiles.js';

/*
 * A room or an era's world drawn from the player's disc as the game paints it, over exactly the
 * square its floorplan is drawn on (`ctFrameOf`), so every pin and dot falls where it does there.
 * What would hide the ground is left out: mist, clouds, and a sky that scrolls by itself.
 */

const [ONE, TWO, THREE] = LAYER_BITS;
const GROUND = ONE | TWO;
const HALF_LAYER3 = 0x44;
const HEADER_BYTES = 14;
const HEADER_COLOURS = 3;
/* which half of the block list a block of layer 1 or 2 is in, by the facts of its place */
const FACT_HALF = [0x01, 0x02] as const;
const HALF_BLOCKS = 256;

/*
 * Rooms whose other layers hide the ground or show somewhere else (a sky, a crowd, a wall in front
 * of everything, moved about by the room's own script), found by looking at each one drawn: only
 * these layers are drawn.
 */
const ONLY_LAYERS: ReadonlyMap<number, number> = new Map([
    ...[0x01c, 0x056, 0x05a, 0x106, 0x107, 0x109, 0x15b, 0x16e, 0x1ad].map(m => [m, ONE] as const),
    ...[0x01b, 0x15d, 0x1b6, 0x1c9, 0x1ca].map(m => [m, GROUND] as const),
]);

/* the Blackbird's wings: the disc holds a stand-in pink where the game puts the sky as it flies */
const COLOURED_IN_PLAY: ReadonlySet<number> = new Set([0x16a, 0x16b, 0x16c, 0x16d]);

/** The layers a room is drawn with, and how they're put together. */
export function ctRoomRules(mapId: number, rules: CtScreenRules): CtScreenRules {
    const plain = (main: number): CtScreenRules => ({ main, sub: 0, math: 0 });
    const only = ONLY_LAYERS.get(mapId);
    if (only !== undefined) return plain(only);
    /* layer 3 laid half and half over the rest is mist or falling water */
    if ((rules.math & HALF_LAYER3) === HALF_LAYER3 && rules.main & THREE)
        return plain((rules.main | rules.sub) & GROUND);
    /* the ground only shows through layer 2: cloud in front of a mountain */
    if ((rules.main & ONE) === 0 && rules.sub & ONE && rules.math & rules.main & TWO) return plain(ONE);
    return rules;
}

export type CtRoomPicture =
    | { readonly kind: 'drawn'; readonly picture: CtPicture }
    | { readonly kind: 'not_drawn'; readonly why: string };

/** One field room's picture, or why it keeps its outline. */
export function drawCtRoom(
    room: CtFieldRoomGrid,
    pkg: CtRoomPackage,
    { mapHeaders, colours }: { mapHeaders: Uint8Array; colours: Uint8Array },
): CtRoomPicture {
    if (COLOURED_IN_PLAY.has(room.mapId))
        return { kind: 'not_drawn', why: 'some of its colours are only set as the game runs' };
    const row = mapHeaders[room.mapId * HEADER_BYTES + HEADER_COLOURS] ?? 0;
    const sets = ctRoomBlockSets(pkg, ctColourRows(colours, row * CT_DISC_OFFSETS.roomColourBytes));
    if (!sets) return { kind: 'not_drawn', why: 'the disc holds no pictures for it' };

    const { layers, facts } = pkg.layout;
    const [one, two, three] = layers;
    const wrapped = (l: CtRoomLayer, x: number, y: number): number =>
        l.blocks[(y % l.height) * l.width + (x % l.width)] ?? 0;
    const ground = (l: CtRoomLayer, half: number): CtPictureLayer => ({
        set: sets.ground,
        blockAt: (x, y) => {
            const [cx, cy] = [x + room.minX, y + room.minY];
            const fact = facts[cy * one.width + cx] ?? 0;
            return wrapped(l, cx, cy) + (fact & half ? HALF_BLOCKS : 0);
        },
    });
    const third: CtPictureLayer | null =
        three && sets.third
            ? { set: sets.third, blockAt: (x, y) => wrapped(three, x + room.minX, y + room.minY) }
            : null;
    const cols = room.maxX - room.minX + 1;
    const rows = room.maxY - room.minY + 1;
    const picture = ctPicture(
        [ground(one, FACT_HALF[0]), ground(two, FACT_HALF[1]), third],
        ctRoomRules(room.mapId, pkg.layout.rules),
        { ...ctFrameOf(cols * BLOCK_PX, rows * BLOCK_PX), cols, rows },
    );
    return { kind: 'drawn', picture: enlarged(picture) };
}

/** An era's world: its land with its towns and trees over it; the clouds are left out. */
export function drawCtWorld(world: CtWorldPictures): CtPicture {
    const { set, land, over } = world;
    const at = (blocks: Uint8Array, half: number): CtPictureLayer => ({
        set,
        blockAt: (x, y) => (blocks[y * CT_WORLD_COLS + x] ?? 0) + half,
    });
    return ctPicture(
        [at(over, 0), at(land, HALF_BLOCKS), null],
        { main: GROUND, sub: 0, math: 0 },
        {
            ...ctFrameOf(CT_WORLD_COLS * BLOCK_PX, CT_WORLD_ROWS * BLOCK_PX),
            cols: CT_WORLD_COLS,
            rows: CT_WORLD_ROWS,
        },
    );
}
