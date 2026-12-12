import type { Vec3 } from '../topdown.js';
import { parseCpt } from './disc-fs.js';
import { maybeDecompressSszl } from './sszl.js';

/*
 * Extracts 3D walkmesh triangles, surface flags, trigger zones, entrance spawns, and doorway
 * warps from a Chrono Cross `<room>.bin` CPT scene package:
 * - Subfile 2 (sszl): 24-byte 4-corner trigger zones
 * - Subfile 3 (sszl): Field VM script module (0xFF entrance spawns + 0x5A / 0xDC room warps)
 * - Subfile 4 (raw):  Walkmesh 14-byte triangle records (v0, v1, v2, n0, n1, n2, attrIndex)
 * - Subfile 5 (raw):  Walkmesh 8-byte vertex records (s16 x, y, z, pad; +Y is downward)
 * - Subfile 6 (raw):  Walkmesh u32 surface attribute flags (bit 23 = 0x00800000 blocked)
 */

const ATTR_BLOCKED_BIT = 0x00800000;
const ATTR_CONDITIONAL_MASK = 0x00600000;
const LITERAL_U16_BIT = 0x8000;
const LITERAL_U16_MASK = 0x7fff;

export interface WalkmeshTriangle {
    readonly v0: number;
    readonly v1: number;
    readonly v2: number;
    readonly neighbors: readonly [number, number, number];
    readonly attrFlags: number;
    readonly walkable: boolean;
    readonly conditional: boolean;
}

export interface RoomEntrance {
    readonly index: number;
    readonly position: Vec3;
    readonly level: number;
}

export interface RoomDoorway {
    readonly destRoom: number;
    readonly destEntrance: number;
    readonly position: Vec3;
}

export interface RoomWalkmesh {
    readonly roomId: number;
    readonly vertices: readonly Vec3[];
    readonly triangles: readonly WalkmeshTriangle[];
    /** Outer perimeter edges `[a, b]` around walkable triangles. */
    readonly boundaryEdges: ReadonlyArray<readonly [Vec3, Vec3]>;
    readonly entrances: readonly RoomEntrance[];
    readonly doorways: readonly RoomDoorway[];
}

function parseVertices(sub5: Uint8Array): Vec3[] {
    if (sub5.length < 4) throw new Error('walkmesh vertex subfile too short');
    const view = new DataView(sub5.buffer, sub5.byteOffset, sub5.byteLength);
    const byteLength = view.getUint32(0, true);
    if (byteLength % 8 !== 0 || 4 + byteLength > sub5.length) {
        throw new Error(`invalid walkmesh vertex byte size ${byteLength} (buf=${sub5.length})`);
    }
    const count = byteLength / 8;
    return Array.from({ length: count }, (_, i): Vec3 => {
        const off = 4 + 8 * i;
        return [view.getInt16(off, true), view.getInt16(off + 2, true), view.getInt16(off + 4, true)];
    });
}

function parseAttrFlags(sub6: Uint8Array): number[] {
    const view = new DataView(sub6.buffer, sub6.byteOffset, sub6.byteLength);
    const count = Math.floor(sub6.length / 4);
    return Array.from({ length: count }, (_, i) => view.getUint32(4 * i, true));
}

function parseTriangles(
    sub4: Uint8Array,
    vertexCount: number,
    attrFlags: readonly number[],
): WalkmeshTriangle[] {
    if (sub4.length < 4) throw new Error('walkmesh triangle subfile too short');
    const view = new DataView(sub4.buffer, sub4.byteOffset, sub4.byteLength);
    const count = view.getUint32(0, true);
    if (4 + 14 * count > sub4.length) {
        throw new Error(`walkmesh triangle count ${count} exceeds ${sub4.length}-byte subfile`);
    }
    return Array.from({ length: count }, (_, i): WalkmeshTriangle => {
        const off = 4 + 14 * i;
        const v0 = view.getUint16(off, true);
        const v1 = view.getUint16(off + 2, true);
        const v2 = view.getUint16(off + 4, true);
        if (v0 >= vertexCount || v1 >= vertexCount || v2 >= vertexCount) {
            throw new Error(`triangle ${i} vertex (${v0},${v1},${v2}) >= ${vertexCount}`);
        }
        const n0 = view.getInt16(off + 6, true);
        const n1 = view.getInt16(off + 8, true);
        const n2 = view.getInt16(off + 10, true);
        const attrIndex = view.getInt16(off + 12, true);
        const flags = attrFlags[attrIndex] ?? 0;
        const walkable = (flags & ATTR_BLOCKED_BIT) === 0;
        return {
            v0,
            v1,
            v2,
            neighbors: [n0, n1, n2],
            attrFlags: flags,
            walkable,
            conditional: walkable && (flags & ATTR_CONDITIONAL_MASK) !== 0,
        };
    });
}

