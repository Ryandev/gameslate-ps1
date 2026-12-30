import { findCameraPoint } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { readCcBackdrop, throughCamera } from './backdrop.js';
import { pointOnFloor } from './disc.fixtures.js';
import { buildCcLocationMap } from './map.js';
import { backdropPicture } from './painted.js';
import type { RoomWalkmesh } from './walkmesh.js';

const RED = 0x001f;
const GREEN = 0x03e0;
const BLUE = 0x7c00;

/** x, y, which 16x16 block of pixels (each is one colour), layer and depth */
type Piece = readonly [number, number, number, number, number];

const words16 = (values: readonly number[]): number[] => values.flatMap(v => [v & 255, (v >> 8) & 255]);
const words32 = (values: readonly number[]): number[] => values.flatMap(v => [...words16([v & 0xffff]), ...words16([v >>> 16])]);

function container(parts: readonly (readonly number[])[]): Uint8Array {
    let at = 4 + 4 * parts.length;
    const starts = parts.map(p => {
        const start = at;
        at += p.length;
        return start;
    });
    return Uint8Array.from([...words32([parts.length, ...starts]), ...parts.flat()]);
}

/* looks straight down from 1000 up, a pixel a unit: east is right, north is up */
const DOWN = [4096, 0, 0, 0, 0, -4096, 0, 4096, 0];

/** A room of 16x16 pieces; `shown` is what the disc keeps for each layer. */
function backdropOf(pieces: readonly Piece[], shown: readonly number[] = [4096]) {
    const camera = words16([...DOWN, 0, 0, 1000, 1000, 0, 0, 0, 0, 0, shown.length, 0, ...shown.flatMap(v => [v, 0])]);
    const colours = words16([0, RED, GREEN, BLUE, ...Array<number>(252).fill(0)]);
    const list = [...words32([1, 0, pieces.length]), ...pieces.flatMap(([x, y, block, layer, depth]) => words16([x, y, 8 * block, 0, 0x2000 | layer, depth]))];
    const room = container([camera, colours, [], [], [], [], [], list]);
    const pixels = Array.from({ length: 16 }, () => [0, 1, 2, 3].flatMap(block => Array<number>(16).fill(block))).flat();
    const read = readCcBackdrop(room, container([[...words32([16, 1, 12 + pixels.length]), ...words16([0, 256, 32, 16]), ...pixels]]));
    if (!read) throw new Error('no backdrop');
    return read;
}

const wide = (block: number, depth: number, layer = 0): Piece[] =>
    [0, 1, 2, 3].flatMap(i => [0, 1, 2, 3].map((j): Piece => [128 + 16 * i, 88 + 16 * j, block, layer, depth]));

const hueAt = ({ width, pixels }: { width: number; pixels: Uint8Array }, x: number, y: number): string => {
    const [r = 0, g = 0, b = 0, a = 0] = pixels.subarray(4 * (y * width + x), 4 * (y * width + x) + 4);
    return a === 0 ? 'none' : r > 0 ? 'red' : g > 0 ? 'green' : b > 0 ? 'blue' : 'black';
};

