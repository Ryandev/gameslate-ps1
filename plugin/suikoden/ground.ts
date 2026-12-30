/*! Derived from opensuiko (MIT, Copyright (c) 2026 菊花男) */
import type { SuikodenLook, SuikodenSection, SuikodenThing } from './area.js';

/*
 * Where one can walk, by the game's own rule: whoever walks takes up two halves of a tile each way, and each of the
 * four is asked of the ground and of the things on it. A thing can stand in the way, or be walked on over ground
 * that couldn't be: a bridge, a stair.
 */
interface Standing extends SuikodenThing {
    readonly look: SuikodenLook;
}

/** What the things say of the four halves: a bit each for in the way, walked on, and there at all. */
interface Under {
    readonly blocked: number;
    readonly walkedOn: number;
    readonly covered: number;
    /** What is walked on, when nothing of it is in the way. */
    readonly surface: Standing | null;
}

const NOTHING: Under = { blocked: 0, walkedOn: 0, covered: 0, surface: null };
const CORNERS = [{ bit: 1, dx: 0, dy: 0 }, { bit: 2, dx: 1, dy: 0 }, { bit: 4, dx: 0, dy: 1 }, { bit: 8, dx: 1, dy: 1 }] as const;

function underAt(things: readonly Standing[], x: number, y: number, level: number): Under {
    let under = NOTHING;
    for (const thing of things) {
        const [left, top] = [x - thing.x, y - thing.y];
        const { width, height, mask } = thing.look;
        if (thing.order < 2 || (thing.level !== level && thing.level !== level + 1)) continue;
        if (left < -1 || left >= width || top < -1 || top >= height || under.blocked !== 0 || under.walkedOn !== 0) continue;
        let [blocked, walkedOn, covered] = [0, 0, 0];
        for (const { bit, dx, dy } of CORNERS) {
            const [cx, cy] = [left + dx, top + dy];
            if (cx < 0 || cy < 0 || cx >= width || cy >= height) continue;
            const value = mask[cy * width + cx] ?? 0;
            covered |= bit;
            if ((value & 1) !== 0) blocked |= bit;
            if ((value & 2) !== 0) walkedOn |= bit;
        }
        under = { blocked, walkedOn, covered, surface: blocked === 0 ? thing : null };
    }
    return under;
}

function isInTheWay(terrain: number, { blocked, walkedOn, covered, surface }: Under, level: number): boolean {
    const bare = terrain & ~covered;
    if (level !== 0) return ((surface ? blocked & covered : blocked) | bare) !== 0;
    return surface !== null && (walkedOn & ~blocked) !== 0 ? (blocked | bare) !== 0 : ((blocked & ~walkedOn) | terrain) !== 0;
}

const levelAfter = ({ blocked, walkedOn, covered, surface }: Under, level: number): number => {
    if (surface) return walkedOn !== 0 ? surface.level : level;
    return blocked === 0 && walkedOn === 0 && covered === 0 ? 0 : level;
};

/** The ground of one screen, in halves of a tile. */
export interface SuikodenGround {
    readonly width: number;
    readonly height: number;
    /** 1 for each half that somebody walking can have under them. */
    readonly floor: Uint8Array;
}

export interface Spot {
    readonly x: number;
    readonly y: number;
}

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/**
 * The floor that can be come to from `starts`: where the party arrives, and where something happens. Ground nothing
 * leads to (behind a wall, off the edge) is left out; a screen that says nothing of where one starts has all of it.
 */
export function readSuikodenGround(section: SuikodenSection, starts: readonly Spot[]): SuikodenGround {
    const [width, height] = [section.width * 2, section.height * 2];
    const tiles = section.tiles('ground') ?? new Uint16Array();
    const solid = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) solid[y * width + x] = section.isSolid(tiles[(y >> 1) * section.width + (x >> 1)] ?? 0, x, y) ? 1 : 0;
    const things = section.things().map((thing): Standing => ({ ...thing, look: section.look(thing.kind) }));
    const terrainAt = (x: number, y: number): number => CORNERS.reduce((sum, { bit, dx, dy }) => (solid[(y + dy) * width + x + dx] === 1 ? sum | bit : sum), 0);
    const seen = new Map<number, Set<number>>();
    const asked = new Map<number, number | null>();
    /** The level somebody who steps here is on then; null when something is in the way. */
    const stepTo = (x: number, y: number, level: number): number | null => {
        const key = (y * width + x) * 256 + level;
        const known = asked.get(key);
        if (known !== undefined) return known;
        const under = underAt(things, x, y, level);
        const after = isInTheWay(terrainAt(x, y), under, level) ? null : levelAfter(under, level);
        asked.set(key, after);
        return after;
    };
    const queue: { x: number; y: number; level: number }[] = [];
    const visit = (x: number, y: number, level: number): boolean => {
        if (x < 0 || y < 0 || x >= width - 1 || y >= height - 1) return false;
        const after = stepTo(x, y, level);
        if (after === null) return false;
        const cell = y * width + x;
        const levels = seen.get(cell) ?? new Set();
        if (!levels.has(after)) {
            seen.set(cell, levels.add(after));
            queue.push({ x, y, level: after });
        }
        return true;
    };
    const flood = (): void => {
        for (let from = queue.pop(); from; from = queue.pop()) for (const [dx, dy] of STEPS) visit(from.x + dx, from.y + dy, from.level);
    };
    /* a door's own spot can be in the wall: what is beside it counts */
    for (const { x, y } of starts) if (!visit(x, y, 0)) for (const [dx, dy] of STEPS) for (const far of [1, 2]) visit(x + far * dx, y + far * dy, 0);
    flood();
    if (seen.size === 0) for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) visit(x, y, 0);
    flood();
    const floor = new Uint8Array(width * height);
    for (const cell of seen.keys()) for (const { dx, dy } of CORNERS) floor[cell + dy * width + dx] = 1;
    return { width, height, floor };
}