function computeBoundaryEdges(
    vertices: readonly Vec3[],
    triangles: readonly WalkmeshTriangle[],
): Array<readonly [Vec3, Vec3]> {
    const edges: Array<readonly [Vec3, Vec3]> = [];
    for (const tri of triangles) {
        if (!tri.walkable) continue;
        const corners: ReadonlyArray<readonly [number, number, number]> = [
            [tri.v0, tri.v1, tri.neighbors[0]],
            [tri.v1, tri.v2, tri.neighbors[1]],
            [tri.v2, tri.v0, tri.neighbors[2]],
        ];
        for (const [aIdx, bIdx, neighborIdx] of corners) {
            const neighbor = neighborIdx >= 0 ? triangles[neighborIdx] : undefined;
            if (!neighbor || !neighbor.walkable) {
                const a = vertices[aIdx];
                const b = vertices[bIdx];
                if (a && b) edges.push([a, b]);
            }
        }
    }
    return edges;
}

function parseZoneCenters(sub2Raw: Uint8Array): Vec3[] {
    const sub2 = maybeDecompressSszl(sub2Raw);
    if (sub2.length === 0) return [];
    const view = new DataView(sub2.buffer, sub2.byteOffset, sub2.byteLength);
    const count = Math.floor(sub2.length / 24);
    return Array.from({ length: count }, (_, i): Vec3 => {
        const base = 24 * i;
        let sx = 0;
        let sy = 0;
        let sz = 0;
        for (let c = 0; c < 4; c++) {
            const off = base + 6 * c;
            sx += view.getInt16(off, true);
            sy += view.getInt16(off + 2, true);
            sz += view.getInt16(off + 4, true);
        }
        return [Math.round(sx / 4), Math.round(sy / 4), Math.round(sz / 4)];
    });
}

/* Primary Field VM opcode fixed lengths (-1 marks operand-dependent or 0xFE extended opcodes) */
const PRIMARY_OP_LEN: readonly number[] = [
    /* 0x00 */ 1, 3, 8, 1, 1, 3, 1, 3, 3, 3, 1, 1, 1, 1, 3, 3,
    /* 0x10 */ 6, 3, 3, 6, 6, 6, 6, 3, 3, 6, 6, 6, 5, 5, 3, 5,
    /* 0x20 */ 6, 6, 8, 8, 8, 8, 8, 3, 3, 3, 4, 2, 1, 3, 2, 2,
    /* 0x30 */ 3, 4, 4, 3, 2, 3, 3, 2, 2, 2, 1, 1, 3, 4, 3, -1,
    /* 0x40 */ -1, 3, -1, -1, 3, -1, -1, 2, 8, 3, 4, 3, 12, 16, 5, 5,
    /* 0x50 */ 5, 5, 5, 5, 1, 4, 4, 4, 4, 1, 5, -1, -1, -1, -1, 2,
    /* 0x60 */ 1, -1, 11, 3, 4, 3, 5, 3, 11, 5, 5, 5, 3, 3, 5, 7,
    /* 0x70 */ 8, 4, 4, 6, 5, 5, 5, 5, 5, 6, 6, 3, 1, 2, 3, 1,
    /* 0x80 */ 3, 3, 5, 10, 23, 1, 2, 7, 3, 5, 1, 5, 5, 2, 2, 17,
    /* 0x90 */ -1, 2, 4, 2, 5, 5, 3, 3, 5, 5, 5, 6, 5, 2, 3, 1,
    /* 0xA0 */ 2, 8, 4, 7, 3, 3, 2, 9, 4, 4, 5, 5, 4, 2, 2, 8,
    /* 0xB0 */ 4, 2, -1, 4, 5, 3, 5, 4, 3, -1, -1, 4, 7, 4, 1, -1,
    /* 0xC0 */ 2, -1, 9, 5, 2, 7, -1, 3, 14, 7, 1, 1, 2, 5, 5, 4,
    /* 0xD0 */ 3, 3, 1, 5, 5, 5, 4, 5, 8, 5, 1, 5, 5, -1, 8, 9,
    /* 0xE0 */ 4, 2, 1, 5, 5, 5, 5, 5, 5, 5, 1, 1, 1, 1, 1, 1,
    /* 0xF0 */ 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, -1, 1,
];

