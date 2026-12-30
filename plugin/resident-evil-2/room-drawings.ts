import { append, guard, type FloorplanDrawingOutput } from '@gameslate/sdk';
import { outlinesOf } from './grid-paths.js';
import { RE2_LOOKS, type Re2Look } from './map-rules.js';
import { re2CellsOf, type Re2Cut } from './places.js';
import { re2Joined, type Re2PlacedPlan } from './room-joins.js';
import { RE2_FLOOR_AT, RE2_FURNITURE, RE2_NOTHING, RE2_SQUARES, RE2_WALL, re2PlanOf, type Re2Plan, type Re2RealRoom } from './room-plan.js';
import { re2FloorDotsIn, type Re2FloorDot } from './set-out.js';
import type { Re2Floors } from './sheets.js';

/*
 * A page of rooms as they are, as a drawing. Every look a room can have is a cell, as on the game's own page (`drawings.ts`). A room's
 * floor, walls and furniture are shapes of their own, and their colours are all in `INKS`.
 */

interface Inks {
    readonly floor: string;
    /** Floor a storey up from the room's lowest. */
    readonly raised: string;
    readonly furniture: string;
    readonly wall: string;
    readonly edge: string;
    readonly door: string;
    readonly steps: string;
}
const DOORS = { door: '#e8c65a' } as const;
const INKS: Readonly<Record<'outline' | 'been' | 'here', Inks>> = {
    outline: { ...DOORS, floor: '#161d29', raised: '#1a2331', furniture: '#121822', wall: '#2c3646', edge: '#46546a', steps: '#46546a' },
    been: { ...DOORS, floor: '#1f3a5c', raised: '#2a4c76', furniture: '#152639', wall: '#4d6480', edge: '#9dbbdc', steps: '#9dbbdc' },
    here: { ...DOORS, floor: '#2f5f8f', raised: '#3b75ad', furniture: '#1d3a57', wall: '#7f9dbd', edge: '#e3f0ff', steps: '#e3f0ff' },
};
function inksOf(look: Re2Look): Inks {
    if (look === RE2_LOOKS.here || look === RE2_LOOKS.changedHere || look === RE2_LOOKS.otherHalfHere) return INKS.here;
    return look === RE2_LOOKS.outline || look === RE2_LOOKS.changedOutline ? INKS.outline : INKS.been;
}

/** How far apart steps are drawn, in pixels of the page. */
const STEP_APART = 2;
const EDGE = { stroke: 1.4, steps: 2.4 } as const;

interface Drawn {
    readonly piece: number;
    readonly part: keyof Inks;
    readonly path: string;
    readonly isLine: boolean;
}

const round = (n: number): number => Math.round(n * 100) / 100;

/** Lines across the steps, over their shorter way. */
function stepLines({ steps }: Re2Plan, at: (x: number, y: number) => string): string {
    const apart = STEP_APART * RE2_SQUARES;
    return steps.map(({ x, y, width, height }) => {
        const isAcross = width >= height;
        const count = Math.max(2, Math.floor((isAcross ? width : height) / apart));
        return Array.from({ length: count }, (_, i) => {
            const along = ((i + 0.5) / count) * (isAcross ? width : height);
            return isAcross ? `M${at(x + along, y)}L${at(x + along, y + height)}` : `M${at(x, y + along)}L${at(x + width, y + along)}`;
        }).join('');
    }).join('');
}

function partsOf({ piece, plan }: Re2PlacedPlan, cut: Re2Cut): Drawn[] {
    const at = (x: number, y: number): string => `${round(plan.x - cut.x + x / RE2_SQUARES)} ${round(plan.y - cut.y + y / RE2_SQUARES)}`;
    const squareAt = (x: number, y: number): number => (x < 0 || y < 0 || x >= plan.across || y >= plan.down ? RE2_NOTHING : (plan.squares[y * plan.across + x] ?? RE2_NOTHING));
    const pathOf = (isIn: (square: number) => boolean): string =>
        outlinesOf(plan, (x, y) => isIn(squareAt(x, y))).map(loop => `M${loop.map(p => at(p.x, p.y)).join('L')}Z`).join('');
    const lowest = plan.squares.reduce((low, s) => (s >= RE2_FLOOR_AT && s < low ? s : low), Infinity);
    const parts: Drawn[] = [
        { piece, part: 'wall', isLine: false, path: pathOf(s => s !== RE2_NOTHING) },
        { piece, part: 'floor', isLine: false, path: pathOf(s => s === lowest) },
        { piece, part: 'raised', isLine: false, path: pathOf(s => s > lowest) },
        { piece, part: 'furniture', isLine: false, path: pathOf(s => s === RE2_FURNITURE) },
        { piece, part: 'edge', isLine: true, path: pathOf(s => s > RE2_WALL) },
        { piece, part: 'steps', isLine: true, path: stepLines(plan, at) },
        ...plan.doorways.map((d): Drawn => ({
            piece,
            part: 'door',
            isLine: false,
            path: `M${at(d.x, d.y)}L${at(d.x + d.width, d.y)}L${at(d.x + d.width, d.y + d.height)}L${at(d.x, d.y + d.height)}Z`,
        })),
    ];
    return parts.filter(p => p.path !== '');
}

/** Each piece's room; the first the disc has, where two share a piece. */
export function re2PlacedOn(rooms: readonly Re2RealRoom[], floors: Re2Floors): Re2PlacedPlan[] {
    const placed: Re2PlacedPlan[] = [];
    for (const room of rooms) {
        const plan = placed.some(p => p.piece === room.page.piece) ? null : re2PlanOf(room, floors);
        if (plan) placed.push({ piece: room.page.piece, plan });
    }
    return re2Joined(placed);
}

/** The dots of the page that are floor in a room, for its pins. */
export function re2RealDots(plan: Re2Plan): Re2FloorDot[] {
    const box = { x: plan.x, y: plan.y, width: plan.across / RE2_SQUARES, height: plan.down / RE2_SQUARES };
    const middle = RE2_SQUARES / 2;
    return re2FloorDotsIn(box, (x, y) => {
        const [sx, sy] = [(x - plan.x) * RE2_SQUARES + middle, (y - plan.y) * RE2_SQUARES + middle];
        return sx >= 0 && sy >= 0 && sx < plan.across && sy < plan.down && (plan.squares[sy * plan.across + sx] ?? 0) >= RE2_FLOOR_AT;
    });
}

const ORDER: readonly (keyof Inks)[] = ['wall', 'floor', 'raised', 'furniture', 'edge', 'steps', 'door'];

export function re2RealDrawing(floor: number, plans: readonly Re2PlacedPlan[], cut: Re2Cut): FloorplanDrawingOutput {
    const parts = plans.flatMap(p => partsOf(p, cut));
    guard(parts.length > 0, () => `no room of page ${floor} has a floor`);
    const layers: FloorplanDrawingOutput['layers'][number][] = [];
    for (const part of ORDER) {
        for (const inks of Object.values(INKS)) {
            const on = parts.filter(p => p.part === part).flatMap(p => re2CellsOf(floor, p.piece).filter(c => inksOf(c.drawn.look) === inks).map(c => ({ ...p, cell: c.id })));
            const [first] = on;
            if (!first) continue;
            const paths = { paths: on.map(p => p.path), cells: on.map(p => p.cell) };
            append(layers, [first.isLine ? { ...paths, stroke: inks[part], strokeWidth: part === 'steps' ? EDGE.steps : EDGE.stroke } : { ...paths, fill: inks[part], fillRule: 'evenodd' as const }]);
        }
    }
    return { width: cut.width, height: cut.height, layers };
}
