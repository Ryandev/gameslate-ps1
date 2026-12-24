import type { Vec3 } from '../topdown.js';
import { decodeUsaGlyphs, parseCpt } from './disc-fs.js';
import { isWorldMapRoom } from './places.js';
import { maybeDecompressSszl } from './sszl.js';

/*
 * Extracts 3D walkmesh triangles, surface flags, trigger zones, entrance spawns, doorway warps,
 * treasure chests, and World Map island nodes from a Chrono Cross `<room>.bin` CPT scene package:
 * - Subfile 2 (sszl): 24-byte 4-corner trigger zones
 * - Subfile 3 (sszl): Field VM script module (0xFF entrance spawns, 0x5A / 0xDC room warps,
 *                     0xBB treasure chest loot + 0x71/0x15 persistent scriptVars bit, and
 *                     0x62 + 0xE0 World Map island popup labels)
 * - Subfile 4 (raw):  Walkmesh 14-byte triangle records (v0, v1, v2, n0, n1, n2, attrIndex)
 * - Subfile 5 (raw):  Walkmesh 8-byte vertex records (s16 x, y, z, pad; +Y is downward)
 * - Subfile 6 (raw):  Walkmesh u32 surface attribute flags (bit 23 = 0x00800000 blocked)
 * - Subfile 8 (sszl): Room dialogue table (8-byte header records + UsaGlyphs strings)
 */

const ATTR_BLOCKED_BIT = 0x00800000;
const ATTR_CONDITIONAL_MASK = 0x00600000;
/*
 * Subfile 6 (`u32[83]`) reserves `attrIndex == 0` for permanent impassable walls/pits, while
 * `attrIndex` `72..75` are script-switched multi-level floors, bridges, and elevators toggled at
 * runtime by Field VM opcodes `0x75..0x78` (`setWalkmeshAttrByte` @ `0x800BF458`, `bytePos = 2`).
 * Across all rooms on US Disc 1 and Disc 2, `0` and `72..75` are the only slots with `0x00800000`
 * set on disc; drawing `72..75` as conditional floor keeps multi-level rooms (such as Fort Dragonia
 * Room 22's elevator and Room 23's upper and lower walkways) complete on 2D floorplans.
 */
const ATTR_SWITCHABLE_MIN = 72;
const ATTR_SWITCHABLE_MAX = 75;
const LITERAL_U16_BIT = 0x8000;
const LITERAL_U16_MASK = 0x7fff;
const PERSISTENT_VAR_LIMIT = 0x400;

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

export interface RoomChest {
    readonly entityIndex: number;
    readonly position: Vec3;
    /** Unified item code passed to Field VM opcode `0xBB` (`0x0001..0x043F`), or null if dynamic. */
    readonly lootCode: number | null;
    /** Whether the entity opens as a treasure chest does; anything else is a person or a spot that gives something. */
    readonly isChest: boolean;
    /** The bit of the script variables the game sets as this chest opens; `null` for one it keeps no single bit for. */
    readonly opened: ScriptVarBit | null;
}

export interface ScriptVarBit {
    /** Byte of the 1,024 script variables. */
    readonly byteIndex: number;
    readonly mask: number;
}

export interface WorldMapNode {
    readonly entityIndex: number;
    readonly label: string;
    readonly position: Vec3;
    readonly destRoom: number | null;
}