const EXT_OP_LEN_00_85: readonly number[] = [
    /* 0x00 */ 4, 4, 5, 7, 4, 5, 4, 4, 6, 6, 6, 4, 5, 5, 5, 6,
    /* 0x10 */ 3, 5, 9, 9, 4, 5, 2, 4, 4, 4, 3, 5, 3, 7, 7, 7,
    /* 0x20 */ 7, 9, 9, 9, 9, 4, 4, 3, 5, 5, 4, 6, 4, 5, 3, 3,
    /* 0x30 */ 10, 4, 3, 4, 14, 6, 5, 7, 8, 8, 8, 7, 5, 7, 7, 3,
    /* 0x40 */ 5, 4, 4, 7, 3, -1, 10, 10, 12, 8, 5, 4, 4, 4, 4, 6,
    /* 0x50 */ 3, 5, 5, 9, 11, 5, 4, 7, 4, 3, 4, 3, 7, 6, 5, 4,
    /* 0x60 */ 6, 3, 6, 3, 5, -1, 3, 5, 5, 4, 5, 4, 4, 3, 5, 4,
    /* 0x70 */ 4, 4, 3, 7, 7, 5, 5, 5, 7, 7, 5, 5, 7, 5, 3, 4,
    /* 0x80 */ 4, 4, 5, 3, 3, 3,
];

const EXT_OP_LEN_C2_D3: readonly number[] = [
    8, 4, 6, 18, 16, 14, 16, 8, 6, 10, 10, 12, 8, 8, 20, 20, 12, 4,
];

const VARIABLE_PRIMARY_LEN: Readonly<Record<number, (b1: number) => number>> = {
    0x3f: b1 => (b1 === 0 ? 9 : 2),
    0x40: b1 => (b1 === 0 ? 11 : 2),
    0x42: b1 => (b1 === 1 ? 2 : 9),
    0x43: b1 => (b1 === 1 ? 2 : 11),
    0x45: b1 => (b1 === 0 ? 5 : 3),
    0x46: b1 => (b1 === 1 ? 2 : 6),
    0x5b: b1 => ((b1 & 3) === 3 ? 2 : 11),
    0x5c: b1 => ((b1 & 3) === 3 ? 2 : 11),
    0x5d: b1 => (b1 === 0 ? 9 : 2),
    0x5e: b1 => (b1 === 0 ? 4 : 2),
    0x61: b1 => (b1 === 0 ? 5 : 2),
    0x90: b1 => (b1 === 0 ? 4 : 2),
    0xb2: b1 => (b1 === 1 ? 4 : 2),
    0xb9: b1 => (b1 === 0 ? 5 : 3),
    0xba: b1 => (b1 === 0 ? 8 : 2),
    0xbf: b1 => (b1 === 0 ? 3 : 2),
    0xc1: b1 => (b1 === 0 ? 5 : 2),
    0xc6: b1 => (b1 === 0 ? 6 : 10),
    0xdd: b1 => (b1 === 0 ? 4 : 2),
};

function extendedOpLength(sub: number, b2: number): number | null {
    if (sub === 0x45) return b2 === 0 ? 5 : 7;
    if (sub === 0x65) return b2 === 0 ? 6 : 4;
    if (sub <= 0x85) {
        const len = EXT_OP_LEN_00_85[sub];
        return len !== undefined && len > 0 ? len : null;
    }
    if (sub >= 0xc2 && sub <= 0xd3) return EXT_OP_LEN_C2_D3[sub - 0xc2] ?? null;
    return null;
}

