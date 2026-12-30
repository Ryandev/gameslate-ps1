import { describe, expect, it } from 'vitest';
import { re2CutOut } from './item-pictures.js';

/* a made-up picture, nine dots by eight: three dots of frame, a blue behind, and one red dot of a thing with a blue one inside it */
const [WHITE, BLUE, RED, CLEAR] = [[250, 250, 250, 255], [0, 0, 60, 255], [200, 0, 0, 255], [0, 0, 0, 0]] as const;
const pictureOf = (rows: readonly (readonly (readonly number[])[])[]) => ({ width: rows[0]?.length ?? 0, height: rows.length, pixels: new Uint8Array(rows.flat(2)) });

describe('Resident Evil 2: the pictures of what is carried', () => {
    it('RE2-31: is the thing alone, without the frame or the blue behind it', () => {
        const line = Array.from({ length: 9 }, () => WHITE);
        const row = (...inside: (readonly number[])[]) => [WHITE, WHITE, WHITE, ...inside, WHITE, WHITE, WHITE];
        const cut = re2CutOut(pictureOf([line, line, line, row(BLUE, RED, BLUE), row(RED, BLUE, RED), line, line, line]));
        expect(cut).toEqual(pictureOf([[CLEAR, RED, CLEAR], [RED, CLEAR, RED]]));
    });
});
