import { describe, expect, it } from 'vitest';
import { emptyAtlas, type AtlasTile } from './face-atlas.js';
import { faceMesh, type MeshFaces } from './face-mesh.js';

const tiles: readonly AtlasTile[] = [{ isSeeThrough: false, left: 0, top: 0, right: 1, bottom: 1 }];
const face: MeshFaces = { count: 1, at: Float32Array.of(0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 1), uv: [0, 0, 1, 0, 0, 1, 1, 1], tile: Uint16Array.of(0), square: Uint16Array.of(0), tiles };
const PLATES = { colour: [1, 2, 3], list: [{ square: 0, left: 0, near: 0, right: 1, far: 1, y: 0 }] } as const;
function coloursOf(faces: MeshFaces): number[] {
    const mesh = faceMesh(faces, emptyAtlas(tiles), PLATES, ['ground']);
    const view = new DataView(mesh.buffer, mesh.byteOffset);
    return Array.from({ length: 8 }, (_, i) => view.getUint32(32 + 36 * i + 28, true));
}

describe('a floor’s faces as a mesh', () => {
    it('SPYRO-07: lays each corner’s own colour over its picture, and none where there is none', () => {
        const [plain, own] = [coloursOf(face), coloursOf({ ...face, colour: Uint32Array.of(0xff000001, 0xff000002, 0xff000003, 0xff000004) })];
        expect(plain.slice(0, 4)).toEqual([0xffffffff, 0xffffffff, 0xffffffff, 0xffffffff]);
        expect(own.slice(0, 4)).toEqual([0xff000001, 0xff000002, 0xff000003, 0xff000004]);
        /* a plate keeps its own */
        expect(own.slice(4)).toEqual(plain.slice(4));
    });
});
