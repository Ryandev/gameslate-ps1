/*! Derived from yaz0r/Noah (MIT, 2024 Noah authors) */

import { findGiftBit, slotStart, u16At, type ScriptBit } from '../gift-flag.js';
import type { Vec3 } from '../topdown.js';
import {
    XG_DISC_DIRS,
    XG_TITLE_FIELD_ID,
    decodeXgText,
    decompressXgLzss,
    parseXgStringTable,
    splitXgArchive,
    type XgDiscFs,
} from './addresses.js';
import { flagSetBy, splitOps, xgOpLength, xgScriptReader } from './field-script.js';
import { XG_WORLD_MAP_ID } from './places.js';

/*
 * Xenogears 3D Field Walkmesh (`sWalkMeshBundle`), Script (`rawFieldScriptData`), Trigger
 * (`fieldTriggerData`), and World Map (`Dir 0x24`) parser.
 */

export interface XgWalkmeshTriangle {
    readonly v0: number;
    readonly v1: number;
    readonly v2: number;
    readonly walkable: boolean;
    readonly jumpLedge: boolean;
}

export interface XgFieldDoorway {
    /** Destination Field ID (`0..729`), or `-1` when exiting onto `ignis-world-map`. */
    readonly destField: number;
    readonly position: Vec3;
}

export interface XgFieldChest {
    readonly position: Vec3;
    /** Global item code (`(category << 8) | localId`), or `null` for Gold chests. */
    readonly itemCode: number | null;
    readonly goldAmount: number | null;
    /** Whether the actor runs the treasure chest's own script; anything else is a person or a spot that gives something. */
    readonly isChest: boolean;
    /** The bit of `sGameState.fieldVars` the game sets as this is taken; `null` when its script keeps no single bit for it. */
    readonly opened: ScriptBit | null;
}

export interface XgFieldSavePoint {
    readonly position: Vec3;
}

export interface XgFieldWalkmesh {
    readonly fieldId: number;
    readonly vertices: readonly Vec3[];
    readonly triangles: readonly XgWalkmeshTriangle[];
    /** Where a triangle has no neighbour. */
    readonly boundaryEdges: ReadonlyArray<readonly [Vec3, Vec3]>;
    /** Where the walkable ground ends: `boundaryEdges`, and the sides it shares with impassable ground. */
    readonly groundEdges: ReadonlyArray<readonly [Vec3, Vec3]>;
    readonly doorways: readonly XgFieldDoorway[];
    readonly chests: readonly XgFieldChest[];
    readonly savePoints: readonly XgFieldSavePoint[];
}

export interface XgItemNameTables {
    readonly consumablesAndKeys: readonly string[]; // cat 0 (`Dir 0x11 File 5 sub[22]`)
    readonly charWeapons: readonly string[]; // cat 1 (`sub[23]`)
    readonly charArmorAndAcc: readonly string[]; // cat 2 (`sub[17]`)
    readonly gearWeapons: readonly string[]; // cat 3 (`sub[51]`)
    readonly gearParts: readonly string[]; // cat 4 (`sub[50]`)
}

export function readXgItemNameTables(xgFs: XgDiscFs): XgItemNameTables {
    const raw = xgFs.readFile(XG_DISC_DIRS.textTables, 5);
    if (!raw) {
        return {
            consumablesAndKeys: [],
            charWeapons: [],
            charArmorAndAcc: [],
            gearWeapons: [],
            gearParts: [],
        };
    }
    const subs = splitXgArchive(raw);
    return {
        consumablesAndKeys: subs[22] ? parseXgStringTable(subs[22]) : [],
        charWeapons: subs[23] ? parseXgStringTable(subs[23]) : [],
        charArmorAndAcc: subs[17] ? parseXgStringTable(subs[17]) : [],
        gearWeapons: subs[51] ? parseXgStringTable(subs[51]) : [],
        gearParts: subs[50] ? parseXgStringTable(subs[50]) : [],
    };
}

/** Weapons, armour, Gear parts and the rest: an item code's high byte is one of five kinds. */
const XG_ITEM_CATEGORY_COUNT = 5;

