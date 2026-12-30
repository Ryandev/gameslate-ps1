import { RE2_FLOOR_AT, RE2_FURNITURE, RE2_NOTHING, RE2_SQUARES, RE2_WALL, type Re2Plan } from './room-plan.js';

/*
 * The rooms of a page put side by side. In the game each is on its own, so two may lie a little over each other, or leave a crack between.
 */

export interface Re2PlacedPlan {
    /** The room's place in the page's row of pieces. */
    readonly piece: number;
    readonly plan: Re2Plan;
}

/** A crack up to twice this wide is wall. */
const CRACK = 2 * RE2_SQUARES;

interface PageGrid {
    readonly left: number;
    readonly top: number;
    readonly across: number;
    readonly down: number;
}
function gridOf(plans: readonly Re2Plan[]): PageGrid {
    const edges = plans.reduce(
        (all, p) => ({
            left: Math.min(all.left, p.x * RE2_SQUARES),
            top: Math.min(all.top, p.y * RE2_SQUARES),
            right: Math.max(all.right, p.x * RE2_SQUARES + p.across),
            bottom: Math.max(all.bottom, p.y * RE2_SQUARES + p.down),
        }),
        { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity },
    );
    /* room to grow by a crack on each side, and one more to be outside in */
    const [left, top] = [edges.left - 2 * CRACK, edges.top - 2 * CRACK];
    return { left, top, across: edges.right + 2 * CRACK - left, down: edges.bottom + 2 * CRACK - top };
}

/** Where a square of a room is on the page's grid. */
const onPage = ({ left, top, across }: PageGrid, plan: Re2Plan, square: number): number =>
    (plan.y * RE2_SQUARES - top + Math.floor(square / plan.across)) * across + plan.x * RE2_SQUARES - left + (square % plan.across);

/** Each square with a marked one within `CRACK` of it, across and down. */
function spread(on: Uint8Array, { across, down }: Pick<PageGrid, 'across' | 'down'>): Uint8Array {
    const rows = new Uint8Array(on.length);
    on.forEach((is, square) => {
        if (is === 0) return;
        const [x, row] = [square % across, square - (square % across)];
        rows.fill(1, row + Math.max(0, x - CRACK), row + Math.min(across, x + CRACK + 1));
    });
    const all = new Uint8Array(on.length);
    for (let x = 0; x < across; x++) {
        /* the last marked square of the column, from above and then from below */
        for (let y = 0, last = -Infinity; y < down; y++) {
            if (rows[y * across + x] === 1) last = y;
            if (y - last <= CRACK) all[y * across + x] = 1;
        }
        for (let y = down - 1, last = Infinity; y >= 0; y--) {
            if (rows[y * across + x] === 1) last = y;
            if (last - y <= CRACK) all[y * across + x] = 1;
        }
    }
    return all;
}

const isFloor = (square: number): boolean => square >= RE2_FLOOR_AT;

/** What two rooms both have is the smaller one's, and wall in the other; but one's furniture never takes another's floor. */
function partOverlaps(plans: readonly Re2Plan[], grid: PageGrid): void {
    const taken = new Uint8Array(grid.across * grid.down);
    const sizeOf = (plan: Re2Plan): number => plan.squares.reduce((sum, s) => sum + (isFloor(s) ? 1 : 0), 0);
    const smallFirst = [...plans].sort((a, b) => sizeOf(a) - sizeOf(b));
    for (const isTheirs of [isFloor, (square: number): boolean => square === RE2_FURNITURE]) {
        for (const plan of smallFirst) {
            plan.squares.forEach((is, square) => {
                if (!isTheirs(is)) return;
                const at = onPage(grid, plan, square);
                if (taken[at] === 1) plan.squares[square] = RE2_WALL;
                taken[at] = 1;
            });
        }
    }
}

/** A crack is what is closed when all the rooms grow by half of it and shrink again. */
function closeCracks(plans: readonly Re2Plan[], grid: PageGrid): void {
    const on = new Uint8Array(grid.across * grid.down);
    for (const plan of plans)
        plan.squares.forEach((is, square) => {
            if (is !== RE2_NOTHING) on[onPage(grid, plan, square)] = 1;
        });
    const outside = spread(spread(on, grid).map(is => 1 - is), grid);
    for (const plan of plans) {
        const near = spread(plan.squares.map(is => (is === RE2_NOTHING ? 0 : 1)), plan);
        plan.squares.forEach((is, square) => {
            if (is !== RE2_NOTHING || near[square] !== 1) return;
            const at = onPage(grid, plan, square);
            if (on[at] === 0 && outside[at] === 0) plan.squares[square] = RE2_WALL;
        });
    }
}

/** The plans as they lie on one page: no two rooms have the same spot, and no crack is left between their walls. */
export function re2Joined(placed: readonly Re2PlacedPlan[]): Re2PlacedPlan[] {
    const joined = placed.map(({ piece, plan }) => ({ piece, plan: { ...plan, squares: plan.squares.slice() } }));
    const plans = joined.map(p => p.plan);
    if (plans.length === 0) return joined;
    const grid = gridOf(plans);
    partOverlaps(plans, grid);
    closeCracks(plans, grid);
    return joined;
}
