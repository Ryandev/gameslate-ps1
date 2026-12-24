/* Test support: a room's files on the disc, made by hand. Only tests import it. */

import { scriptAt, type Script } from '../gift-flag.fixtures.js';

export function packCpt(subfiles: readonly Uint8Array[]): Uint8Array {
    const headerBytes = 4 + 4 * (subfiles.length + 1);
    const totalPayload = subfiles.reduce((sum, s) => sum + s.length, 0);
    const out = new Uint8Array(headerBytes + totalPayload);
    const view = new DataView(out.buffer);
    view.setUint32(0, subfiles.length, true);
    let cursor = headerBytes;
    for (let i = 0; i < subfiles.length; i++) {
        view.setUint32(4 + 4 * i, cursor, true);
        const sub = subfiles[i] ?? new Uint8Array(0);
        out.set(sub, cursor);
        cursor += sub.length;
    }
    view.setUint32(4 + 4 * subfiles.length, cursor, true);
    return out;
}

export function buildVerticesSub5(verts: ReadonlyArray<readonly [number, number, number]>): Uint8Array {
    const out = new Uint8Array(4 + verts.length * 8);
    const view = new DataView(out.buffer);
    view.setUint32(0, verts.length * 8, true);
    verts.forEach(([x, y, z], i) => {
        const off = 4 + 8 * i;
        view.setInt16(off, x, true);
        view.setInt16(off + 2, y, true);
        view.setInt16(off + 4, z, true);
    });
    return out;
}

export function buildAttrSub6(flags: readonly number[]): Uint8Array {
    const out = new Uint8Array(flags.length * 4);
    const view = new DataView(out.buffer);
    flags.forEach((f, i) => view.setUint32(4 * i, f, true));
    return out;
}

export function buildTrianglesSub4(
    tris: ReadonlyArray<{
        v0: number;
        v1: number;
        v2: number;
        n0: number;
        n1: number;
        n2: number;
        attrIndex: number;
    }>,
): Uint8Array {
    const out = new Uint8Array(4 + tris.length * 14);
    const view = new DataView(out.buffer);
    view.setUint32(0, tris.length, true);
    tris.forEach((t, i) => {
        const off = 4 + 14 * i;
        view.setUint16(off, t.v0, true);
        view.setUint16(off + 2, t.v1, true);
        view.setUint16(off + 4, t.v2, true);
        view.setInt16(off + 6, t.n0, true);
        view.setInt16(off + 8, t.n1, true);
        view.setInt16(off + 10, t.n2, true);
        view.setInt16(off + 12, t.attrIndex, true);
    });
    return out;
}

export function buildZonesSub2(
    zones: ReadonlyArray<ReadonlyArray<readonly [number, number, number]>>,
): Uint8Array {
    const out = new Uint8Array(zones.length * 24);
    const view = new DataView(out.buffer);
    zones.forEach((corners, z) => {
        for (let c = 0; c < 4; c++) {
            const pt = corners[c] ?? [0, 0, 0];
            const off = z * 24 + c * 6;
            view.setInt16(off, pt[0], true);
            view.setInt16(off + 2, pt[1], true);
            view.setInt16(off + 4, pt[2], true);
        }
    });
    return out;
}

export function buildScriptSub3(opts: {
    entrances: ReadonlyArray<{ pos: readonly [number, number, number]; level: number }>;
    entitySlots: ReadonlyArray<Readonly<Record<number, Uint8Array | Script>>>;
}): Uint8Array {
    const entityCount = opts.entitySlots.length;
    const codeBase = 0x84 + 0x40 * entityCount;
    const chunks: number[] = [0x00];
    for (const ent of opts.entrances) {
        const buf = new Uint8Array(9);
        const v = new DataView(buf.buffer);
        buf[0] = 0xff;
        v.setInt16(1, ent.pos[0], true);
        v.setInt16(3, ent.pos[1], true);
        v.setInt16(5, ent.pos[2], true);
        v.setInt16(7, ent.level, true);
        for (const b of buf) chunks.push(b);
    }

    const relTable: Array<Record<number, number>> = [];
    for (const slots of opts.entitySlots) {
        const row: Record<number, number> = {};
        for (const [slotStr, code] of Object.entries(slots)) {
            row[Number(slotStr)] = chunks.length;
            for (const b of code instanceof Uint8Array ? code : scriptAt(code, chunks.length)) chunks.push(b);
        }
        relTable.push(row);
    }

    const out = new Uint8Array(codeBase + chunks.length);
    const view = new DataView(out.buffer);
    view.setUint32(0x80, entityCount, true);
    relTable.forEach((row, e) => {
        for (const [slotStr, rel] of Object.entries(row)) {
            view.setUint16(0x84 + 64 * e + 2 * Number(slotStr), rel, true);
        }
    });
    out.set(chunks, codeBase);
    return out;
}