/*
 * Whether an actor that gives this item is a chest. Thirty actors share chests' script with the
 * item code 0x7700, which is no kind of item (nor is another's 0x0e04): on screen the thirty are
 * the light-blue cubes, and they share one flag, so as pins they'd be chests that open together.
 */
export const isXgChestItem = (itemCode: number): boolean => itemCode >>> 8 < XG_ITEM_CATEGORY_COUNT;

export function resolveXgGlobalItemName(itemCode: number, tables?: XgItemNameTables): string | null {
    if (!tables || itemCode <= 0) return null;
    const cat = (itemCode >>> 8) & 0xff;
    const idx = itemCode & 0xff;
    const list =
        cat === 0
            ? tables.consumablesAndKeys
            : cat === 1
              ? tables.charWeapons
              : cat === 2
                ? tables.charArmorAndAcc
                : cat === 3
                  ? tables.gearWeapons
                  : cat === 4
                    ? tables.gearParts
                    : null;
    const name = list?.[idx]?.trim();
    return name && name.length > 0 ? name : null;
}

/** The decompressed walkmesh of a field: its ground's vertices, triangles and where they end. */
export function parseWalkmeshBundle(wmBytes: Uint8Array): {
    vertices: Vec3[];
    triangles: XgWalkmeshTriangle[];
    boundaryEdges: Array<[Vec3, Vec3]>;
    groundEdges: Array<[Vec3, Vec3]>;
} {
    if (wmBytes.byteLength < 0x20) {
        return { vertices: [], triangles: [], boundaryEdges: [], groundEdges: [] };
    }
    const view = new DataView(wmBytes.buffer, wmBytes.byteOffset, wmBytes.byteLength);
    const numBlocks = view.getUint32(0, true);
    if (numBlocks === 0 || numBlocks > 4) {
        return { vertices: [], triangles: [], boundaryEdges: [], groundEdges: [] };
    }
    const matOffset = view.getUint32(0x14, true);

    const vertices: Vec3[] = [];
    const triangles: XgWalkmeshTriangle[] = [];
    const boundaryEdges: Array<[Vec3, Vec3]> = [];
    const groundEdges: Array<[Vec3, Vec3]> = [];

    /* the last mesh is what the camera is kept over, not ground: the game looks for a walker only in
     * those before it (Noah's `field.cpp`: `g_numWalkMesh - 1`), and draws it as wide as it likes */
    for (let b = 0; b < numBlocks - 1; b++) {
        const blockSize = view.getUint32(4 + b * 4, true);
        const triStart = view.getUint32(0x18 + b * 8, true);
        const vertStart = view.getUint32(0x18 + b * 8 + 4, true);
        const numTris = Math.floor(blockSize / 0x0e);
        if (numTris <= 0 || triStart + numTris * 0x0e > wmBytes.byteLength) continue;

        let maxVertIdx = -1;
        for (let t = 0; t < numTris; t++) {
            const to = triStart + t * 0x0e;
            const i0 = view.getInt16(to, true);
            const i1 = view.getInt16(to + 2, true);
            const i2 = view.getInt16(to + 4, true);
            if (i0 > maxVertIdx) maxVertIdx = i0;
            if (i1 > maxVertIdx) maxVertIdx = i1;
            if (i2 > maxVertIdx) maxVertIdx = i2;
        }
        if (maxVertIdx < 0 || vertStart + (maxVertIdx + 1) * 8 > wmBytes.byteLength) continue;

        const baseVert = vertices.length;
        for (let v = 0; v <= maxVertIdx; v++) {
            const vo = vertStart + v * 8;
            vertices.push([
                view.getInt16(vo, true),
                view.getInt16(vo + 2, true),
                view.getInt16(vo + 4, true),
            ]);
        }

        const isImpassable = (t: number): boolean => {
            const matOff = matOffset + (wmBytes[triStart + t * 0x0e + 12] ?? 0) * 4;
            return matOff + 4 <= wmBytes.byteLength && (view.getUint32(matOff, true) & 0x0080_0000) !== 0;
        };
        const endsAt = (neighbour: number): boolean =>
            neighbour < 0 || neighbour >= numTris || isImpassable(neighbour);

        for (let t = 0; t < numTris; t++) {
            const to = triStart + t * 0x0e;
            const l0 = view.getInt16(to, true);
            const l1 = view.getInt16(to + 2, true);
            const l2 = view.getInt16(to + 4, true);
            if (l0 < 0 || l1 < 0 || l2 < 0) continue;
            const n0 = view.getInt16(to + 6, true);
            const n1 = view.getInt16(to + 8, true);
            const n2 = view.getInt16(to + 10, true);
            const matIdx = wmBytes[to + 12] ?? 0;
            const matOff = matOffset + matIdx * 4;
            const matFlags =
                matOff + 4 <= wmBytes.byteLength ? view.getUint32(matOff, true) : 0;

            const impassable = (matFlags & 0x0080_0000) !== 0;
            const jumpLedge = (matFlags & 0x0040_0000) !== 0;
            const v0 = baseVert + l0;
            const v1 = baseVert + l1;
            const v2 = baseVert + l2;
            triangles.push({
                v0,
                v1,
                v2,
                walkable: !impassable,
                jumpLedge,
            });

            if (!impassable) {
                const p0 = vertices[v0];
                const p1 = vertices[v1];
                const p2 = vertices[v2];
                if (p0 && p1 && n0 < 0) boundaryEdges.push([p0, p1]);
                if (p1 && p2 && n1 < 0) boundaryEdges.push([p1, p2]);
                if (p2 && p0 && n2 < 0) boundaryEdges.push([p2, p0]);
                if (p0 && p1 && endsAt(n0)) groundEdges.push([p0, p1]);
                if (p1 && p2 && endsAt(n1)) groundEdges.push([p1, p2]);
                if (p2 && p0 && endsAt(n2)) groundEdges.push([p2, p0]);
            }
        }
    }

    return { vertices, triangles, boundaryEdges, groundEdges };
}

