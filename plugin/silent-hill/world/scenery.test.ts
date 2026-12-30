import { describe, expect, it } from 'vitest';
import type { ShPart, ShPlacedPiece } from './block.js';
import { shPiecesHeIsIn } from './scenery.js';

/* Every piece is a plate of 4 m by 2 m, from its own corner. */
const plate: ShPart = { corners: Float32Array.of(0, 0, 0, 4, 0, 0, 0, 0, 2, 4, 0, 2), at: Uint8Array.of(0, 1, 2, 3), uv: new Uint8Array(8), paint: Int16Array.of(0, 0), seeThrough: Uint8Array.of(0) };
const put = (name: string, x: number, z: number, turn = [1, 0, 0, 0, 1, 0, 0, 0, 1]): ShPlacedPiece => ({ name, isShared: false, turn, move: [x, 0, z] });
const kept = (placed: readonly ShPlacedPiece[], spots: readonly (readonly [number, number])[]) => shPiecesHeIsIn(placed, () => [plate], spots).map(({ name }) => name);

describe('what of a square is the room he is in', () => {
    const bus = [put('back', 0, 0), put('street', 0, 4.4), put('front', 0, 2), put('creature', 20, 20)];

    it('SH1-31: is the pieces that lie against one another round a door, and nothing only a scene shows beside them', () => {
        expect(kept(bus, [[1, 1]])).toEqual(['back', 'front']);
    });

    it('SH1-31: is what is nearest a door that is just outside it, and the rooms round each of several', () => {
        expect(kept(bus, [[1, 4.1]])).toEqual(['back', 'front']);
        expect(kept(bus, [[1, 1], [21, 21]])).toEqual(['back', 'front', 'creature']);
    });

    it('SH1-31: joins two clusters by a piece that comes after both, turned as it is put', () => {
        /* a quarter turn takes x to z: 2 m by 4 m, from (2, 1) back to (0, 5) */
        const across = put('across', 2, 1, [0, 0, -1, 0, 1, 0, 1, 0, 0]);
        expect(kept([put('one', 0, 0), put('two', 0, 4), across, put('far', 9, 9)], [[1, 1]])).toEqual(['one', 'two', 'across']);
    });

    it('SH1-31: is all of a square that has neither door nor event', () => {
        expect(kept(bus, [])).toEqual(['back', 'street', 'front', 'creature']);
    });
});