/** Exact Field VM instruction byte length at `pc`, or null on unknown extended sub-opcode. */
export function fieldOpLength(code: Uint8Array, pc: number): number | null {
    const op = code[pc];
    if (op === undefined) return null;
    const fixed = PRIMARY_OP_LEN[op];
    if (fixed !== undefined && fixed > 0) return fixed;
    const b1 = code[pc + 1] ?? 0;
    if (op === 0xfe) return extendedOpLength(b1, code[pc + 2] ?? 0);
    const variable = VARIABLE_PRIMARY_LEN[op];
    return variable ? variable(b1) : null;
}

function triangleCentroid(vertices: readonly Vec3[], tri: WalkmeshTriangle | undefined): Vec3 | null {
    if (!tri) return null;
    const a = vertices[tri.v0];
    const b = vertices[tri.v1];
    const c = vertices[tri.v2];
    if (!a || !b || !c) return null;
    return [
        Math.round((a[0] + b[0] + c[0]) / 3),
        Math.round((a[1] + b[1] + c[1]) / 3),
        Math.round((a[2] + b[2] + c[2]) / 3),
    ];
}

function scanEntityInitPosition(
    script: Uint8Array,
    view: DataView,
    startPc: number,
    endPc: number,
    vertices: readonly Vec3[],
    triangles: readonly WalkmeshTriangle[],
): Vec3 | null {
    let pc = startPc;
    while (pc < endPc) {
        const op = script[pc];
        if (op === undefined || op === 0x00) break;
        const len = fieldOpLength(script, pc);
        if (len === null || pc + len > endPc) break;
        /* 0x25 SET_POSITION_XZ: op, s16 x, s16 z, u8 flags, u16 level */
        if (op === 0x25 && pc + 8 <= endPc) {
            return [view.getInt16(pc + 1, true), 0, view.getInt16(pc + 3, true)];
        }
        /* 0x26 SET_POSITION_XYZ: op, s16 x, s16 z, s16 y, u8 flags */
        if (op === 0x26 && pc + 8 <= endPc) {
            return [
                view.getInt16(pc + 1, true),
                view.getInt16(pc + 5, true),
                view.getInt16(pc + 3, true),
            ];
        }
        /* 0x27 SET_ON_TRIANGLE: op, u16 literalTriIdx */
        if (op === 0x27 && pc + 3 <= endPc) {
            const rawTri = view.getUint16(pc + 1, true);
            if ((rawTri & LITERAL_U16_BIT) !== 0) {
                const pos = triangleCentroid(vertices, triangles[rawTri & LITERAL_U16_MASK]);
                if (pos) return pos;
            }
        }
        pc += len;
    }
    return null;
}

function scanHandlerDoorways(
    script: Uint8Array,
    view: DataView,
    startPc: number,
    endPc: number,
    entityPos: Vec3 | null,
    zones: readonly Vec3[],
    out: RoomDoorway[],
): void {
    let pc = startPc;
    let activeZonePos: Vec3 | null = null;
    while (pc < endPc) {
        const op = script[pc];
        if (op === undefined || op === 0x00) break;
        const len = fieldOpLength(script, pc);
        if (len === null || pc + len > endPc) break;
        /* 0x55..0x58 region trigger zone checks: op, u8 zoneIdx, u16 jumpTarget */
        if (op >= 0x55 && op <= 0x58) {
            const zIdx = script[pc + 1] ?? 0;
            activeZonePos = zones[zIdx] ?? null;
        } else if ((op === 0x5a || op === 0xdc) && pc + 5 <= endPc) {
            const rawDest = view.getUint16(pc + 1, true);
            const rawEnt = view.getUint16(pc + 3, true);
            const pos = activeZonePos ?? entityPos;
            if ((rawDest & LITERAL_U16_BIT) !== 0 && pos) {
                const destRoom = rawDest & LITERAL_U16_MASK;
                const destEntrance =
                    (rawEnt & LITERAL_U16_BIT) !== 0 ? rawEnt & LITERAL_U16_MASK : 0;
                if (destRoom >= 22 && destRoom <= 538) {
                    out.push({ destRoom, destEntrance, position: pos });
                }
            }
            activeZonePos = null;
        }
        pc += len;
    }
}