function parseTriggers(triggerBytes: Uint8Array): Vec3[] {
    const count = Math.floor(triggerBytes.byteLength / 24);
    if (count <= 0) return [];
    const view = new DataView(
        triggerBytes.buffer,
        triggerBytes.byteOffset,
        triggerBytes.byteLength,
    );
    const out: Vec3[] = [];
    for (let i = 0; i < count; i++) {
        const base = i * 24;
        let sx = 0;
        let sy = 0;
        let sz = 0;
        for (let c = 0; c < 4; c++) {
            sx += view.getInt16(base + c * 6, true);
            sy += view.getInt16(base + c * 6 + 2, true);
            sz += view.getInt16(base + c * 6 + 4, true);
        }
        out.push([Math.round(sx / 4), Math.round(sy / 4), Math.round(sz / 4)]);
    }
    return out;
}

/** The slot a field actor runs when the player talks to it, or opens it. */
const TALK_SLOT = 2;

/*
 * Every treasure chest runs one script: hold the player still (`0xFE 0x54`), put the item in the
 * message's variable (`0x35 0x1C`), give that same item (`0x8C`). It keeps its opened bit itself,
 * or calls one of actor 0's slots that does. Two different bits mean the script picks one by the
 * story, and none that the game forgets, so neither says whether this chest is open. Anyone else's
 * gift is found by what its script tests (`findGiftBit`).
 */
function readChestScript(
    talk: readonly Uint8Array[],
    actor0Slot: (slot: number) => readonly Uint8Array[],
    giftBit: () => ScriptBit | null,
): Pick<XgFieldChest, 'isChest' | 'opened'> {
    const given = talk.find(op => op[0] === 0x8c);
    const isChest =
        talk[0]?.[0] === 0xfe &&
        talk[0][1] === 0x54 &&
        given !== undefined &&
        talk.some(op => op[0] === 0x35 && u16At(op, 1) === 0x1c && u16At(op, 3) === (u16At(given, 1) & 0x7fff));
    if (!isChest) return { isChest, opened: giftBit() };
    const called = talk
        .filter(op => (op[0] === 0x07 || op[0] === 0x08 || op[0] === 0x09) && op[1] === 0)
        .flatMap(op => actor0Slot((op[2] ?? 0) & 0x1f));
    const bits = new Map<string, ScriptBit>();
    for (const bit of [...talk, ...called].map(flagSetBy)) {
        if (bit) bits.set(`${bit.byteIndex}:${bit.mask}`, bit);
    }
    const [only] = bits.values();
    return { isChest, opened: bits.size === 1 && only ? only : null };
}

