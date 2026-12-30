import { FF9_WORLD_ID } from './places.js';

/** The World Map's blocks, and a block's side in the game's own units. */
export const FF9_WORLD = { across: 24, down: 20, blockUnits: 16384 } as const;
/** The world of the first three discs, and of the last: each disc has the files of one of the two. */
const FILES = { early: { ground: 1021, shared: 10002, pictures: 1081, areas: 1051 }, last: { ground: 1024, shared: 10006, pictures: 1084, areas: 1054 } } as const;
type Files = (typeof FILES)[keyof typeof FILES];
const blockAt = (column: number, row: number): number => row * FF9_WORLD.across + column;

export interface Ff9World {
    readonly id: string;
    readonly files: Files;
    /** The story's number it is first seen at, and the last it is there for. */
    readonly from: number;
    readonly to: number;
    /** The blocks that have their other form by then. */
    readonly changed: ReadonlySet<number>;
}
/**
 * The World Map at three times of the story. The numbers are where the World Map's own scripts change. A town that is
 * damaged or a gate that is mended differs by a few pixels from above, so only what can be seen is drawn again: the
 * desert's two blocks.
 */
export const FF9_WORLDS: readonly Ff9World[] = [
    { id: FF9_WORLD_ID, files: FILES.early, from: 0, to: 4990, changed: new Set() },
    { id: `${FF9_WORLD_ID}-later`, files: FILES.early, from: 4991, to: 11089, changed: new Set([blockAt(13, 12), blockAt(14, 12)]) },
    { id: `${FF9_WORLD_ID}-last`, files: FILES.last, from: 11090, to: 12000, changed: new Set() },
];
export const ff9WorldAt = (story: number): Ff9World | undefined => FF9_WORLDS.find(w => story >= w.from && story <= w.to);
