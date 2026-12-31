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
/** A corner of a face as it is drawn: where, the dot of its picture, and the light on it, 128 for as the picture is. */
export interface SrLitCorner {
    readonly at: Vec3;
    readonly dot: readonly [across: number, down: number];
    readonly light: Vec3;
}
export interface SrDrawnFace {
    readonly corners: readonly [SrLitCorner, SrLitCorner, SrLitCorner];
    /** Which page of the level's pictures it wears, and with which colours, as the console is told them. */
    readonly page: number;
    readonly palette: number;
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
/** Something the level puts in the world: what the game calls it, its own number, and where it is. */
export interface SrThing {
    readonly name: string;
    readonly number: number;
    readonly at: Vec3;
}
export interface SrLevel {
    readonly name: string;
    readonly id: number;
    readonly gates: readonly SrGate[];
    readonly things: readonly SrThing[];
    readonly faces: (realm: SrRealm) => SrFace[];
    /** What is seen of it, solid or not. */
    readonly drawn: (realm: SrRealm) => SrDrawnFace[];
}

const HEAD = { terrain: 0, thingCount: 0x78, things: 0x7c, name: 0x98, id: 0xf8 } as const;
const TERRAIN = { corners: 0x10, faces: 0x14, cornerList: 0x1c, faceList: 0x20, gates: 0x30, pictures: 0x34, moved: 0x3c, lights: 0x40, trees: 0x44, treeList: 0x48 } as const;
const [CORNER_BYTES, FACE_BYTES, MOVED_BYTES, TREE_BYTES, LEAF_BYTES, GATE_BYTES] = [12, 12, 14, 0x24, 0x30, 0x5c];
const TREE = { leaves: 4, end: 8, flags: 0x12, id: 0x1a } as const;
/** A tree nothing is seen of. */
const NOT_SEEN = 1;
/**
 * A tree he isn't stopped by: only seen, or gone until the story changes it (2), or there only for blocks (0x100), for the game's
 * monsters (0x2000) or for one move of his (0x4000).
 */
const NOT_FOR_HIM = 2 | 0x100 | 0x2000 | 0x4000;
/** The tree of the places where something happens, which isn't there to be stood on. */
const SIGNALS = -1;
const FACE = { gate: 0x40, water: 8 } as const;
/** Said of a face that wears no picture, and so isn't drawn. */
const NO_PICTURE = 0xffff;
const NAME_BYTES = 16;
const MOST_GATES = 40;
const THING = { bytes: 0x4c, number: 0x14, at: 0x20 } as const;
const MOST_THINGS = 1000;

function textAt(bytes: Bytes, at: number): string {
    let text = '';
    for (let i = 0; i < NAME_BYTES; i++) {
        const code = bytes.readUInt8(at + i);
        if (code === 0) break;
        text += String.fromCharCode(code);
    }
    return text;
}
/** A light in five bits a colour, as the console packs it. */
const lightOf = (packed: number): Vec3 => [(packed & 31) << 3, ((packed >> 5) & 31) << 3, ((packed >> 10) & 31) << 3];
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

/** A picture with no page and no colours: one face of the disc has it. */
const isBlank = (bytes: Bytes, worn: number): boolean => bytes.readUInt16LE(worn + 2) === 0 && bytes.readUInt16LE(worn + 6) === 0;

function thingsOf(bytes: Bytes): SrThing[] {
    const count = bytes.readUInt32LE(HEAD.thingCount);
    guard(count <= MOST_THINGS, () => `a level with ${count} things in it`);
    return Array.from({ length: count }, (_, i) => bytes.readUInt32LE(HEAD.things) + i * THING.bytes).map(at => ({ name: textAt(bytes, at), number: bytes.readInt32LE(at + THING.number), at: vec(bytes, at + THING.at) }));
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

    /** The faces of the trees without a mark: `NOT_FOR_HIM` leaves what something can stand on or swim in, `NOT_SEEN` what is drawn. */
    const facesWithout = (mark: number): number[] => {
        const found = new Set<number>();
        for (let t = 0; t < of(TERRAIN.trees); t++) {
            const tree = of(TERRAIN.treeList) + t * TREE_BYTES;
            if (bytes.readInt16LE(tree + TREE.id) === SIGNALS || (bytes.readUInt16LE(tree + TREE.flags) & mark) !== 0) continue;
            for (let leaf = bytes.readUInt32LE(tree + TREE.leaves); leaf < bytes.readUInt32LE(tree + TREE.end); leaf += LEAF_BYTES) {
                const from = bytes.readUInt32LE(leaf + 8);
                for (let i = 0; i < bytes.readUInt16LE(leaf + 0xc); i++) found.add(from + i * FACE_BYTES);
            }
        }
        return [...found];
    };

    const cornerOf = <T>(corners: readonly T[], at: number): T => {
        const found = corners[bytes.readUInt16LE(at)];
        guard(found !== undefined, () => `${name}: a face has a corner that isn’t there`);
        return found;
    };
    /** A face's kind, once it is known to be in the list; null for a gate, which is an opening. */
    const kindOf = (at: number): number | null => {
        guard(at >= faceList && at < faceList + faceCount * FACE_BYTES, () => `${name}: a face outside its list`);
        const kind = bytes.readUInt8(at + 6);
        return (kind & FACE.gate) !== 0 ? null : kind;
    };
    const lightsIn = (realm: SrRealm): Vec3[] => {
        const other = of(TERRAIN.lights);
        return Array.from({ length: cornerCount }, (_, i) => {
            if (realm === 'spectral' && other !== 0) return lightOf(bytes.readUInt16LE(other + 2 * i));
            const at = cornerList + i * CORNER_BYTES + 8;
            return [bytes.readUInt8(at), bytes.readUInt8(at + 1), bytes.readUInt8(at + 2)];
        });
    };

    return {
        name,
        id: bytes.readInt32LE(HEAD.id),
        gates: gatesOf(bytes, of(TERRAIN.gates)),
        things: thingsOf(bytes),
        faces: realm => {
            const corners = cornersIn(realm);
            return facesWithout(NOT_FOR_HIM).flatMap((at): SrFace[] => {
                const kind = kindOf(at);
                return kind === null ? [] : [{ corners: [cornerOf(corners, at), cornerOf(corners, at + 2), cornerOf(corners, at + 4)], isWater: (kind & FACE.water) !== 0 }];
            });
        },
        drawn: realm => {
            const [corners, lights] = [cornersIn(realm), lightsIn(realm)];
            return facesWithout(NOT_SEEN).flatMap((at): SrDrawnFace[] => {
                const kind = kindOf(at);
                if (kind === null) return [];
                const picture = bytes.readUInt16LE(at + 10);
                const worn = of(TERRAIN.pictures) + picture;
                if (picture === NO_PICTURE || isBlank(bytes, worn)) return [];
                const corner = (i: number): SrLitCorner => ({ at: cornerOf(corners, at + 2 * i), dot: [bytes.readUInt8(worn + 4 * i), bytes.readUInt8(worn + 4 * i + 1)], light: cornerOf(lights, at + 2 * i) });
                return [{ corners: [corner(0), corner(1), corner(2)], palette: bytes.readUInt16LE(worn + 2), page: bytes.readUInt16LE(worn + 6), isWater: (kind & FACE.water) !== 0 }];
            });
        },
    };
}