export function parseXgFieldRoom(fieldId: number, bundleBytes: Uint8Array): XgFieldWalkmesh | null {
    if (bundleBytes.byteLength <= 0x190 || fieldId === XG_TITLE_FIELD_ID) return null;
    const hdr = new DataView(bundleBytes.buffer, bundleBytes.byteOffset, bundleBytes.byteLength);

    const wmOff = hdr.getUint32(0x134, true);
    const scOff = hdr.getUint32(0x144, true);
    const trSize = hdr.getUint32(0x12c, true);
    const trOff = hdr.getUint32(0x150, true);
    const totalObjects = hdr.getUint16(0x18c, true);

    if (wmOff >= bundleBytes.byteLength || scOff >= bundleBytes.byteLength) return null;
    const wmBytes = decompressXgLzss(bundleBytes.subarray(wmOff));
    const { vertices, triangles, boundaryEdges, groundEdges } = parseWalkmeshBundle(wmBytes);
    if (vertices.length === 0 || triangles.length === 0) return null;

    const triggers =
        trSize > 0 && trOff < bundleBytes.byteLength
            ? parseTriggers(decompressXgLzss(bundleBytes.subarray(trOff)))
            : [];

    const scBytes = decompressXgLzss(bundleBytes.subarray(scOff));
    const doorways: XgFieldDoorway[] = [];
    const chests: XgFieldChest[] = [];
    const savePoints: XgFieldSavePoint[] = [];

    if (scBytes.byteLength >= 0x88) {
        const scView = new DataView(scBytes.buffer, scBytes.byteOffset, scBytes.byteLength);
        const nActors = scView.getUint32(0x80, true);
        const bcBase = 0x84 + nActors * 0x40;
        if (nActors > 0 && nActors <= 128 && bcBase < scBytes.byteLength) {
            const bc = scBytes.subarray(bcBase);
            const bcView = new DataView(bc.buffer, bc.byteOffset, bc.byteLength);

            const slotStarts = Array.from({ length: nActors }, (_, a) =>
                Array.from({ length: 32 }, (__, s) => {
                    const stored = scView.getUint16(0x84 + a * 0x40 + s * 2, true);
                    /* actor 0's first script can be the first there is */
                    return a === 0 && s === 0 ? stored : slotStart(stored);
                }),
            );
            const actorSlots: Array<Array<{ slot: number; pc: number }>> = [];
            const cutPoints = new Set<number>([0, bc.byteLength]);

            for (let a = 0; a < nActors; a++) {
                const slots: Array<{ slot: number; pc: number }> = [];
                const seenPcs = new Set<number>();
                for (let s = 0; s < 32; s++) {
                    const p = scView.getUint16(0x84 + a * 0x40 + s * 2, true);
                    if (p < bc.byteLength && (p > 0 || (a === 0 && s === 0)) && !seenPcs.has(p)) {
                        seenPcs.add(p);
                        slots.push({ slot: s, pc: p });
                        cutPoints.add(p);
                    }
                }
                slots.sort((u, v) => u.pc - v.pc);
                actorSlots.push(slots);
            }

            const sortedCuts = [...cutPoints].sort((x, y) => x - y);
            const nextCut = new Map<number, number>();
            for (let i = 0; i + 1 < sortedCuts.length; i++) {
                const cur = sortedCuts[i];
                const nxt = sortedCuts[i + 1];
                if (cur !== undefined && nxt !== undefined) {
                    nextCut.set(cur, nxt);
                }
            }

            const initVars = new Map<number, number>();

            // Scan actor 0 first to capture macro chest variable setups (`OP 0x35`).
            const act0 = actorSlots[0] ?? [];
            for (let si = 0; si < act0.length; si++) {
                const entry = act0[si];
                if (!entry) continue;
                const nextSlot = act0[si + 1];
                const nextActorStart =
                    nextSlot !== undefined
                        ? nextSlot.pc
                        : (actorSlots[1]?.[0]?.pc ?? bc.byteLength);
                let segStart = entry.pc;
                while (segStart < nextActorStart) {
                    const segEnd = Math.min(nextActorStart, nextCut.get(segStart) ?? nextActorStart);
                    let pc = segStart;
                    while (pc < segEnd) {
                        const op = bc[pc] ?? 0;
                        const step = xgOpLength(bc, pc);
                        if (op === 0x35 && pc + 6 <= segEnd && ((bc[pc + 5] ?? 0) & 0x40) !== 0) {
                            initVars.set(
                                bcView.getUint16(pc + 1, true),
                                bcView.getInt16(pc + 3, true),
                            );
                        }
                        pc += step;
                    }
                    if (segEnd <= segStart) break;
                    segStart = segEnd;
                }
            }

            const slotOps = (actor: number, slot: number): readonly Uint8Array[] => {
                const at = scView.getUint16(0x84 + actor * 0x40 + slot * 2, true);
                return at === 0 || at >= bc.byteLength ? [] : splitOps(bc.subarray(at, nextCut.get(at)));
            };

            const seenDoors = new Set<string>();
            for (let a = 0; a < nActors; a++) {
                const slots = actorSlots[a] ?? [];
                const firstSlot = slots[0];
                if (!firstSlot) continue;
                const actorStart = firstSlot.pc;
                let actorEnd = bc.byteLength;
                for (let nb = a + 1; nb < nActors; nb++) {
                    const np = actorSlots[nb]?.[0]?.pc;
                    if (np !== undefined && np > actorStart) {
                        actorEnd = np;
                        break;
                    }
                }

                let pos: Vec3 | null = null;
                if (a < totalObjects && 0x190 + (a + 1) * 0x10 <= bundleBytes.byteLength) {
                    const ox = hdr.getInt16(0x190 + a * 0x10 + 8, true);
                    const oy = hdr.getInt16(0x190 + a * 0x10 + 10, true);
                    const oz = hdr.getInt16(0x190 + a * 0x10 + 12, true);
                    if (ox !== 0 || oy !== 0 || oz !== 0) pos = [ox, oy, oz];
                }

                let lastTrig = -1;
                let chestItem: number | null = null;
                let chestGold: number | null = null;
                let sawSaveMenuArg = false;
                let isSavePoint = false;
                const pendingExits: Array<{ destField: number; trigIdx: number }> = [];

                let segStart = actorStart;
                while (segStart < actorEnd) {
                    const segEnd = Math.min(actorEnd, nextCut.get(segStart) ?? actorEnd);
                    let pc = segStart;
                    while (pc < segEnd) {
                        const op = bc[pc] ?? 0;
                        const step = xgOpLength(bc, pc);
                        if (op === 0xfe) {
                            const sub = pc + 1 < segEnd ? (bc[pc + 1] ?? 0) : 0;
                            if (sub === 0x99 && pc + 3 <= segEnd && bc[pc + 2] === 1) {
                                sawSaveMenuArg = true;
                            } else if ((sub === 0x55 && sawSaveMenuArg) || sub === 0x57) {
                                isSavePoint = true;
                            }
                        } else if (op === 0x19 && pc + 6 <= segEnd) {
                            const fl = bc[pc + 5] ?? 0;
                            const px =
                                (fl & 0x80) !== 0
                                    ? bcView.getInt16(pc + 1, true)
                                    : initVars.get(bcView.getUint16(pc + 1, true));
                            const pz =
                                (fl & 0x40) !== 0
                                    ? bcView.getInt16(pc + 3, true)
                                    : initVars.get(bcView.getUint16(pc + 3, true));
                            if (px !== undefined && pz !== undefined) {
                                pos = [px, pos ? pos[1] : 0, pz];
                            }
                        } else if (op === 0x1d && pc + 7 <= segEnd) {
                            pos = [
                                bcView.getInt16(pc + 1, true),
                                bcView.getInt16(pc + 5, true),
                                bcView.getInt16(pc + 3, true),
                            ];
                        } else if (
                            (op === 0x0a || op === 0xc9 || op === 0xcb) &&
                            pc + 4 <= segEnd
                        ) {
                            const ti = bc[pc + 1] ?? 0xff;
                            if (ti < triggers.length) lastTrig = ti;
                        } else if (
                            (op === 0x98 || op === 0x47 || op === 0x12) &&
                            pc + 5 <= segEnd
                        ) {
                            const rawDest = bcView.getUint16(pc + 1, true);
                            if ((rawDest & 0x8000) !== 0) {
                                const dest = rawDest & 0x7fff;
                                if (dest < 730 && dest !== XG_TITLE_FIELD_ID && dest !== fieldId) {
                                    pendingExits.push({ destField: dest, trigIdx: lastTrig });
                                }
                            }
                        } else if (op === 0x56 && pc + 10 <= segEnd) {
                            pendingExits.push({ destField: -1, trigIdx: lastTrig });
                        } else if (op === 0x8c && pc + 3 <= segEnd) {
                            const rawItem = bcView.getUint16(pc + 1, true);
                            if ((rawItem & 0x8000) !== 0) {
                                chestItem = rawItem & 0x7fff;
                            } else {
                                /* A prize counter's item, picked as they talk, isn't on the disc */
                                const resolved = initVars.get(rawItem);
                                if (resolved !== undefined) chestItem = resolved & 0xffff;
                            }
                        } else if (op === 0x8f && pc + 3 <= segEnd) {
                            const rawGold = bcView.getUint16(pc + 1, true);
                            if ((rawGold & 0x8000) !== 0) {
                                chestGold = rawGold & 0x7fff;
                            }
                        }
                        pc += step;
                    }
                    if (segEnd <= segStart) break;
                    segStart = segEnd;
                }

                for (const ex of pendingExits) {
                    const exitPos =
                        (ex.trigIdx >= 0 ? triggers[ex.trigIdx] : undefined) ?? pos;
                    if (!exitPos) continue;
                    const key = `${ex.destField}:${exitPos[0]}:${exitPos[2]}`;
                    if (seenDoors.has(key)) continue;
                    seenDoors.add(key);
                    doorways.push({ destField: ex.destField, position: exitPos });
                }

                const chestPos = pos ?? (lastTrig >= 0 ? triggers[lastTrig] ?? null : null);
                const givesSomething =
                    chestItem !== null ? isXgChestItem(chestItem) : chestGold !== null;
                if (givesSomething && chestPos) {
                    chests.push({
                        position: chestPos,
                        itemCode: chestItem,
                        goldAmount: chestGold,
                        ...readChestScript(
                            slotOps(a, TALK_SLOT),
                            slot => slotOps(0, slot),
                            () => findGiftBit({ reader: xgScriptReader, code: bc, slots: slotStarts }, a),
                        ),
                    });
                }

                if (isSavePoint && pos) {
                    savePoints.push({ position: pos });
                }
            }
        }
    }

    return {
        fieldId,
        vertices,
        triangles,
        boundaryEdges,
        groundEdges,
        doorways,
        chests,
        savePoints,
    };
}