export interface RoomWalkmesh {
    readonly roomId: number;
    readonly vertices: readonly Vec3[];
    readonly triangles: readonly WalkmeshTriangle[];
    /** Outer perimeter edges `[a, b]` around walkable triangles. */
    readonly boundaryEdges: ReadonlyArray<readonly [Vec3, Vec3]>;
    readonly entrances: readonly RoomEntrance[];
    readonly doorways: readonly RoomDoorway[];
    readonly chests?: readonly RoomChest[];
    readonly worldNodes?: readonly WorldMapNode[];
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

export function parseTriangles(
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
        if (attrIndex < 0 || attrIndex >= attrFlags.length) {
            throw new Error(
                `triangle ${i} attrIndex ${attrIndex} outside 0..${attrFlags.length - 1}`,
            );
        }
        const flags = attrFlags[attrIndex] ?? 0;
        const switchableFloor =
            (flags & ATTR_BLOCKED_BIT) !== 0 &&
            attrIndex >= ATTR_SWITCHABLE_MIN &&
            attrIndex <= ATTR_SWITCHABLE_MAX;
        const walkable = (flags & ATTR_BLOCKED_BIT) === 0 || switchableFloor;
        return {
            v0,
            v1,
            v2,
            neighbors: [n0, n1, n2],
            attrFlags: flags,
            walkable,
            conditional: walkable && ((flags & ATTR_CONDITIONAL_MASK) !== 0 || switchableFloor),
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

/** Decodes Subfile 8's 8-byte `(u16 offset, u16 cols, u16 rows, u16 widthPx)` UsaGlyphs table. */
export function parseRoomDialogStrings(sub8Raw: Uint8Array | undefined): string[] {
    if (!sub8Raw || sub8Raw.length === 0) return [];
    const sub8 = maybeDecompressSszl(sub8Raw);
    if (sub8.length < 8) return [];
    const view = new DataView(sub8.buffer, sub8.byteOffset, sub8.byteLength);
    const firstOffset = view.getUint16(0, true);
    if (firstOffset < 8 || firstOffset % 8 !== 0 || firstOffset > sub8.length) return [];
    const count = firstOffset / 8;
    const out: string[] = [];
    for (let i = 0; i < count; i++) {
        const start = view.getUint16(8 * i, true);
        const end = i + 1 < count ? view.getUint16(8 * (i + 1), true) : sub8.length;
        if (start >= sub8.length || end < start) {
            out.push('');
            continue;
        }
        const text = decodeUsaGlyphs(sub8, start, { maxBytes: end - start, stripIcons: true });
        if (text.includes('DUMMY START')) break;
        out.push(text);
    }
    return out;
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

/* Exact total instruction length (including 0xFE and <sub_op>) verified in field.prg */
const EXT_OP_LEN_00_85: readonly number[] = [
    /* 0x00 */ 3, 3, 4, 6, 3, 4, 3, 3, 5, 5, 5, 3, 4, 4, 4, 5,
    /* 0x10 */ 2, 4, 8, 8, 3, 4, 1, 3, 3, 3, 2, 4, 2, 6, 6, 6,
    /* 0x20 */ 6, 8, 8, 8, 8, 3, 3, 2, 4, 4, 3, 5, 3, 4, 2, 2,
    /* 0x30 */ 9, 3, 2, 3, 13, 5, 4, 6, 7, 7, 7, 6, 4, 6, 6, 2,
    /* 0x40 */ 4, 3, 3, 6, 2, -1, 9, 9, 11, 7, 4, 3, 3, 3, 3, 5,
    /* 0x50 */ 2, 4, 4, 8, 10, 4, 3, 6, 3, 2, 3, 2, 6, 5, 4, 3,
    /* 0x60 */ 5, 2, 5, 2, 4, -1, 2, 4, 4, 3, 4, 3, 3, 2, 4, 3,
    /* 0x70 */ 3, 3, 2, 6, 6, 4, 4, 4, 6, 6, 4, 4, 6, 4, 2, 3,
    /* 0x80 */ 3, 3, 4, 2, 2, 2,
];

const EXT_OP_LEN_C2_D3: readonly number[] = [
    7, 3, 5, 17, 15, 13, 15, 7, 5, 9, 9, 11, 7, 7, 19, 19, 11, 3,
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
    if (sub === 0x45) return b2 === 0 ? 4 : 6;
    if (sub === 0x65) return b2 === 0 ? 5 : 3;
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

/** Converts a Field VM `0x71/0x73/0x74` packed bit ID (`mode & 0x80`) into `(byteIndex, mask)`. */
export function packedFlagToScriptVarBit(packed: number): ScriptVarBit | null {
    const varEvenOffset = (packed >>> 4) & ~1;
    if (varEvenOffset < 0 || varEvenOffset >= PERSISTENT_VAR_LIMIT) return null;
    const bit16 = packed & 0x0f;
    return {
        byteIndex: varEvenOffset + (bit16 >>> 3),
        mask: 1 << (bit16 & 7),
    };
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

function scanControllerMacroVars(
    script: Uint8Array,
    view: DataView,
    startPc: number,
    endPc: number,
): Map<number, number> {
    const varVals = new Map<number, number>();
    let pc = startPc;
    while (pc < endPc) {
        const op = script[pc];
        if (op === undefined || op === 0x00) break;
        const len = fieldOpLength(script, pc);
        if (len === null || pc + len > endPc) break;
        if (op === 0x10 && script[pc + 5] === 0x40) {
            const varOff = view.getUint16(pc + 1, true);
            const val = view.getInt16(pc + 3, true);
            varVals.set(varOff, val);
        }
        pc += len;
    }
    return varVals;
}

function forwardJumpTarget(
    script: Uint8Array,
    view: DataView,
    codeBase: number,
    pc: number,
    endPc: number,
): number | null {
    const op = script[pc];
    if (op === undefined) return null;
    if (op === 0x01 && pc + 3 <= endPc) return codeBase + view.getUint16(pc + 1, true);
    if (op === 0x02 && pc + 8 <= endPc) return codeBase + view.getUint16(pc + 6, true);
    if (op >= 0x55 && op <= 0x58 && pc + 4 <= endPc) return codeBase + view.getUint16(pc + 2, true);
    if (op === 0x73 && pc + 6 <= endPc) return codeBase + view.getUint16(pc + 4, true);
    if ((op === 0xce || op === 0x69 || op === 0x6a || op === 0x6b || op === 0x94) && pc + 5 <= endPc) {
        return codeBase + view.getUint16(pc + 3, true);
    }
    return null;
}

function scanEntityInit(
    script: Uint8Array,
    view: DataView,
    codeBase: number,
    startPc: number,
    endPc: number,
    vertices: readonly Vec3[],
    triangles: readonly WalkmeshTriangle[],
    varVals: ReadonlyMap<number, number>,
): { position: Vec3 | null; hasFlagGate: boolean } {
    let pc = startPc;
    let maxJumpPc = startPc;
    let position: Vec3 | null = null;
    let hasFlagGate = false;
    while (pc < endPc) {
        const op = script[pc];
        if (op === undefined) break;
        if (op === 0x00) {
            if (pc >= maxJumpPc) break;
            pc += 1;
            continue;
        }
        const len = fieldOpLength(script, pc);
        if (len === null || pc + len > endPc) break;
        const jmp = forwardJumpTarget(script, view, codeBase, pc, endPc);
        if (jmp !== null && jmp > maxJumpPc) maxJumpPc = jmp;
        /* 0x25 SET_POSITION_XZ: op, s16/var x, s16/var z, u8 modeFlags, u16 level */
        if (op === 0x25 && position === null && pc + 8 <= endPc) {
            const modeFlags = script[pc + 5] ?? 0;
            if ((modeFlags & 0xc0) === 0) {
                const vx = varVals.get(view.getUint16(pc + 1, true));
                const vz = varVals.get(view.getUint16(pc + 3, true));
                if (vx !== undefined && vz !== undefined) {
                    position = [vx, 0, vz];
                }
            } else {
                position = [view.getInt16(pc + 1, true), 0, view.getInt16(pc + 3, true)];
            }
        } else if (op === 0x26 && position === null && pc + 8 <= endPc) {
            position = [
                view.getInt16(pc + 1, true),
                view.getInt16(pc + 5, true),
                view.getInt16(pc + 3, true),
            ];
        } else if (op === 0x27 && position === null && pc + 3 <= endPc) {
            const rawTri = view.getUint16(pc + 1, true);
            if ((rawTri & LITERAL_U16_BIT) !== 0) {
                position = triangleCentroid(vertices, triangles[rawTri & LITERAL_U16_MASK]);
            }
        } else if (op === 0x02 && pc + 8 <= endPc) {
            const varRef = view.getUint16(pc + 1, true);
            if ((varRef & LITERAL_U16_BIT) === 0) hasFlagGate = true;
        } else if (
            (op === 0x73 || op === 0x74) &&
            ((script[pc + 3] ?? 0) & 0x80) !== 0 &&
            pc + len <= endPc
        ) {
            hasFlagGate = true;
        }
        pc += len;
    }
    return { position, hasFlagGate };
}

function scanHandlerDoorways(
    script: Uint8Array,
    view: DataView,
    codeBase: number,
    startPc: number,
    endPc: number,
    entityPos: Vec3 | null,
    zones: readonly Vec3[],
    out: RoomDoorway[],
): void {
    let pc = startPc;
    let maxJumpPc = startPc;
    let activeZonePos: Vec3 | null = null;
    while (pc < endPc) {
        const op = script[pc];
        if (op === undefined) break;
        if (op === 0x00) {
            if (pc >= maxJumpPc) break;
            pc += 1;
            continue;
        }
        const len = fieldOpLength(script, pc);
        if (len === null || pc + len > endPc) break;
        const jmp = forwardJumpTarget(script, view, codeBase, pc, endPc);
        if (jmp !== null && jmp > maxJumpPc) maxJumpPc = jmp;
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

function scanHandlerChest(
    script: Uint8Array,
    view: DataView,
    codeBase: number,
    startPc: number,
    endPc: number,
    varVals: ReadonlyMap<number, number>,
): { hasAddItem: boolean; lootCode: number | null; setsFlag: boolean } {
    let pc = startPc;
    let maxJumpPc = startPc;
    let hasAddItem = false;
    let lootCode: number | null = null;
    let setsFlag = false;
    while (pc < endPc) {
        const op = script[pc];
        if (op === undefined) break;
        if (op === 0x00) {
            if (pc >= maxJumpPc) break;
            pc += 1;
            continue;
        }
        const len = fieldOpLength(script, pc);
        if (len === null || pc + len > endPc) break;
        const jmp = forwardJumpTarget(script, view, codeBase, pc, endPc);
        if (jmp !== null && jmp > maxJumpPc) maxJumpPc = jmp;
        /* 0xBB 0x00 <u16 itemArg>: ADD_ITEM_BY_UNIFIED_CODE (`0x800BB8A0` -> `0x800BB614`) */
        if (op === 0xbb && script[pc + 1] === 0x00 && pc + 4 <= endPc) {
            hasAddItem = true;
            const rawArg = view.getUint16(pc + 2, true);
            if ((rawArg & LITERAL_U16_BIT) !== 0) {
                lootCode = rawArg & LITERAL_U16_MASK;
            } else {
                const macroVal = varVals.get(rawArg);
                if (macroVal !== undefined) lootCode = macroVal & 0xffff;
            }
        } else if (op === 0x71 && ((script[pc + 3] ?? 0) & 0x80) !== 0 && pc + 4 <= endPc) {
            const packed = view.getUint16(pc + 1, true);
            if (packedFlagToScriptVarBit(packed) !== null) setsFlag = true;
        }
        pc += len;
    }
    return { hasAddItem, lootCode, setsFlag };
}

/** The slot a field entity runs when the player presses Cross at it. */
const TALK_SLOT = 2;

/** The bit an op sets for good: `0x71` (packed in one word) or `0x15` (a variable and a bit). */
function flagSetBy(op: Uint8Array): ScriptVarBit | null {
    const word = (at: number): number => (op[at] ?? 0) | ((op[at + 1] ?? 0) << 8);
    if (op[0] === 0x71 && ((op[3] ?? 0) & 0x80) !== 0) return packedFlagToScriptVarBit(word(1));
    if (op[0] === 0x15 && ((op[5] ?? 0) & 0x40) !== 0 && word(3) < 16) {
        return packedFlagToScriptVarBit((word(1) << 4) | word(3));
    }
    return null;
}

const isLidMove = (op: Uint8Array | undefined): boolean => op?.[0] === 0x3c && op[1] === 0x03 && op[2] === 0x80;
const isLidWait = (op: Uint8Array | undefined): boolean => op?.[0] === 0xc4 && op[1] === 0xfb;

/*
 * A treasure chest gives one item (`0xBB`) and moves its lid (`0x3C 0x03`, waited on with `0xC4 0xFB`),
 * which nobody else who gives something does. It sets its opened bit itself, or calls one of entity 0's
 * slots that does. Several bits there mean the story moves too, and none that the game forgets, so
 * neither says whether this chest is open.
 */
function readChestScript(
    talk: readonly Uint8Array[],
    entity0Slot: (slot: number) => readonly Uint8Array[],
): Pick<RoomChest, 'isChest' | 'opened'> {
    const isChest =
        talk.filter(op => op[0] === 0xbb).length === 1 &&
        talk.some((op, i) => isLidMove(op) && isLidWait(talk[i + 1]));
    if (!isChest) return { isChest, opened: null };
    const called = talk
        .filter(op => (op[0] === 0x07 || op[0] === 0x08 || op[0] === 0x09) && op[1] === 0)
        .flatMap(op => entity0Slot((op[2] ?? 0) & 0x1f));
    const bits = new Map<string, ScriptVarBit>();
    for (const bit of [...talk, ...called].map(flagSetBy)) {
        if (bit) bits.set(`${bit.byteIndex}:${bit.mask}`, bit);
    }
    const [only] = bits.values();
    return { isChest, opened: bits.size === 1 && only ? only : null };
}

function scanWorldMapNodeLabel(
    script: Uint8Array,
    view: DataView,
    startPc: number,
    endPc: number,
    dialogStrings: readonly string[],
): string | null {
    let pc = startPc;
    let sawWindowSetup = false;
    while (pc < endPc) {
        const op = script[pc];
        if (op === undefined || op === 0x00) break;
        const len = fieldOpLength(script, pc);
        if (len === null || pc + len > endPc) break;
        if (op === 0x62) {
            sawWindowSetup = true;
        } else if (op === 0xe0 && sawWindowSetup && script[pc + 3] === 0x00 && pc + 4 <= endPc) {
            const idx = view.getUint16(pc + 1, true);
            const label = dialogStrings[idx];
            if (label && label.length > 0) return label;
        }
        pc += len;
    }
    return null;
}

function parseScriptEntities(
    sub3Raw: Uint8Array,
    zones: readonly Vec3[],
    vertices: readonly Vec3[],
    triangles: readonly WalkmeshTriangle[],
    dialogStrings: readonly string[],
    currentRoomId: number,
): {
    entrances: RoomEntrance[];
    doorways: RoomDoorway[];
    chests: RoomChest[];
    worldNodes: WorldMapNode[];
} {
    const script = maybeDecompressSszl(sub3Raw);
    if (script.length < 0x84) {
        throw new Error(
            `room ${currentRoomId} script subfile too short (${script.length} < 132 bytes)`,
        );
    }
    const view = new DataView(script.buffer, script.byteOffset, script.byteLength);
    const entityCount = view.getUint32(0x80, true);
    const codeBase = 0x84 + 0x40 * entityCount;
    if (entityCount < 1 || entityCount > 128 || codeBase >= script.length) {
        throw new Error(
            `room ${currentRoomId} invalid script header (entities=${entityCount}, codeBase=${codeBase}, len=${script.length})`,
        );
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

    const slotOps = (entity: number, slot: number): Uint8Array[] => {
        const rel = slotRels[entity]?.[slot] ?? 0;
        if (rel <= 0 || codeBase + rel >= script.length) return [];
        const ops: Uint8Array[] = [];
        for (let pc = codeBase + rel; pc < endOfSlot(rel); ) {
            const len = fieldOpLength(script, pc);
            if (len === null) break;
            ops.push(script.subarray(pc, pc + len));
            pc += len;
        }
        return ops;
    };

    const e0InitRel = slotRels[0]?.[0] ?? 0;
    const varVals =
        e0InitRel > 0
            ? scanControllerMacroVars(script, view, codeBase + e0InitRel, endOfSlot(e0InitRel))
            : new Map<number, number>();

    const worldMap = isWorldMapRoom(currentRoomId);
    const rawDoors: RoomDoorway[] = [];
    const chests: RoomChest[] = [];
    const worldNodes: WorldMapNode[] = [];

    for (let e = 0; e < entityCount; e++) {
        const slots = slotRels[e];
        if (!slots) continue;
        const initRel = slots[0] ?? 0;
        const { position: entityPos, hasFlagGate } =
            e > 0 && initRel > 0
                ? scanEntityInit(
                      script,
                      view,
                      codeBase,
                      codeBase + initRel,
                      endOfSlot(initRel),
                      vertices,
                      triangles,
                      varVals,
                  )
                : { position: null, hasFlagGate: false };

        const entityDoors: RoomDoorway[] = [];
        for (const s of [1, 2, 3]) {
            const rel = slots[s] ?? 0;
            if (rel > 0) {
                scanHandlerDoorways(
                    script,
                    view,
                    codeBase,
                    codeBase + rel,
                    endOfSlot(rel),
                    entityPos,
                    zones,
                    entityDoors,
                );
            }
        }
        for (const d of entityDoors) rawDoors.push(d);

        if (e === 0 || !entityPos) continue;

        if (worldMap) {
            const s1Rel = slots[1] ?? 0;
            const nodeLabel =
                s1Rel > 0
                    ? scanWorldMapNodeLabel(
                          script,
                          view,
                          codeBase + s1Rel,
                          endOfSlot(s1Rel),
                          dialogStrings,
                      )
                    : null;
            if (nodeLabel) {
                const warpDest =
                    entityDoors.find(d => d.destRoom !== currentRoomId)?.destRoom ?? null;
                worldNodes.push({
                    entityIndex: e,
                    label: nodeLabel,
                    position: entityPos,
                    destRoom: warpDest,
                });
            }
            continue;
        }

        let hasAddItem = false;
        let lootCode: number | null = null;
        let setsFlag = false;
        for (const s of [2, 3]) {
            const rel = slots[s] ?? 0;
            if (rel <= 0) continue;
            const found = scanHandlerChest(
                script,
                view,
                codeBase,
                codeBase + rel,
                endOfSlot(rel),
                varVals,
            );
            if (found.hasAddItem) {
                hasAddItem = true;
                if (found.lootCode !== null) lootCode = found.lootCode;
            }
            if (found.setsFlag) setsFlag = true;
        }
        if (hasAddItem && (setsFlag || hasFlagGate)) {
            chests.push({
                entityIndex: e,
                position: entityPos,
                lootCode,
                ...readChestScript(slotOps(e, TALK_SLOT), slot => slotOps(0, slot)),
            });
        }
    }

    const seenDoors = new Set<string>();
    const doorways = rawDoors.filter(d => {
        if (d.destRoom === currentRoomId) return false;
        const key = `${d.destRoom}:${d.position[0]}:${d.position[2]}`;
        if (seenDoors.has(key)) return false;
        seenDoors.add(key);
        return true;
    });

    return { entrances, doorways, chests, worldNodes };
}

/** Extracts a Chrono Cross room's walkmesh, boundary walls, spawns, exits, chests, and nodes. */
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
    const dialogStrings = isWorldMapRoom(roomId) ? parseRoomDialogStrings(subfiles[8]) : [];
    const { entrances, doorways, chests, worldNodes } = parseScriptEntities(
        sub3,
        zones,
        vertices,
        triangles,
        dialogStrings,
        roomId,
    );
    return {
        roomId,
        vertices,
        triangles,
        boundaryEdges,
        entrances,
        doorways,
        chests,
        worldNodes,
    };
}
