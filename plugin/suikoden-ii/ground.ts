import type { SuikodenGround, Spot } from '../suikoden/ground.js';
import { TILE_PIXELS, type Suikoden2Ground } from './area.js';

/*
 * Where one can walk, by the game's own rule: whoever walks has a foot to each side of their spot, half a tile up,
 * and nothing may be in the way of either: not the layer they walk on, one under it, nor a thing that stands there.
 */
const HALVES = 2;
const BLOCKED = 1;

/** Every half of a tile that is in the way. */
export function blockedCells(ground: Suikoden2Ground): Uint8Array {
    const [width, height] = [ground.width * HALVES, ground.height * HALVES];
    const blocked = new Uint8Array(width * height);
    for (let number = ground.walkedOn; number < ground.layerCount; number++) {
        const layer = ground.layer(number);
        if (layer.mode !== 0) continue;
        for (let y = 0; y < Math.min(height, layer.height * HALVES); y++) for (let x = 0; x < Math.min(width, layer.width * HALVES); x++) {
            if ((ground.markOf(layer.tiles[(y >> 1) * layer.width + (x >> 1)] ?? 0, x & 1, y & 1) & BLOCKED) !== 0) blocked[y * width + x] = 1;
        }
    }
    for (const thing of ground.things()) {
        const block = thing.layer === ground.walkedOn ? ground.block(thing.kind) : null;
        if (block === null) continue;
        const [left, bottom] = [thing.x * HALVES / TILE_PIXELS, thing.y * HALVES / TILE_PIXELS];
        for (const [i, cell] of block.cells.entries()) {
            const [x, y] = [left + (i % block.width), bottom - 1 - Math.floor(i / block.width)];
            if (cell === 1 && x >= 0 && x < width && y >= 0 && y < height) blocked[y * width + x] = 1;
        }
    }
    return blocked;
}

export const canStandOn = (blocked: Uint8Array, width: number, height: number, { x, y }: Spot): boolean =>
    x > 0 && y > 0 && x < width && y <= height && blocked[(y - 1) * width + x - 1] === 0 && blocked[(y - 1) * width + x] === 0;

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/**
 * The floor that can be come to from `starts`: where the party arrives, and where something happens. Ground nothing
 * leads to is left out; a screen that says nothing of where one starts has all of it.
 */
export function floorFrom(blocked: Uint8Array, width: number, height: number, starts: readonly Spot[]): SuikodenGround {
    const canStand = (x: number, y: number): boolean => canStandOn(blocked, width, height, { x, y });
    const seen = new Uint8Array((width + 1) * (height + 1));
    const queue: number[] = [];
    const visit = (x: number, y: number): boolean => {
        if (!canStand(x, y)) return false;
        const at = y * (width + 1) + x;
        if (seen[at] === 0) {
            seen[at] = 1;
            queue.push(at);
        }
        return true;
    };
    const flood = (): void => {
        for (let at = queue.pop(); at !== undefined; at = queue.pop()) for (const [dx, dy] of STEPS) visit((at % (width + 1)) + dx, Math.floor(at / (width + 1)) + dy);
    };
    /* a door's own spot can be in the wall: what is beside it counts */
    for (const { x, y } of starts) if (!visit(x, y)) for (const [dx, dy] of STEPS) for (const far of [1, 2]) visit(x + far * dx, y + far * dy);
    flood();
    if (!seen.includes(1)) for (let y = 1; y <= height; y++) for (let x = 1; x < width; x++) visit(x, y);
    const floor = new Uint8Array(width * height);
    for (let y = 1; y <= height; y++) for (let x = 1; x < width; x++) if (seen[y * (width + 1) + x] === 1) floor.fill(1, (y - 1) * width + x - 1, (y - 1) * width + x + 1);
    return { width, height, floor };
}

export const readSuikoden2Ground = (ground: Suikoden2Ground, starts: readonly Spot[]): SuikodenGround =>
    floorFrom(blockedCells(ground), ground.width * HALVES, ground.height * HALVES, starts);