/* World Map (`Dir 0x24`) Radar Terrain Grid (`128 x 128`) & Named Entrances */

export type XgWorldTerrainCell = 'ocean' | 'coast' | 'land' | 'highland';

export interface XgWorldMapExit {
    readonly destField: number;
    readonly label: string;
    readonly wx: number;
    readonly wz: number;
    readonly isDungeon: boolean;
}

export interface XgWorldMapData {
    readonly id: string;
    readonly cols: number;
    readonly rows: number;
    readonly cellStepX: number;
    readonly cellStepZ: number;
    readonly cells: readonly XgWorldTerrainCell[];
    readonly exits: readonly XgWorldMapExit[];
}

const WORLDMAP_CONFIG_FILES: readonly number[] = [44, 55, 66, 77, 88, 99, 110, 121, 132];
const DUNGEON_KEYWORDS = [
    'Path',
    'Forest',
    'Cave',
    'Isle',
    'Factory',
    'Site',
    'Tower',
    'Jasper',
    'Hole',
    'Relic',
    'Deus',
    'Shaft',
    'Golgoda',
];

/** The world is this many units a side, and the game's radar shows all of it. */
const WORLD_UNITS = 0x8000;

/** What the radar's picture (a 4-bit TIM) shows at each of its pixels, the whole world. */
export function readXgRadar(tim: Uint8Array): Pick<XgWorldMapData, 'cols' | 'rows' | 'cellStepX' | 'cellStepZ' | 'cells'> | null {
    if (tim.byteLength < 20) return null;
    const view = new DataView(tim.buffer, tim.byteOffset, tim.byteLength);
    if (view.getUint32(0, true) !== 0x10) return null;
    const block = 8 + view.getUint32(8, true);
    if (block + 12 > tim.byteLength) return null;
    const rowBytes = view.getUint16(block + 8, true) * 2;
    const [cols, rows] = [rowBytes * 2, view.getUint16(block + 10, true)];
    const pixels = block + 12;
    if (cols === 0 || rows === 0 || pixels + rows * rowBytes > tim.byteLength) return null;
    const cells = Array.from({ length: cols * rows }, (_, i): XgWorldTerrainCell => {
        const x = i % cols;
        const byte = tim[pixels + Math.floor(i / cols) * rowBytes + (x >> 1)] ?? 0;
        const colour = (x & 1) === 0 ? byte & 15 : byte >> 4;
        /* its colours: 1 to 6 mountains, 7 to 9 plains, 10 and 12 the shallows, the rest open sea */
        if (colour === 0 || colour === 11 || colour >= 13) return 'ocean';
        if (colour >= 10) return 'coast';
        return colour >= 7 ? 'land' : 'highland';
    });
    return { cols, rows, cellStepX: WORLD_UNITS / cols, cellStepZ: WORLD_UNITS / rows, cells };
}

