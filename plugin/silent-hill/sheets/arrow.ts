import { numberAt, shiftAt, wideAt, type ShProgram } from './program.js';
import { SH_PIXEL, SH_SHEET_SIZE } from './marks.js';

/*
 * Where the game would put the player's arrow on a sheet. Its own routine is at 0x80067914: a town or a
 * sewer is drawn to scale, but the school, the hospital and most rooms lie scattered about the world, and
 * there each block of 40 by 40 m has a spot of its own. What a spot is, and which block has it, is read from
 * the player's copy of the program: each number below is the address of the instruction that holds it.
 * Which map has which rule was read from the routine's jump tables.
 */
const BLOCK_M = 40;
/** The game counts a metre as this many. */
const METRE = 4096;
const TURN = 4096;
const FULL_CIRCLE_DEG = 360;
/** The arrow is placed on a screen of 320 by 240, from its middle. */
const SCREEN = { width: 320, height: 240 } as const;

export interface ShPlayerSpot {
    /** The sheet the game has for the place he is in: the save block's byte 0xa9, 0 for none. */
    readonly sheet: number;
    /** The game's number for the map he is in, 0 to 42. */
    readonly map: number;
    /** Metres. */
    readonly x: number;
    readonly z: number;
    /** 0 faces +z, growing clockwise from above. */
    readonly headingDeg: number;
}

export interface ShArrow {
    /** On the sheet's 640 by 480. */
    readonly x: number;
    readonly y: number;
    /** 0 points up the sheet, growing clockwise. */
    readonly headingDeg: number;
}

/** Which block of 40 m a place is in. The game has 0 itself in the block below it. */
const blockOf = (metres: number): number => (metres > 0 ? Math.floor(metres / BLOCK_M) : -1 - Math.floor(-metres / BLOCK_M));

interface Spot {
    readonly program: ShProgram;
    readonly x: number;
    readonly z: number;
    readonly across: number;
    readonly down: number;
}
type When = (spot: Spot) => boolean;
interface Placed {
    readonly x: number;
    readonly y: number;
    /** Added to his heading, 4096 to a turn. */
    readonly turn?: number;
}
/** Null: a block the game's list for this sheet leaves empty. */
type Place = (spot: Spot) => Placed | null;
interface Rule {
    readonly when?: When;
    readonly place: Place;
}

const sum = (program: ShProgram, at: readonly number[]): number => at.reduce((total, address) => total + numberAt(program, address), 0);
const optional = (program: ShProgram, address: number | undefined): number => (address === undefined ? 0 : numberAt(program, address));

/* which blocks */

/** The one number the routine makes of a block: no count for a block 0 below the line, so -1 is 19 and 0 is 21. */
const numberOf = ({ across, down }: Spot): number => {
    const from = (block: number): number => block + (block >= 0 ? 21 : 20);
    return from(across) * 100 + from(down);
};
const block = (...at: number[]): When => spot => at.some(address => numberOf(spot) === numberAt(spot.program, address));
const blocks = (first: number, end: number): When => spot =>
    numberOf(spot) >= numberAt(spot.program, first) && numberOf(spot) < numberAt(spot.program, end);
/** Elsewhere it counts blocks each way from 1 and from -1. */
const counted = (n: number): number => (n >= 0 ? n + 1 : n);
const squareIn = (across: number, down: number): When => spot =>
    counted(spot.across) === numberAt(spot.program, across) && counted(spot.down) === numberAt(spot.program, down);
/** The first block above or below the line, which it tests for without a number. */
const firstIn = (across: number, down: 0 | -1): When => spot => counted(spot.across) === numberAt(spot.program, across) && spot.down === down;
const anyOf = (...whens: When[]): When => spot => whens.some(when => when(spot));

/* where on the screen */

const fixed = (x: number, y: number, turn?: number): Place => ({ program }) => ({ x: numberAt(program, x), y: numberAt(program, y), turn: optional(program, turn) });

interface Scale {
    readonly across: '+x' | '-x' | '-z';
    readonly down: '+z' | '-z' | '-x';
    readonly shift: number;
    readonly x0?: readonly number[];
    readonly y0?: readonly number[];
    /** Two halves of a number added before the shift. */
    readonly down0?: readonly [upper: number, lower: number];
    readonly turn?: number;
}
const along = (axis: Scale['across'] | Scale['down'], { x, z }: Spot): number => (axis.endsWith('x') ? x : z) * (axis.startsWith('-') ? -METRE : METRE);
const toScale = ({ across, down, shift, x0 = [], y0 = [], down0, turn }: Scale): Place => spot => {
    const { program } = spot;
    const unit = 2 ** shiftAt(program, shift);
    /* spread-ok: two numbers */
    const before = down0 ? wideAt(program, ...down0) : 0;
    return {
        x: along(across, spot) / unit + sum(program, x0),
        y: (along(down, spot) + before) / unit + sum(program, y0),
        turn: optional(program, turn),
    };
};