describe("Chrono Cross rooms drawn as the game paints them", () => {
    it('puts a point where the camera has it, and none that is behind it', () => {
        const { camera } = backdropOf(wide(1, 3000));
        expect(throughCamera(camera, [20, 0, 10])).toEqual([180, 110, 1000]);
        /* y runs down: 500 up is twice as near */
        expect(throughCamera(camera, [20, -500, 10])).toEqual([200, 100, 500]);
        expect(throughCamera(camera, [0, -1000, 0])).toBeNull();
    });

    it("shows the backdrop's layers the furthest first, without one the room opens without", () => {
        const both = [...wide(1, 3000), [128, 88, 2, 1, 10] as const];
        expect(hueAt(backdropPicture(backdropOf(both, [4096, 4096])), 4, 4)).toBe('green');
        expect(hueAt(backdropPicture(backdropOf(both, [4096, 0])), 4, 4)).toBe('red');
        expect(hueAt(backdropPicture(backdropOf(both, [4096, 4096])), 40, 40)).toBe('red');
    });

    it("keeps a drifting layer's pieces that lie out of the frame from coming round its other side", () => {
        const [still, [, , block, layer, depth]] = [wide(1, 100), [0, 0, 2, 0, 3000] as Piece];
        const b = backdropOf(still);
        const [first] = b.pieces;
        if (!first) throw new Error('no pieces');
        const green = { ...first, x: b.left + b.width, videoX: 8 * block, blend: 3, layer, depth };
        const picture = backdropPicture({ ...b, pieces: [...b.pieces.map(p => ({ ...p, depth: 3000 })), green] });
        const hues = new Set(Array.from({ length: picture.width ** 2 }, (_, i) => hueAt(picture, i % picture.width, Math.floor(i / picture.width))));
        expect([...hues]).toEqual(['red']);
    });

    it('CC-19: shows a see-through piece only where nothing, or black, is painted under it', () => {
        const [holed, water] = [wide(1, 3000).filter(([x]) => x !== 128 && x !== 144), wide(2, 100)];
        const b = backdropOf([...holed, ...water]);
        /* a column of nothing, a column of black, then the red painting */
        const black = b.pieces.filter(p => p.depth === 100 && p.x === 144).map(p => ({ ...p, depth: 3000, table: 1 }));
        const colours = new Uint16Array(512).fill(0x0421, 256);
        colours.set(b.colours);
        const pieces = [...b.pieces.map(p => (p.depth === 100 ? { ...p, blend: 1 } : p)), ...black];
        const picture = backdropPicture({ ...b, colours, pieces });
        expect([4, 40, 72].map(x => hueAt(picture, x, 4))).toEqual(['green', 'green', 'red']);
    });

    it("CC-19: isn't darkened by a black layer over the part of the room the player isn't in", () => {
        const b = backdropOf([...wide(1, 3000), [128, 88, 2, 1, 10], [160, 88, 2, 1, 10]], [4096, 4096]);
        const colours = new Uint16Array(512).fill(0x0421, 256);
        colours.set(b.colours);
        const pieces = b.pieces.map(p => (p.layer === 1 && p.x === 128 ? { ...p, table: 1 } : p));
        const picture = backdropPicture({ ...b, colours, pieces });
        expect([4, 72].map(x => hueAt(picture, x, 4))).toEqual(['red', 'green']);
    });

    it("CC-18: a painted room's floor carries its picture's camera and shape; its pins keep the room's own units, and a room with no picture is as before", () => {
        const room: RoomWalkmesh = {
            roomId: 27, vertices: [[0, 0, 0], [20, 0, 0], [0, -500, 10]],
            triangles: [{ v0: 0, v1: 1, v2: 2, neighbors: [-1, -1, -1], attrFlags: 0, walkable: true, conditional: false }],
            boundaryEdges: [], entrances: [], worldNodes: [], chests: [],
            doorways: [{ destRoom: 28, destEntrance: 0, position: [0, -500, 10] }, { destRoom: 29, destEntrance: 0, position: [100, 0, -90] }],
        };
        const spec = { id: 'arni-village', name: 'Arni Village', discNumber: 1 } as const;
        /* a picture twice as wide as it's tall, its middle under the camera: a unit of ground a pixel */
        const wideOne = [0, 1, 2, 3].flatMap(i => [0, 1].map((j): Piece => [128 + 16 * i, 104 + 16 * j, 1, 0, 3000]));
        const { camera, left, top, width, height } = backdropOf(wideOne);
        const built = buildCcLocationMap(spec, [room], () => ({ camera, frame: { left, top, width, height } }));
        const layer = built.location.map.layers[0];
        const drawing = built.drawings[0]?.drawing;
        if (!layer?.camera || !drawing) throw new Error('no painted floor');
        const matrix = layer.camera;
        expect([layer.viewBox, [drawing.width, drawing.height]]).toEqual([[1000, 500], [1000, 500]]);
        const doors = layer.landmarks.filter(p => p.kind === 'exit').map(p => p.world);
        expect(doors).toEqual([[0, 500, 10], [100, 0, -90]]);
        const scale = 1000 / 64;
        /* 10 north and twice as near is 20 pixels up from the middle; the other, past the picture's edge, says so */
        expect(doors.map(([x, y, z]) => pointOnFloor(layer, { x, y, z }))).toEqual([[500, 250 - 20 * scale], [500 + 100 * scale, 250 + 90 * scale]]);
        expect(findCameraPoint(matrix, 0, 1000, 0)).toBeUndefined();
        /* the outline is where the camera has the room's corners */
        expect(drawing.layers.flatMap(l => l.paths).join()).toContain(`${500 + 20 * scale} 250`);
        /* seen from above for a core that doesn't know `camera`: the whole room in the picture's frame, north up */
        const [a, , dx, , d, dz] = layer.affine;
        expect(d).toBe(-a);
        for (const [x, , z] of doors) {
            expect(Math.abs(a * x + dx - 500)).toBeLessThanOrEqual(500);
            expect(Math.abs(d * z + dz - 250)).toBeLessThanOrEqual(250);
        }
        const bare = buildCcLocationMap(spec, [room], () => ({ camera, frame: null }));
        expect(bare).toEqual(buildCcLocationMap(spec, [room]));
        expect(Object.keys(bare.location.map.layers[0] ?? {})).not.toEqual(expect.arrayContaining(['camera']));
        expect(bare.location.map.layers[0]?.viewBox).toBeUndefined();
    });
});
