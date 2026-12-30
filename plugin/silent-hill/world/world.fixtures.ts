/*
 * A square of the game's world and a file of pieces, made up in the shape the disc has them. Every number is written
 * out here, not taken from the code under test, so that a wrong one there is seen.
 */
type Three = readonly [number, number, number];
type Four = readonly [number, number, number, number];

export interface MadeFace {
    readonly corners: Four;
    readonly uv?: readonly (readonly [u: number, v: number])[];
    /** Which of the file's pictures; none for a face without. */
    readonly material?: number;
    readonly palette?: number;
    readonly seeThrough?: boolean;
}
export interface MadePart {
    /** As the file has them: 256 to a metre, y down. */
    readonly corners: readonly Three[];
    readonly faces: readonly MadeFace[];
}
export interface MadePieces {
    readonly materials?: readonly string[];
    readonly models?: Readonly<Record<string, readonly MadePart[]>>;
}
export interface MadePlaced {
    readonly name: string;
    readonly shared?: boolean;
    readonly turn?: readonly number[];
    readonly move?: Three;
}
export interface MadeBlock extends MadePieces {
    readonly placed?: readonly MadePlaced[];
    readonly points?: readonly Three[];
    readonly floors?: readonly { readonly at: Three; readonly slope?: readonly [number, number] }[];
    readonly edges?: readonly (readonly [from: number, to: number, side: number, other: number])[];
}

const u8 = (n: number): number[] => [n & 0xff];
const u16 = (n: number): number[] => [n & 0xff, (n >> 8) & 0xff];
const u32 = (n: number): number[] => [...u16(n & 0xffff), ...u16((n >>> 16) & 0xffff)];
const name8 = (name: string): number[] => Array.from({ length: 8 }, (_, i) => (i < name.length ? name.charCodeAt(i) : 0));

/** Bytes put after one another, each list told where it went. */
function writer(head: number) {
    const out: number[] = Array.from({ length: head }, () => 0);
    const put = (at: number, bytes: readonly number[]): void => { bytes.forEach((b, i) => { out[at + i] = b; }); };
    const add = (bytes: readonly number[]): number => {
        while (out.length % 4 !== 0) out.push(0);
        const at = out.length;
        for (const b of bytes) out.push(b);
        return at;
    };
    return { put, add, bytes: () => Uint8Array.from(out) };
}

const faceBytes = ({ corners, uv = [[0, 0], [8, 0], [0, 8], [8, 8]], material, palette = 0, seeThrough = false }: MadeFace): number[] => {
    const at = (i: number): number[] => [...u8(uv[i]?.[0] ?? 0), ...u8(uv[i]?.[1] ?? 0)];
    const paint = (material ?? 0x7f) | (seeThrough ? 0x80 : 0);
    /* the six low bits beside the palette's row are set, as is the byte before the material, so a wrong shift shows */
    return [...at(0), ...u16((palette << 6) | 0x3f), ...at(1), 0xff, paint, ...at(2), ...at(3), ...corners, 0, 0, 0, 0];
};

export function madeUpPieces({ materials = [], models = {} }: MadePieces): Uint8Array {
    const file = writer(20);
    const all = Object.entries(models).map(([name, parts]) => {
        const rows = parts.flatMap(({ corners, faces }) => [
            faces.length, corners.length, 0, 0,
            ...u32(file.add(faces.flatMap(faceBytes))),
            ...u32(file.add(corners.flatMap(([x, y]) => [...u16(x), ...u16(y)]))),
            ...u32(file.add(corners.flatMap(([, , z]) => u16(z)))),
            ...u32(0), ...u32(0),
        ]);
        return [...name8(name), parts.length, 0, 0, 0, ...u32(file.add(rows))];
    });
    file.put(0, [0x30, 6, 0, materials.length, ...u32(file.add(materials.flatMap(m => [...name8(m), ...Array.from({ length: 16 }, () => 0xff)]))), all.length, 0, 0, 0, ...u32(file.add(all.flat()))]);
    return file.bytes();
}

export function madeUpBlock({ placed = [], points = [], floors = [], edges = [], ...pieces }: MadeBlock): Uint8Array {
    const file = writer(0x54 + 24);
    const names = [...new Set(placed.map(p => `${p.shared ? 1 : 0}${p.name}`))];
    const list = file.add(placed.flatMap(({ name, shared, turn = [4096, 0, 0, 0, 4096, 0, 0, 0, 4096], move = [0, 0, 0] }) => [
        ...u32(names.indexOf(`${shared ? 1 : 0}${name}`)), ...turn.flatMap(u16), 0, 0, ...move.flatMap(u32),
    ]));
    const groups = file.add([placed.length, 0, 0, 0, ...u32(0), ...u32(0), ...u32(list), ...u32(0), ...u32(0)]);
    const known = file.add(names.flatMap(n => [...u32(Number(n[0])), ...name8(n.slice(1)), ...u32(0)]));
    const from = 0x54;
    const ground = [
        file.add(points.flatMap(p => p.flatMap(u16))) - from,
        file.add(floors.flatMap(({ at, slope = [0, 0] }) => [...at.flatMap(u16), 0xff, 0xff, ...slope.flatMap(u16)])) - from,
        file.add(edges.flatMap(([a, b, side, other]) => [0xff, 0xff, 0xff, 0xff, 0xff, 0xff, a, b, side, other])) - from,
    ];
    const own = file.add([...madeUpPieces(pieces)]);
    file.put(0, [0x14, 0, 0, 0, ...u32(own), names.length, 1]);
    file.put(0x14, [...u32(known), ...u32(groups)]);
    file.put(from + 8, [points.length, floors.length, edges.length, 0, ...ground.flatMap(u32)]);
    return file.bytes();
}

/** A flat room: a floor in metres from the square's corner, walled all round. */
export const room = (left: number, near: number, right: number, far: number, down = 0): Pick<MadeBlock, 'points' | 'floors' | 'edges'> => ({
    points: [[left, down, near], [right, down, near], [right, down, far], [left, down, far]].map(([x = 0, y = 0, z = 0]): Three => [x * 256, y * 256, z * 256]),
    floors: [{ at: [left * 256, down * 256, near * 256] }],
    /* on the disc the floor named first is always on a line's right (`world.disc.test.ts`) */
    edges: [[0, 1, 255, 0], [1, 2, 255, 0], [2, 3, 255, 0], [3, 0, 255, 0]],
});
