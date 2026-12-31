import { guard, type Bytes } from '@mabelguide/sdk';
import type { Vec3 } from '../topdown.js';

/*
 * One level of the game: its faces, on both sides of the world, and the gates to the levels beside it. The game keeps
 * one set of faces and moves some of their corners when Raziel shifts, so each side is that set with its corners there.
 */
export type SrRealm = 'material' | 'spectral';
export interface SrFace {
    readonly corners: readonly [Vec3, Vec3, Vec3];
    readonly isWater: boolean;
}
export interface SrGate {
    /** The level it leads to, and the number of the gate it comes out of there. */
    readonly to: string;
    readonly toGate: number;
    readonly gate: number;
    readonly corner: Vec3;
    /** How far it is across, up and down, and through. */
    readonly size: Vec3;
}
export interface SrLevel {
    readonly name: string;
    readonly id: number;
    readonly gates: readonly SrGate[];
    readonly faces: (realm: SrRealm) => SrFace[];
}

const HEAD = { terrain: 0, name: 0x98, id: 0xf8 } as const;
const TERRAIN = { corners: 0x10, faces: 0x14, cornerList: 0x1c, faceList: 0x20, gates: 0x30, moved: 0x3c, trees: 0x44, treeList: 0x48 } as const;
const [CORNER_BYTES, FACE_BYTES, MOVED_BYTES, TREE_BYTES, LEAF_BYTES, GATE_BYTES] = [12, 12, 14, 0x24, 0x30, 0x5c];
const TREE = { leaves: 4, end: 8, flags: 0x12, id: 0x1a } as const;
/** A tree nothing is stopped by: only seen, or gone until the story changes it. */
const NO_COLLISION = 2;
/** The tree of the places where something happens, which isn't there to be stood on. */
const SIGNALS = -1;
const FACE = { gate: 0x40, water: 8 } as const;
const NAME_BYTES = 16;
const MOST_GATES = 40;

function textAt(bytes: Bytes, at: number): string {
    let text = '';
    for (let i = 0; i < NAME_BYTES; i++) {
        const code = bytes.readUInt8(at + i);
        if (code === 0) break;
        text += String.fromCharCode(code);
    }
    return text;
}
const vec = (bytes: Bytes, at: number): Vec3 => [bytes.readInt16LE(at), bytes.readInt16LE(at + 2), bytes.readInt16LE(at + 4)];

function gatesOf(bytes: Bytes, at: number): SrGate[] {
    const count = bytes.readUInt32LE(at);
    guard(count <= MOST_GATES, () => `a level with ${count} gates`);
    return Array.from({ length: count }, (_, i) => at + 4 + i * GATE_BYTES).map(from => {
        const [to = '', toGate = '0'] = textAt(bytes, from).split(',');
        const [least, most] = [vec(bytes, from + 0x18), vec(bytes, from + 0x20)];
        return { to: to.toLowerCase(), toGate: Number(toGate), gate: bytes.readInt32LE(from + 0x10), corner: least, size: [most[0] - least[0], most[1] - least[1], most[2] - least[2]] };
    });
}

export function readSrLevel(bytes: Bytes): SrLevel {
    const terrain = bytes.readUInt32LE(HEAD.terrain);
    const of = (field: number): number => bytes.readUInt32LE(terrain + field);
    const [cornerCount, cornerList, faceList, faceCount] = [of(TERRAIN.corners), of(TERRAIN.cornerList), of(TERRAIN.faceList), of(TERRAIN.faces)];
    const name = textAt(bytes, bytes.readUInt32LE(HEAD.name)).toLowerCase();

    const cornersIn = (realm: SrRealm): Vec3[] => {
        const corners = Array.from({ length: cornerCount }, (_, i) => vec(bytes, cornerList + i * CORNER_BYTES));
        if (realm === 'material') return corners;
        /* each says which corner, where it is on this side, and how far away on the other */
        for (let at = of(TERRAIN.moved); bytes.readInt16LE(at + 6) >= 0; at += MOVED_BYTES) {
            const [by, from] = [vec(bytes, at), vec(bytes, at + 8)];
            corners[bytes.readInt16LE(at + 6)] = [from[0] + by[0], from[1] + by[1], from[2] + by[2]];
        }
        return corners;
    };

    /** The faces something can stand on or swim in: by the trees the game looks for them in. */
    const solid = (): number[] => {
        const found = new Set<number>();
        for (let t = 0; t < of(TERRAIN.trees); t++) {
            const tree = of(TERRAIN.treeList) + t * TREE_BYTES;
            if (bytes.readInt16LE(tree + TREE.id) === SIGNALS || (bytes.readUInt16LE(tree + TREE.flags) & NO_COLLISION) !== 0) continue;
            for (let leaf = bytes.readUInt32LE(tree + TREE.leaves); leaf < bytes.readUInt32LE(tree + TREE.end); leaf += LEAF_BYTES) {
                const from = bytes.readUInt32LE(leaf + 8);
                for (let i = 0; i < bytes.readUInt16LE(leaf + 0xc); i++) found.add(from + i * FACE_BYTES);
            }
        }
        return [...found];
    };

    return {
        name,
        id: bytes.readInt32LE(HEAD.id),
        gates: gatesOf(bytes, of(TERRAIN.gates)),
        faces: realm => {
            const corners = cornersIn(realm);
            const corner = (at: number): Vec3 => {
                const found = corners[bytes.readUInt16LE(at)];
                guard(found !== undefined, () => `${name}: a face has a corner that isn’t there`);
                return found;
            };
            return solid().flatMap((at): SrFace[] => {
                guard(at >= faceList && at < faceList + faceCount * FACE_BYTES, () => `${name}: a face outside its list`);
                const kind = bytes.readUInt8(at + 6);
                return (kind & FACE.gate) !== 0 ? [] : [{ corners: [corner(at), corner(at + 2), corner(at + 4)], isWater: (kind & FACE.water) !== 0 }];
            });
        },
    };
}