interface BlockList {
    readonly address: number;
    /** Its first block each way, and how many. */
    readonly across: readonly [first: number, count: number];
    readonly down: readonly [first: number, count: number];
    /** The routine divides by multiplying: its number's two halves, then the shift. */
    readonly divisor: readonly [upper: number, lower: number, shift: number];
}
/** A block's middle from a list, an empty row being a block without a spot; the rest of the block to scale around it. */
const listed = ({ address, across, down, divisor }: BlockList, turned = false): Place => spot => {
    const { program } = spot;
    const [column, row] = [spot.across - across[0], spot.down - down[0]];
    if (column < 0 || column >= across[1] || row < 0 || row >= down[1]) return null;
    const at = address + 2 * (column * down[1] + row);
    const middle = { x: program.s8(at), y: program.s8(at + 1) };
    if (middle.x === 0 && middle.y === 0) return null;
    const [upper, lower, shift] = divisor;
    const unit = Math.round(2 ** (32 + shiftAt(program, shift)) / wideAt(program, upper, lower));
    const off = (metres: number, blockNumber: number): number => ((metres - (blockNumber + 0.5) * BLOCK_M) * METRE) / unit;
    const way = turned ? -1 : 1;
    return { x: middle.x + way * off(spot.x, spot.across), y: middle.y - way * off(spot.z, spot.down) };
};

const QUARTER = 0x80067c9c;
const HALF = 0x80068898;

const OLD_TOWN: Readonly<Record<number, readonly Rule[]>> = {
    1: [{ place: fixed(0x80067cb4, 0x80067cbc) }],
    2: [
        { when: block(0x80067c54), place: fixed(0x80067c90, 0x80067c94, QUARTER) },
        { when: block(0x80067c64), place: fixed(0x80067ca4, 0x80067cb0, HALF) },
        { when: block(0x80067c78), place: fixed(0x80067c84, 0x80067c8c) },
    ],
    9: [{ place: fixed(0x80067cc0, 0x80067cc4, 0x80067ccc) }],
    10: [
        {
            when: anyOf(
                ({ program, down }) => down < numberAt(program, 0x80067a6c),
                ({ program, across, down }) => {
                    const from = across + numberAt(program, 0x80067a80);
                    return down < numberAt(program, 0x80067a78) && from >= 0 && from < numberAt(program, 0x80067a84);
                },
            ),
            place: toScale({ across: '+x', down: '-z', shift: 0x80067aa8, x0: [0x80067ab0], y0: [0x80067acc] }),
        },
        { when: block(0x80067b04, 0x80067b74), place: fixed(0x80067bfc, 0x80067c04) },
        { when: anyOf(blocks(0x80067b1c, 0x80067b14), block(0x80067b24)), place: fixed(0x80067bcc, 0x80067bd4) },
        { when: block(0x80067b2c), place: fixed(0x80067bc0, 0x80067bc8) },
        { when: block(0x80067b40, 0x80067bac), place: fixed(0x80067c14, 0x80067c1c) },
        { when: block(0x80067b48), place: fixed(0x80067bd8, 0x80067be0) },
        { when: block(0x80067b5c, 0x80067b6c), place: fixed(0x80067bf0, 0x80067bf8) },
        { when: block(0x80067b88), place: fixed(0x80067c08, 0x80067c10) },
        { when: block(0x80067b98), place: fixed(0x80067be4, 0x80067bec) },
    ],
    11: [{ place: fixed(0x80067ca8, 0x80067cb0, HALF) }],
};

const CENTRAL_STREETS: readonly Rule[] = [
    { when: block(0x80068580), place: fixed(0x800685c8, 0x800685d0) },
    { when: block(0x80068570, 0x80068588), place: fixed(0x800685d4, 0x800685dc, HALF) },
    {
        when: blocks(0x8006859c, 0x800685a8),
        place: toScale({ across: '+x', down: '-z', shift: 0x80068604, x0: [0x80068608], down0: [0x8006860c, 0x80068614] }),
    },
    { when: block(0x800685b4), place: fixed(0x800685e0, 0x800685e8) },
    { place: toScale({ across: '+x', down: '-z', shift: 0x80068638, x0: [0x80068640] }) },
];
const CENTRAL: Readonly<Record<number, readonly Rule[]>> = {
    12: CENTRAL_STREETS,
    14: [
        { when: block(0x80068780), place: fixed(0x800687bc, 0x800687c4) },
        { when: block(0x80068790, 0x800687a4), place: fixed(0x800687b0, 0x800687b8) },
    ],
    23: [{ place: fixed(0x8006865c, 0x80068664) }],
    24: CENTRAL_STREETS,
    25: [
        { when: block(0x8006869c, 0x800686e4), place: fixed(0x8006871c, 0x80068724) },
        { when: block(0x800686ac, 0x800686f4), place: fixed(0x80068740, 0x80068748) },
        { when: block(0x800686bc, 0x800686d0), place: fixed(0x80068728, 0x80068730) },
        { when: block(0x80068708), place: fixed(0x80068734, 0x8006873c, QUARTER) },
    ],
    27: CENTRAL_STREETS,
};

