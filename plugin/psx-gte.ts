import { PsxCpuError, type PsxGte } from './psx-cpu.js';

/*
 * The PlayStation's geometry unit (coprocessor 2): turning points by a matrix, putting them on
 * the screen in perspective, and the small sums games order and face shapes with. Written from
 * the console's public register and command set. A command no game here has asked for isn't here:
 * running one throws, naming it.
 */

const IR0 = 8;
const IR1 = 9;
const SXY0 = 12;
const SXY1 = 13;
const SXY2 = 14;
const SXYP = 15;
const SZ0 = 16;
const SZ3 = 19;
const MAC0 = 24;
const MAC1 = 25;
const LZCS = 30;
const LZCR = 31;
const OTZ = 7;
const RGBC = 6;
const RGB0 = 20;
/* control registers: the matrices and offsets, then the screen's */
const TRANSLATION = 5;
const LIGHT = 8;
const BACK_COLOUR = 13;
const LIGHT_COLOUR = 16;
const FAR_COLOUR = 21;
const OFX = 24;
const OFY = 25;
const H = 26;
const DQA = 27;
const DQB = 28;
const ZSF3 = 29;
const ZSF4 = 30;
/* data registers holding a signed and an unsigned halfword */
const SIGNED = new Set([1, 3, 5, IR0, IR1, IR1 + 1, IR1 + 2]);
const UNSIGNED = new Set([OTZ, SZ0, SZ0 + 1, SZ0 + 2, SZ3]);

const lo16 = (n: number): number => (n << 16) >> 16;
const hi16 = (n: number): number => n >> 16;
const clamp = (n: number, min: number, max: number): number => (n < min ? min : n > max ? max : n);