export function extractXgWorldMapData(xgFs: XgDiscFs): XgWorldMapData | null {
    const file46 = xgFs.readFile(XG_DISC_DIRS.worldmap, 46);
    const radarTim = file46 ? splitXgArchive(decompressXgLzss(file46))[6] : undefined;
    const radar = radarTim ? readXgRadar(radarTim) : null;
    if (!radar) return null;

    const byLabel = new Map<string, XgWorldMapExit>();
    for (const fileIdx of WORLDMAP_CONFIG_FILES) {
        const raw = xgFs.readFile(XG_DISC_DIRS.worldmap, fileIdx);
        if (!raw) continue;
        const dec = decompressXgLzss(raw);
        if (dec.byteLength < 0x30) continue;
        const v = new DataView(dec.buffer, dec.byteOffset, dec.byteLength);
        const off4 = v.getUint32(0x04, true);
        const off1C = v.getUint32(0x1c, true);
        if (off4 + 8 > dec.byteLength || off1C + 8 > dec.byteLength) continue;

        const labelCount = v.getUint32(off1C, true);
        const readLabel = (idx: number): string => {
            if (idx < 0 || idx >= labelCount || off1C + 4 + (idx + 1) * 2 > dec.byteLength) {
                return '';
            }
            const rel = v.getUint16(off1C + 4 + idx * 2, true);
            return off1C + rel < dec.byteLength ? decodeXgText(dec, off1C + rel, 48) : '';
        };

        const grpTbl = off4 + v.getUint32(off4 + 4, true);
        if (grpTbl + 16 > dec.byteLength) continue;
        for (let g = 0; g < 4; g++) {
            let ep = off4 + v.getUint32(grpTbl + g * 4, true);
            while (ep + 16 <= dec.byteLength) {
                const x = v.getInt16(ep, true);
                const z = v.getInt16(ep + 2, true);
                const w = v.getInt16(ep + 4, true);
                const h = v.getInt16(ep + 6, true);
                const dest = v.getInt16(ep + 8, true);
                const lblIdx = v.getInt16(ep + 12, true);
                const tp = v.getInt16(ep + 14, true);
                if (dest === -1) break;
                ep += 16;
                if (tp === 4 || dest <= 0 || dest >= 730 || dest === XG_TITLE_FIELD_ID) continue;
                const label = readLabel(lblIdx);
                if (!label) continue;
                if (!byLabel.has(label)) {
                    const cx = Math.max(0, Math.min(32767, Math.round(x + w / 2)));
                    const cz = Math.max(0, Math.min(32767, Math.round(z + h / 2)));
                    const isDungeon = DUNGEON_KEYWORDS.some(kw => label.includes(kw));
                    byLabel.set(label, {
                        destField: dest,
                        label,
                        wx: cx,
                        wz: cz,
                        isDungeon,
                    });
                }
            }
        }
    }

    return {
        id: XG_WORLD_MAP_ID,
        ...radar,
        exits: [...byLabel.values()],
    };
}