const resortStreets = (x0: number[], y0: number[]): Place => toScale({ across: '+x', down: '-z', shift: 0x8006802c, x0, y0 });
const RESORT: Readonly<Record<number, readonly Rule[]>> = {
    30: [
        { when: anyOf(firstIn(0x80068074, -1), firstIn(0x80068124, -1)), place: resortStreets([0x80068040, 0x80068178], [0x80068058, 0x80068180]) },
        { place: resortStreets([0x80068040], [0x80068058]) },
    ],
    31: [
        { when: squareIn(0x800681b0, 0x80068200), place: fixed(0x80068224, 0x8006822c, QUARTER) },
        { when: firstIn(0x8006825c, 0), place: fixed(0x800682c8, 0x800682d0, QUARTER) },
    ],
    32: [
        { when: block(0x80068308), place: fixed(0x80068368, 0x80068370) },
        { when: block(0x80068318), place: fixed(0x8006835c, 0x80068364) },
        { when: block(0x8006832c), place: fixed(0x8006834c, 0x80068350, 0x80068358) },
        { when: block(0x80068334), place: fixed(0x80068340, 0x80068348) },
    ],
    33: [{ place: toScale({ across: '+x', down: '-z', shift: 0x800683a0, y0: [0x800683b0] }) }],
    34: [
        { when: squareIn(0x800683e0, 0x80068430), place: fixed(0x8006845c, 0x80068454) },
        { place: fixed(0x8006845c, 0x800683e8) },
    ],
    35: [
        { when: firstIn(0x8006849c, -1), place: fixed(0x80068474, 0x80068478) },
        { place: fixed(0x80068474, 0x80068478, QUARTER) },
    ],
};

const SCHOOL_BLOCKS: BlockList = { address: 0x800ae774, across: [-4, 8], down: [-2, 7], divisor: [0x80067d78, 0x80067d7c, 0x80067e04] };
const SCHOOL: readonly Rule[] = [
    {
        /* one block of the school is drawn the other way up */
        when: ({ program, across, down }) => across === numberAt(program, 0x80067cd0) && down === 0,
        place: spot => {
            const placed = listed(SCHOOL_BLOCKS, true)(spot);
            return placed && { ...placed, turn: numberAt(spot.program, 0x80067d2c) };
        },
    },
    { place: listed(SCHOOL_BLOCKS) },
];
const HOSPITAL: readonly Rule[] = [
    { place: listed({ address: 0x800ae7e4, across: [-1, 5], down: [-2, 6], divisor: [0x80067e38, 0x80067e3c, 0x80067edc] }) },
];
const HOSPITAL_CHANGED: readonly Rule[] = [
    { place: listed({ address: 0x800ae820, across: [-4, 8], down: [-4, 8], divisor: [0x80067f00, 0x80067f04, 0x80067f9c] }) },
];
const SEWERS: Readonly<Record<number, readonly Rule[]>> = {
    13: [{ place: toScale({ across: '-z', down: '-x', shift: 0x80068800, y0: [0x80068804], turn: 0x8006880c }) }],
    14: [{ place: toScale({ across: '-z', down: '-x', shift: 0x80068830, x0: [0x80068838], y0: [0x80068850], turn: 0x80068858 }) }],
    15: [{ place: toScale({ across: '-x', down: '+z', shift: 0x80068880, x0: [0x80068888], y0: [0x80068894], turn: HALF }) }],
};

/** The rules of a sheet, by what the routine's first jump table does with its number. */
function rulesFor(sheet: number, map: number): readonly Rule[] {
    if (sheet === 1) return OLD_TOWN[map] ?? [];
    if (sheet === 2 || sheet === 3) return CENTRAL[map] ?? [];
    if (sheet === 4) return RESORT[map] ?? [];
    if (sheet >= 5 && sheet <= 12) return SCHOOL;
    if (sheet >= 16 && sheet <= 19) return HOSPITAL;
    if (sheet >= 20 && sheet <= 23) return HOSPITAL_CHANGED;
    return SEWERS[sheet] ?? [];
}

const isOnSheet = ({ x, y }: Pick<ShArrow, 'x' | 'y'>): boolean => x >= 0 && x <= SH_SHEET_SIZE.width && y >= 0 && y <= SH_SHEET_SIZE.height;

/** The player's arrow on the sheet of the place he is in; null where the game has none, or it would be off the paper. */
export function shArrow(program: ShProgram, { sheet, map, x, z, headingDeg }: ShPlayerSpot): ShArrow | null {
    const spot: Spot = { program, x, z, across: blockOf(x), down: blockOf(z) };
    const placed = rulesFor(sheet, map).find(({ when }) => when === undefined || when(spot))?.place(spot);
    if (!placed) return null;
    const turned = headingDeg + ((placed.turn ?? 0) * FULL_CIRCLE_DEG) / TURN;
    const arrow = {
        x: (placed.x + SCREEN.width / 2) * SH_PIXEL.across,
        /* the picture has two rows for each of the screen's */
        y: (placed.y + SCREEN.height / 2) * 2 * SH_PIXEL.down,
        headingDeg: ((turned % FULL_CIRCLE_DEG) + FULL_CIRCLE_DEG) % FULL_CIRCLE_DEG,
    };
    return isOnSheet(arrow) ? arrow : null;
}
