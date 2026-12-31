import { guard, guardNotNull } from '@mabelguide/sdk';
import type { Vec3 } from '../topdown.js';
import type { SrGate, SrLevel } from './level.js';

/*
 * Each level counts from a middle of its own. The game puts the one beside it where the two halves of their gate meet, and
 * so does this, from the first level on.
 */
/** How far two ways round to one level may differ and still be the same spot, in the game's units: Raziel is some 400 tall. */
const GIVE = 24;
/** The two halves of a gate are one opening, but for rounding. */
const HALF_GIVE = 2;

export interface SrPlaced {
    readonly level: SrLevel;
    readonly at: Vec3;
}
export interface SrLayout {
    readonly placed: readonly SrPlaced[];
    /**
     * Gates that don't meet on the page. The game only ever lays out the levels next to him, so its world needn't close:
     * a way round can come back somewhere else. A level stays where the fewest gates put it.
     */
    readonly seams: readonly string[];
}

const near = (a: Vec3, b: Vec3, give: number): boolean => Math.abs(a[0] - b[0]) <= give && Math.abs(a[1] - b[1]) <= give && Math.abs(a[2] - b[2]) <= give;

/** The level beside one, and the gate it is come into by; null when it isn't in this place. */
function besideOf(from: SrLevel, { to, toGate, size }: SrGate, byName: ReadonlyMap<string, SrLevel>): { level: SrLevel; gate: SrGate } | null {
    const level = byName.get(to);
    if (level === undefined) return null;
    const gate = level.gates.find(g => g.gate === toGate);
    guardNotNull(gate, () => `${to} has no gate ${toGate}, which ${from.name} leads to`);
    guard(near(gate.size, size, HALF_GIVE), () => `the gate between ${from.name} and ${to} has two sizes`);
    return { level, gate };
}

/** One gate on the disc is less than nothing wide: no opening, and nothing leads back by it. */
const isOpening = ({ size }: SrGate): boolean => size.every(n => n >= 0);

export function layOutSrLevels(levels: readonly SrLevel[]): SrLayout {
    const byName = new Map(levels.map(l => [l.name, l]));
    const [first] = levels;
    guardNotNull(first, 'a place without levels');
    const placed = new Map<string, SrPlaced>([[first.name, { level: first, at: [0, 0, 0] }]]);
    const seams = new Set<string>();
    /* a map's own order: those put in while it runs come up in turn */
    for (const { level, at } of placed.values())
        for (const way of level.gates) {
            const beside = isOpening(way) ? besideOf(level, way, byName) : null;
            if (beside === null) continue;
            const [here, there] = [way.corner, beside.gate.corner];
            const spot: Vec3 = [at[0] + here[0] - there[0], at[1] + here[1] - there[1], at[2] + here[2] - there[2]];
            const already = placed.get(way.to);
            if (already === undefined) placed.set(way.to, { level: beside.level, at: spot });
            else if (!near(already.at, spot, GIVE)) seams.add([level.name, way.to].sort().join(' '));
        }
    const missing = levels.filter(l => !placed.has(l.name)).map(l => l.name);
    guard(missing.length === 0, () => `no gate leads to ${missing.join(', ')}`);
    return { placed: [...placed.values()], seams: [...seams] };
}
