import { describe, expect, it } from 'vitest';
import { PsxCpuError } from './psx-cpu.js';
import { createPsxGte } from './psx-gte.js';

const ONE = 4096;
const pair = (x: number, y: number): number => (y << 16) | (x & 0xffff);
const RTPS = 0x4a180001;
const NCLIP = 0x4b400006;
const AVSZ3 = 0x4b58002d;
const NCDS = 0x4ae80413;
const NCCS = 0x4b08041b;

/* a unit matrix at control register `from` */
function unit(gte: ReturnType<typeof createPsxGte>, from: number): void {
    gte.control[from] = ONE;
    gte.control[from + 2] = ONE;
    gte.control[from + 4] = ONE;
}

describe('SOTN-51: the geometry a stage\'s objects are placed by', () => {
    it('puts a point on the screen in perspective, about the centre', () => {
        const gte = createPsxGte();
        unit(gte, 0);
        gte.control[7] = 400;
        gte.control[24] = 128 << 16;
        gte.control[25] = 120 << 16;
        gte.control[26] = 200;
        gte.write(0, pair(40, -20));
        gte.write(1, 0);
        gte.run(RTPS);
        /* half size at twice the screen's distance */
        expect(gte.read(14)).toBe(pair(148, 110));
        expect(gte.read(19)).toBe(400);
    });

    it('tells which way a triangle faces, and its mean depth', () => {
        const gte = createPsxGte();
        gte.write(12, pair(0, 0));
        gte.write(13, pair(10, 0));
        gte.write(14, pair(0, 10));
        gte.run(NCLIP);
        expect(gte.read(24)).toBe(100);
        gte.control[29] = ONE / 3;
        [100, 200, 300].forEach((z, i) => { gte.write(17 + i, z); });
        gte.run(AVSZ3);
        expect(gte.read(7)).toBe(199);
    });

    it('lights a face, and fades it to the far colour as far as it lies', () => {
        const gte = createPsxGte();
        unit(gte, 8);
        unit(gte, 16);
        gte.write(0, pair(ONE / 2, 0));
        gte.write(6, 0x30808080);
        gte.run(NCCS);
        expect((gte.read(22) >>> 0).toString(16)).toBe('30000040');
        /* halfway to a far colour of blue */
        gte.control[23] = 0x80 << 4;
        gte.write(8, ONE / 2);
        gte.run(NCDS);
        expect((gte.read(22) >>> 0).toString(16)).toBe('30400020');
    });

    it('refuses a command it lacks, by name', () => {
        expect(() => { createPsxGte().run(0x4a00003f); }).toThrow(PsxCpuError);
    });
});
