import type { Vec3 } from './topdown.js';

/* For tests: the one camera a console's list of faces was drawn from, worked out from where each face is in the game's world and on the screen. */
export interface Seen {
    readonly corners: readonly Vec3[];
    readonly screen: ReadonlyArray<readonly [number, number]>;
}
/* a corner is drawn at a whole pixel */
const NEAR_PX = 2;

/** x of a x = b, by elimination. */
function solve(a: readonly (readonly number[])[], b: readonly number[]): number[] {
    const m = a.map((row, i) => [...row, b[i] ?? 0]);
    m.forEach((_, c) => {
        const p = m.reduce((best, row, r) => (r > c && Math.abs(row[c] ?? 0) > Math.abs(m[best]?.[c] ?? 0) ? r : best), c);
        [m[c], m[p]] = [m[p] ?? [], m[c] ?? []];
        const pivot = m[c] ?? [];
        m.forEach((row, r) => {
            if (r === c) return;
            const f = (row[c] ?? 0) / (pivot[c] ?? 0);
            pivot.forEach((v, k) => (row[k] = (row[k] ?? 0) - f * v));
        });
    });
    return m.map((row, i) => (row[b.length] ?? 0) / (row[i] ?? 0));
}

interface Pair {
    readonly at: Vec3;
    readonly on: readonly [number, number];
}
export type Camera = (at: Vec3) => readonly [number, number];

/** The one camera that puts these places on these pixels: eleven numbers, by least squares. */
function cameraOf(pairs: readonly Pair[], middle: Vec3): Camera {
    const near = (at: Vec3): Vec3 => [(at[0] - middle[0]) / 1000, (at[1] - middle[1]) / 1000, (at[2] - middle[2]) / 1000];
    const rows = pairs.flatMap(({ at, on: [u, v] }) => {
        const [x, y, z] = near(at);
        const [p, q] = [u / 100, v / 100];
        return [
            { row: [x, y, z, 1, 0, 0, 0, 0, -p * x, -p * y, -p * z], to: p },
            { row: [0, 0, 0, 0, x, y, z, 1, -q * x, -q * y, -q * z], to: q },
        ];
    });
    const eleven = Array.from({ length: 11 }, (_, i) => i);
    const of = (f: (r: { row: number[]; to: number }) => number): number => rows.reduce((sum, r) => sum + f(r), 0);
    const n = solve(eleven.map(i => eleven.map(j => of(r => (r.row[i] ?? 0) * (r.row[j] ?? 0)))), eleven.map(i => of(r => (r.row[i] ?? 0) * r.to)));
    return at => {
        const [x, y, z] = near(at);
        const row = (i: number): number => (n[i] ?? 0) * x + (n[i + 1] ?? 0) * y + (n[i + 2] ?? 0) * z;
        const w = row(8) + 1;
        return [(100 * (row(0) + (n[3] ?? 0))) / w, (100 * (row(4) + (n[7] ?? 0))) / w];
    };
}

/** The camera most of the faces agree on, and those: tried from three faces at a time, the same ones each run. */
export function agreedCamera(seen: readonly Seen[], middle: Vec3): { camera: Camera; agree: Seen[] } {
    const pairsOf = (list: readonly Seen[]): Pair[] => list.flatMap(s => s.screen.map((on, i) => ({ at: s.corners[i] ?? middle, on })));
    const agreeing = (camera: Camera): Seen[] =>
        seen.filter(s => pairsOf([s]).every(({ at, on }) => { const [u, v] = camera(at); return Math.hypot(u - on[0], v - on[1]) < NEAR_PX; }));
    let seed = 1;
    const pick = (): Seen[] => seen.slice((seed = (seed * 48271) % 2147483647) % seen.length).slice(0, 1);
    let agree: Seen[] = [];
    for (let t = 0; t < 2000; t++) {
        const found = agreeing(cameraOf(pairsOf([...pick(), ...pick(), ...pick()]), middle));
        if (found.length > agree.length) agree = found;
    }
    for (let t = 0; t < 4; t++) agree = agreeing(cameraOf(pairsOf(agree), middle));
    return { camera: cameraOf(pairsOf(agree), middle), agree };
}
