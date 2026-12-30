import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { z } from 'zod';

/*
 * The runs the README's Verification tells of: `<RE2_RUNS>/<build id>/<run>/<moment>/`, with `ram.bin`, 2 MB of the console's
 * memory, `screen.png`, the game's picture then, and in some `seen.json`. None is in the repository.
 */
export const RUNS = process.env.RE2_RUNS;

/** What was read off a moment's own picture by eye, never worked out from the memory. */
const SeenSchema = z
    .object({
        /** Which story the game's own list of saves had called it. */
        story: z.enum(['leon-a', 'leon-b', 'claire-a', 'claire-b']).optional(),
        condition: z.enum(['fine', 'caution', 'danger', 'poisoned']).optional(),
        /** Each thing and the figure beside its picture, 1 where there is none. */
        bag: z.record(z.string(), z.number().int()).optional(),
        isDead: z.boolean().optional(),
        /** Another is played: what is on the status screen is theirs. */
        isOther: z.boolean().optional(),
        /** What the game had said was unlocked and taken by then, by the numbers of the room's own file. */
        doors: z.array(z.number().int()).optional(),
        pickups: z.array(z.number().int()).optional(),
        latePickups: z.array(z.number().int()).optional(),
        /** What the game had shown happen by then, by the numbers of the story's two sets of marks. */
        storyMarks: z.array(z.number().int()).optional(),
        sceneMarks: z.array(z.number().int()).optional(),
        /** Steps of the walkthrough the picture shows done, and ones it shows still to do. */
        steps: z.object({ over: z.array(z.string()).optional(), toDo: z.array(z.string()).optional() }).strict().optional(),
        /** The thing being looked at, whose large picture is up. */
        picture: z.string().optional(),
        /** The page of the game's map that is up, and whether the player's arrow is on it. */
        page: z.object({ floor: z.number().int(), hasArrow: z.boolean() }).optional(),
    })
    .strict();
export type Seen = z.infer<typeof SeenSchema>;

export interface Snapshot {
    readonly buildId: string;
    readonly dir: string;
    /** `<build id>/<run>/<moment>`, for a message */
    readonly where: string;
    readonly seen: Seen | undefined;
}

const foldersIn = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => path.join(dir, d.name)).sort();

function seenIn(dir: string): Seen | undefined {
    const file = path.join(dir, 'seen.json');
    return fs.existsSync(file) ? SeenSchema.parse(JSON.parse(fs.readFileSync(file, 'utf8'))) : undefined;
}

export const snapshotsIn = (runs: string | undefined): Snapshot[] =>
    runs === undefined
        ? []
        : foldersIn(runs).flatMap(build => foldersIn(build).flatMap(foldersIn).map(dir => ({ buildId: path.basename(build), dir, where: path.relative(runs, dir), seen: seenIn(dir) })));

export interface Screen {
    readonly width: number;
    readonly height: number;
    rgbAt(x: number, y: number): readonly [number, number, number];
}

const paeth = (a: number, b: number, c: number): number => {
    const [pa, pb, pc] = [Math.abs(b - c), Math.abs(a - c), Math.abs(a + b - 2 * c)];
    if (pa <= pb && pa <= pc) return a;
    return pb <= pc ? b : c;
};

/** RetroArch's own screenshot: a PNG of 8 bits a colour, three or four to a dot, not interlaced. */
export function readScreen(file: string): Screen {
    const png = fs.readFileSync(file);
    const [width, height, depth, kind] = [png.readUInt32BE(16), png.readUInt32BE(20), png[24], png[25]];
    if (depth !== 8 || (kind !== 2 && kind !== 6)) throw new Error('not a kind of PNG this reads');
    const parts: Buffer[] = [];
    for (let at = 8; at < png.length; at += 12 + png.readUInt32BE(at)) if (png.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(png.subarray(at + 8, at + 8 + png.readUInt32BE(at)));
    const raw = zlib.inflateSync(Buffer.concat(parts));
    const bytes = kind === 2 ? 3 : 4;
    const row = width * bytes;
    const out = new Uint8Array(row * height);
    for (let y = 0; y < height; y++) {
        const filter = raw[y * (row + 1)] ?? 0;
        for (let i = 0; i < row; i++) {
            const left = i < bytes ? 0 : (out[y * row + i - bytes] ?? 0);
            const up = y === 0 ? 0 : (out[(y - 1) * row + i] ?? 0);
            const corner = y === 0 || i < bytes ? 0 : (out[(y - 1) * row + i - bytes] ?? 0);
            const by = [0, left, up, (left + up) >> 1, paeth(left, up, corner)][filter] ?? NaN;
            out[y * row + i] = (raw[y * (row + 1) + 1 + i] ?? 0) + by;
        }
    }
    return {
        width,
        height,
        rgbAt: (x, y) => {
            const at = y * row + x * bytes;
            return [out[at] ?? 0, out[at + 1] ?? 0, out[at + 2] ?? 0];
        },
    };
}