function parseScriptSpawnsAndDoors(
    sub3Raw: Uint8Array,
    zones: readonly Vec3[],
    vertices: readonly Vec3[],
    triangles: readonly WalkmeshTriangle[],
    currentRoomId: number,
): { entrances: RoomEntrance[]; doorways: RoomDoorway[] } {
    const script = maybeDecompressSszl(sub3Raw);
    if (script.length < 0x84) return { entrances: [], doorways: [] };
    const view = new DataView(script.buffer, script.byteOffset, script.byteLength);
    const entityCount = view.getUint32(0x80, true);
    const codeBase = 0x84 + 0x40 * entityCount;
    if (entityCount < 1 || entityCount > 128 || codeBase >= script.length) {
        return { entrances: [], doorways: [] };
    }

    const slotRels: number[][] = [];
    const sortedOffsets = new Set<number>([script.length - codeBase]);
    let firstCodeRel = script.length - codeBase;
    for (let e = 0; e < entityCount; e++) {
        const row: number[] = [];
        for (let s = 0; s < 32; s++) {
            const rel = view.getUint16(0x84 + 64 * e + 2 * s, true);
            row.push(rel);
            if (rel > 0 && codeBase + rel < script.length) {
                sortedOffsets.add(rel);
                if (rel < firstCodeRel) firstCodeRel = rel;
            }
        }
        slotRels.push(row);
    }

    const entrances: RoomEntrance[] = [];
    for (
        let pos = codeBase + 1, idx = 0;
        pos + 9 <= codeBase + firstCodeRel && script[pos] === 0xff;
        pos += 9, idx += 1
    ) {
        entrances.push({
            index: idx,
            position: [
                view.getInt16(pos + 1, true),
                view.getInt16(pos + 3, true),
                view.getInt16(pos + 5, true),
            ],
            level: view.getInt16(pos + 7, true),
        });
    }

    const boundaries = [...sortedOffsets].sort((a, b) => a - b);
    const endOfSlot = (rel: number): number => {
        const next = boundaries.find(b => b > rel) ?? script.length - codeBase;
        return Math.min(script.length, codeBase + next);
    };

    const rawDoors: RoomDoorway[] = [];
    for (let e = 0; e < entityCount; e++) {
        const slots = slotRels[e];
        if (!slots) continue;
        const initRel = slots[0] ?? 0;
        const entityPos =
            e > 0 && initRel > 0
                ? scanEntityInitPosition(
                      script,
                      view,
                      codeBase + initRel,
                      endOfSlot(initRel),
                      vertices,
                      triangles,
                  )
                : null;
        for (const s of [1, 2, 3]) {
            const rel = slots[s] ?? 0;
            if (rel > 0) {
                scanHandlerDoorways(
                    script,
                    view,
                    codeBase + rel,
                    endOfSlot(rel),
                    entityPos,
                    zones,
                    rawDoors,
                );
            }
        }
    }

    const seen = new Set<string>();
    const doorways = rawDoors.filter(d => {
        if (d.destRoom === currentRoomId) return false;
        const key = `${d.destRoom}:${d.position[0]}:${d.position[2]}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
    return { entrances, doorways };
}

/** Extracts a Chrono Cross room's walkmesh, boundary walls, spawns, and exits from `<room>.bin`. */
export function parseRoomWalkmesh(roomId: number, roomBinBytes: Uint8Array): RoomWalkmesh {
    const subfiles = parseCpt(roomBinBytes);
    const sub2 = subfiles[2];
    const sub3 = subfiles[3];
    const sub4 = subfiles[4];
    const sub5 = subfiles[5];
    const sub6 = subfiles[6];
    if (!sub2 || !sub3 || !sub4 || !sub5 || !sub6) {
        throw new Error(`room ${roomId} CPT container has only ${subfiles.length} subfiles`);
    }
    const vertices = parseVertices(sub5);
    const attrFlags = parseAttrFlags(sub6);
    const triangles = parseTriangles(sub4, vertices.length, attrFlags);
    const boundaryEdges = computeBoundaryEdges(vertices, triangles);
    const zones = parseZoneCenters(sub2);
    const { entrances, doorways } = parseScriptSpawnsAndDoors(
        sub3,
        zones,
        vertices,
        triangles,
        roomId,
    );
    return {
        roomId,
        vertices,
        triangles,
        boundaryEdges,
        entrances,
        doorways,
    };
}
