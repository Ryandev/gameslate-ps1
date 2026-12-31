import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

/*
 * The runs the README's Verification tells of: `<RE3_RUNS>/<run>/<moment>/`, with `ram.bin`, 2 MB of the console's memory, `screen.png`,
 * the game's picture then, and in some `seen.json`. None is in the repository.
 */
export const RUNS = process.env.RE3_RUNS;

export const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

/** What was read off a moment's own picture by eye, never worked out from the memory. */
const SeenSchema = z
    .object({
        screen: z.enum(['title', 'demo', 'play', 'menu', 'door', 'dark', 'over']),
        condition: z.enum(['fine', 'caution', 'danger', 'poisoned']).optional(),
        /** Each thing and the figure beside its picture, 1 where there is none. */
        bag: z.record(z.string(), z.number().int()).optional(),
        box: z.record(z.string(), z.number().int()).optional(),
        /** The title of the game's map, how many rooms it has coloured, and the way the player's arrow on it points. */
        area: z.string().optional(),
        coloured: z.number().int().optional(),
        arrow: z.enum(COMPASS).optional(),
        /** Who is played, and in which game, as the picture of them or the title's choice had it. */
        variant: z.string().optional(),
        /** What had been picked up and unlocked by then, as the pictures had shown it, by the numbers of the rooms' own files. */
        pickups: z.array(z.number().int()).optional(),
        doors: z.array(z.number().int()).optional(),
        /**
         * What came into the bag between an earlier moment and this one, by the later stages' marks: the numbers are those the rooms' files
         * have for the thing at that spot. For a save of somebody's that was far on, whose marks can't all be read off a picture.
         */
        lateSince: z.object({ moment: z.string(), marks: z.array(z.number().int()) }).strict().optional(),
    })
    .strict();
export type Seen = z.infer<typeof SeenSchema>;

export interface Snapshot {
    readonly dir: string;
    /** `<run>/<moment>`, for a message */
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
        : foldersIn(runs).flatMap(foldersIn).filter(dir => fs.existsSync(path.join(dir, 'ram.bin'))).map(dir => ({ dir, where: path.relative(runs, dir), seen: seenIn(dir) }));