export function createPsxGte(): PsxGte {
    const data = new Int32Array(32);
    const control = new Int32Array(32);
    const d = (n: number): number => data[n] ?? 0;
    const c = (n: number): number => control[n] ?? 0;

    /* row `i` of the matrix whose first control register is `at` */
    const row = (at: number, i: number): [number, number, number] =>
        i === 0 ? [lo16(c(at)), hi16(c(at)), lo16(c(at + 1))]
        : i === 1 ? [hi16(c(at + 1)), lo16(c(at + 2)), hi16(c(at + 2))]
        : [lo16(c(at + 3)), hi16(c(at + 3)), lo16(c(at + 4))];
    const vector = (n: number): [number, number, number] =>
        n < 3 ? [lo16(d(n * 2)), hi16(d(n * 2)), lo16(d(n * 2 + 1))] : [d(IR1), d(IR1 + 1), d(IR1 + 2)];

    /* the matrix times a point plus an offset, into MAC1..3 and IR1..3; the third row unshifted too */
    function turn(matrixAt: number, v: readonly [number, number, number], offsetAt: number | null, shift: boolean, positive: boolean): number {
        let last = 0;
        for (let i = 0; i < 3; i++) {
            const m = row(matrixAt, i);
            const sum = (offsetAt === null ? 0 : c(offsetAt + i) * 4096) + m[0] * v[0] + m[1] * v[1] + m[2] * v[2];
            const mac = shift ? Math.floor(sum / 4096) : sum;
            data[MAC1 + i] = mac;
            data[IR1 + i] = clamp(d(MAC1 + i), positive ? 0 : -0x8000, 0x7fff);
            last = Math.floor(sum / 4096);
        }
        return last;
    }

    function project(n: number, shift: boolean, positive: boolean): void {
        const depth = clamp(turn(0, vector(n), TRANSLATION, shift, positive), 0, 0xffff);
        for (let i = SZ0; i < SZ3; i++) data[i] = d(i + 1);
        data[SZ3] = depth;
        const h = c(H) & 0xffff;
        const scale = h < depth * 2 ? Math.min(0x1ffff, Math.floor((Math.floor((h * 0x20000) / depth) + 1) / 2)) : 0x1ffff;
        const x = clamp(Math.floor((scale * d(IR1) + c(OFX)) / 65536), -0x400, 0x3ff);
        const y = clamp(Math.floor((scale * d(IR1 + 1) + c(OFY)) / 65536), -0x400, 0x3ff);
        data[SXY0] = d(SXY1);
        data[SXY1] = d(SXY2);
        data[SXY2] = (y << 16) | (x & 0xffff);
        const cue = scale * lo16(c(DQA)) + c(DQB);
        data[MAC0] = cue;
        data[IR0] = clamp(Math.floor(cue / 4096), 0, 0x1000);
    }

    /* the mean depth of the last three or four points, for the drawing order */
    function average(from: number, scaleAt: number): void {
        let sum = 0;
        for (let i = from; i <= SZ3; i++) sum += d(i);
        const mac = lo16(c(scaleAt)) * sum;
        data[MAC0] = mac;
        data[OTZ] = clamp(Math.floor(mac / 4096), 0, 0xffff);
    }

    /* the first point's facing turned by the light and colour matrices, times the shape's colour,
       and, `fading`, taken towards the far colour as far as IR0 says */
    function light(shift: boolean, positive: boolean, fading: boolean): void {
        turn(LIGHT, vector(0), null, shift, positive);
        turn(LIGHT_COLOUR, vector(3), BACK_COLOUR, shift, positive);
        const colour = d(RGBC);
        for (let i = 0; i < 3; i++) {
            const lit = ((colour >>> (i * 8)) & 0xff) * d(IR1 + i) * 16;
            const toFar = clamp(Math.floor((c(FAR_COLOUR + i) * 4096 - lit) / (shift ? 4096 : 1)), -0x8000, 0x7fff);
            const mac = fading ? lit + toFar * d(IR0) : lit;
            data[MAC1 + i] = shift ? Math.floor(mac / 4096) : mac;
            data[IR1 + i] = clamp(d(MAC1 + i), positive ? 0 : -0x8000, 0x7fff);
        }
        pushColour(colour);
    }

    /* the last three colours worked out, `code` the drawing command kept in their top byte */
    function pushColour(code: number): void {
        let colour = code & 0xff000000;
        for (let i = 0; i < 3; i++) colour |= clamp(d(MAC1 + i) >> 4, 0, 0xff) << (i * 8);
        data[RGB0] = d(RGB0 + 1);
        data[RGB0 + 1] = d(RGB0 + 2);
        data[RGB0 + 2] = colour;
    }

    function run(command: number): void {
        const shift = (command & 0x80000) !== 0;
        const positive = (command & 0x400) !== 0;
        switch (command & 63) {
            case 0x01:
                project(0, shift, positive);
                return;
            case 0x30:
                for (let n = 0; n < 3; n++) project(n, shift, positive);
                return;
            case 0x06: {
                const [x0, y0, x1, y1, x2, y2] = [SXY0, SXY1, SXY2].flatMap(n => [lo16(d(n)), hi16(d(n))]);
                data[MAC0] = ((x1 ?? 0) - (x0 ?? 0)) * ((y2 ?? 0) - (y0 ?? 0)) - ((x2 ?? 0) - (x0 ?? 0)) * ((y1 ?? 0) - (y0 ?? 0));
                return;
            }
            case 0x12: {
                const matrix = (command >> 17) & 3;
                const offset = (command >> 13) & 3;
                /* no fourth matrix, and the far colour's offset is a fault of the console's */
                if (matrix === 3 || offset === 2) break;
                turn(matrix * 8, vector((command >> 15) & 3), offset === 3 ? null : TRANSLATION + offset * 8, shift, positive);
                return;
            }
            case 0x13:
            case 0x1b:
                light(shift, positive, (command & 63) === 0x13);
                return;
            case 0x28:
                for (let i = 0; i < 3; i++) {
                    const square = d(IR1 + i) * d(IR1 + i);
                    data[MAC1 + i] = shift ? Math.floor(square / 4096) : square;
                    data[IR1 + i] = clamp(d(MAC1 + i), 0, 0x7fff);
                }
                return;
            case 0x3d:
                for (let i = 0; i < 3; i++) {
                    const product = d(IR0) * d(IR1 + i);
                    data[MAC1 + i] = shift ? Math.floor(product / 4096) : product;
                    data[IR1 + i] = clamp(d(MAC1 + i), positive ? 0 : -0x8000, 0x7fff);
                }
                pushColour(d(RGBC));
                return;
            case 0x2d:
                average(SZ0 + 1, ZSF3);
                return;
            case 0x2e:
                average(SZ0, ZSF4);
                return;
            default:
        }
        throw new PsxCpuError(`geometry command 0x${(command & 0x1ffffff).toString(16)}`);
    }

    return {
        data,
        control,
        read: n => d(n === SXYP ? SXY2 : n),
        write(n, value) {
            if (n === SXYP) {
                data[SXY0] = d(SXY1);
                data[SXY1] = d(SXY2);
                data[SXY2] = value;
            } else if (n === LZCS) {
                data[LZCS] = value;
                data[LZCR] = Math.clz32(value < 0 ? ~value : value);
            } else if (SIGNED.has(n)) data[n] = lo16(value);
            else if (UNSIGNED.has(n)) data[n] = value & 0xffff;
            else if (n !== LZCR) data[n] = value;
        },
        run,
    };
}
