/*! Derived from celophi/lom-decomp (MIT, Copyright (c) 2026 Christopher Harris) */
import type { PsxDisc } from '../psx-iso.js';

/*
 * Legend of Mana (US SLUS-01013) `0x01` RLE/delta/LZ byte-stream decompressor, US variable-width
 * dictionary text decoder, and `SKCDPOSE.DAT` BCD resource index reader.
 * Ported and derived from `celophi/lom-decomp` (`tools/compression/decompress.py`, MIT License,
 * credited in THIRD_PARTY_NOTICES.md).
 */

export const CD_RES_FIELD_MAP_BASE = 180;
export const CD_RES_FIELD_SCENE_BASE = 1548;

function requireBytes(raw: Uint8Array, pos: number, needed: number, op: number): void {
    if (pos + needed > raw.length) {
        throw new Error(
            `LoM 0x01 stream truncated at 0x${pos.toString(16)} for opcode 0x${op.toString(16)}`,
        );
    }
}

export function decompressLomStream(raw: Uint8Array): Uint8Array {
    if (raw.length === 0 || raw[0] !== 0x01) return raw;
    let pos = 1;
    const dst: number[] = [];

    while (pos < raw.length) {
        const op = raw[pos];
        if (op === undefined) break;
        if (op === 0xff) {
            return new Uint8Array(dst);
        }
        if (op < 0xf0) {
            const n = op + 1;
            requireBytes(raw, pos, 1 + n, op);
            pos += 1;
            for (let i = 0; i < n; i++) {
                dst.push(raw[pos++] ?? 0);
            }
            continue;
        }
        switch (op) {
            case 0xf0: {
                requireBytes(raw, pos, 2, op);
                const p1 = raw[pos + 1] ?? 0;
                pos += 2;
                const n = (p1 & 0x0f) + 3;
                const val = p1 >>> 4;
                for (let i = 0; i < n; i++) dst.push(val);
                break;
            }
            case 0xf1: {
                requireBytes(raw, pos, 3, op);
                const n = (raw[pos + 1] ?? 0) + 4;
                const val = raw[pos + 2] ?? 0;
                pos += 3;
                for (let i = 0; i < n; i++) dst.push(val);
                break;
            }
            case 0xf2: {
                requireBytes(raw, pos, 3, op);
                const n = (raw[pos + 1] ?? 0) + 2;
                const p1 = raw[pos + 2] ?? 0;
                pos += 3;
                const lo = p1 & 0x0f;
                const hi = p1 >>> 4;
                for (let i = 0; i < n; i++) {
                    dst.push(lo, hi);
                }
                break;
            }
            case 0xf3: {
                requireBytes(raw, pos, 4, op);
                const n = (raw[pos + 1] ?? 0) + 2;
                const v0 = raw[pos + 2] ?? 0;
                const v1 = raw[pos + 3] ?? 0;
                pos += 4;
                for (let i = 0; i < n; i++) dst.push(v0, v1);
                break;
            }
            case 0xf4: {
                requireBytes(raw, pos, 5, op);
                const n = (raw[pos + 1] ?? 0) + 2;
                const v0 = raw[pos + 2] ?? 0;
                const v1 = raw[pos + 3] ?? 0;
                const v2 = raw[pos + 4] ?? 0;
                pos += 5;
                for (let i = 0; i < n; i++) dst.push(v0, v1, v2);
                break;
            }
            case 0xf5: {
                requireBytes(raw, pos, 3, op);
                const n = (raw[pos + 1] ?? 0) + 4;
                const c0 = raw[pos + 2] ?? 0;
                requireBytes(raw, pos, 3 + n, op);
                pos += 3;
                for (let i = 0; i < n; i++) dst.push(c0, raw[pos++] ?? 0);
                break;
            }
            case 0xf6: {
                requireBytes(raw, pos, 4, op);
                const n = (raw[pos + 1] ?? 0) + 3;
                const c0 = raw[pos + 2] ?? 0;
                const c1 = raw[pos + 3] ?? 0;
                requireBytes(raw, pos, 4 + n, op);
                pos += 4;
                for (let i = 0; i < n; i++) dst.push(c0, c1, raw[pos++] ?? 0);
                break;
            }
            case 0xf7: {
                requireBytes(raw, pos, 5, op);
                const n = (raw[pos + 1] ?? 0) + 2;
                const c0 = raw[pos + 2] ?? 0;
                const c1 = raw[pos + 3] ?? 0;
                const c2 = raw[pos + 4] ?? 0;
                requireBytes(raw, pos, 5 + n, op);
                pos += 5;
                for (let i = 0; i < n; i++) dst.push(c0, c1, c2, raw[pos++] ?? 0);
                break;
            }
            case 0xf8: {
                requireBytes(raw, pos, 3, op);
                const n = (raw[pos + 1] ?? 0) + 4;
                let val = raw[pos + 2] ?? 0;
                pos += 3;
                for (let i = 0; i < n; i++) {
                    dst.push(val);
                    val = (val + 1) & 0xff;
                }
                break;
            }
            case 0xf9: {
                requireBytes(raw, pos, 3, op);
                const n = (raw[pos + 1] ?? 0) + 4;
                let val = raw[pos + 2] ?? 0;
                pos += 3;
                for (let i = 0; i < n; i++) {
                    dst.push(val);
                    val = (val - 1) & 0xff;
                }
                break;
            }
            case 0xfa: {
                requireBytes(raw, pos, 4, op);
                const n = (raw[pos + 1] ?? 0) + 5;
                let val = raw[pos + 2] ?? 0;
                const step = raw[pos + 3] ?? 0;
                pos += 4;
                for (let i = 0; i < n; i++) {
                    dst.push(val);
                    val = (val + step) & 0xff;
                }
                break;
            }
            case 0xfb: {
                requireBytes(raw, pos, 5, op);
                const n = (raw[pos + 1] ?? 0) + 3;
                let val = (raw[pos + 2] ?? 0) | ((raw[pos + 3] ?? 0) << 8);
                const rawStep = raw[pos + 4] ?? 0;
                const s8 = rawStep < 128 ? rawStep : rawStep - 256;
                pos += 5;
                for (let i = 0; i < n; i++) {
                    dst.push(val & 0xff, (val >>> 8) & 0xff);
                    val = (val + s8) & 0xffff;
                }
                break;
            }
            case 0xfc: {
                requireBytes(raw, pos, 3, op);
                const p1 = raw[pos + 1] ?? 0;
                const b2 = raw[pos + 2] ?? 0;
                pos += 3;
                const n = (b2 >>> 4) + 4;
                const off = p1 | ((b2 & 0x0f) << 8);
                let t = dst.length - off;
                if (t - 1 < 0) {
                    throw new Error(`LoM 0xFC LZ back-reference underflow (off=${off}, len=${dst.length})`);
                }
                for (let i = 0; i < n; i++) {
                    dst.push(dst[t - 1] ?? 0);
                    t += 1;
                }
                break;
            }
            case 0xfd: {
                requireBytes(raw, pos, 3, op);
                const off = raw[pos + 1] ?? 0;
                const n = (raw[pos + 2] ?? 0) + 0x14;
                pos += 3;
                let t = dst.length - off;
                if (t - 1 < 0) {
                    throw new Error(`LoM 0xFD LZ back-reference underflow (off=${off}, len=${dst.length})`);
                }
                for (let i = 0; i < n; i++) {
                    dst.push(dst[t - 1] ?? 0);
                    t += 1;
                }
                break;
            }
            case 0xfe: {
                requireBytes(raw, pos, 2, op);
                const p1 = raw[pos + 1] ?? 0;
                pos += 2;
                const n = (p1 & 0x0f) + 3;
                const off = (p1 & 0xf0) >>> 1;
                let t = dst.length - off;
                if (t - 8 < 0) {
                    throw new Error(`LoM 0xFE LZ back-reference underflow (off=${off + 8}, len=${dst.length})`);
                }
                for (let i = 0; i < n; i++) {
                    dst.push(dst[t - 8] ?? 0);
                    t += 1;
                }
                break;
            }
            default:
                throw new Error(`LoM unknown compression opcode 0x${op.toString(16)}`);
        }
    }
    throw new Error('LoM 0x01 compressed stream ended without 0xFF terminator');
}

const US_DICT_SINGLE: Readonly<Record<number, string>> = {
    0x08: '  ',
    0x09: '   ',
    0x0a: '    ',
    0x13: ' ',
    0x14: ' the',
    0x15: ' you',
    0x16: 'in',
    0x17: ' to ',
    0x18: "'s ",
    0x1a: ' I ',
    0x1b: ' and ',
    0x1c: 'is ',
    0x1d: ' so',
    0x1e: ' it',
    0x7f: '"',
    0x80: ' ',
    0xc0: "'",
    0xdc: '|',
    0xde: '~',
    0xe0: 'O',
    0xe1: 'x',
    0xe2: '^',
    0xe3: '[]',
    0xe4: '<3',
    0xe5: '#',
};

const US_DICT_1F: Readonly<Record<number, string>> = {
    0x00: ' for',
    0x01: 'er ',
    0x02: 'ed ',
    0x03: 'ing ',
    0x04: ' of',
};

export function decodeLomText(bytes: Uint8Array, start = 0, maxBytes = bytes.length - start): string {
    const end = Math.min(bytes.length, start + maxBytes);
    let out = '';
    let i = start;
    while (i < end) {
        const b = bytes[i];
        if (b === undefined || b === 0x00 || b === 0x06) break;
        i += 1;
        if (b === 0x01 || b === 0x02) {
            out += ' ';
        } else if (b === 0x0b) {
            const count = Math.min(16, bytes[i] ?? 0);
            i += 1;
            out += ' '.repeat(count);
        } else if (b === 0x0d || b === 0x0e || b === 0x10 || b === 0x19) {
            i += 1;
        } else if (b === 0x12) {
            i += 2;
        } else if (b === 0x1f) {
            const sub = bytes[i] ?? 0xff;
            i += 1;
            out += US_DICT_1F[sub] ?? '';
        } else if (b >= 0x20 && b <= 0x7e) {
            out += String.fromCharCode(b);
        } else if (b >= 0x80 && b <= 0xde) {
            const mapped = US_DICT_SINGLE[b];
            out += mapped ?? String.fromCharCode(b - 0x60);
        } else if (b === 0xdf) {
            out += '"';
        } else {
            const mapped = US_DICT_SINGLE[b];
            if (mapped !== undefined) out += mapped;
        }
    }
    return out.replace(/\s+/g, ' ').trim();
}

export interface LomCdEntry {
    readonly lba: number;
    readonly size: number;
}

export interface LomCdIndex {
    getEntry(resourceId: number): LomCdEntry | null;
    readResource(resourceId: number): Uint8Array | null;
}

function decodeBcd(byte: number): number {
    return ((byte >>> 4) * 10) + (byte & 0x0f);
}

export function openLomCdIndex(disc: PsxDisc): LomCdIndex | null {
    const skcdFile = disc.findFile('SKCDPOSE.DAT');
    if (!skcdFile || skcdFile.size < 8) return null;
    const skcd = disc.readRange(skcdFile.lba, skcdFile.size);
    const view = new DataView(skcd.buffer, skcd.byteOffset, skcd.byteLength);
    const count = Math.floor(skcd.byteLength / 8);

    const getEntry = (resourceId: number): LomCdEntry | null => {
        if (resourceId < 0 || resourceId >= count) return null;
        const off = resourceId * 8;
        const mm = skcd[off] ?? 0;
        const ss = skcd[off + 1] ?? 0;
        const ff = skcd[off + 2] ?? 0;
        const mode = skcd[off + 3] ?? 0;
        const size = view.getInt32(off + 4, true);
        if (mode === 0 || size <= 0) return null;
        const lba = (decodeBcd(mm) * 60 + decodeBcd(ss)) * 75 + decodeBcd(ff) - 150;
        if (lba < 0) return null;
        return { lba, size };
    };

    return {
        getEntry,
        readResource(resourceId: number): Uint8Array | null {
            const entry = getEntry(resourceId);
            if (!entry) return null;
            return disc.readRange(entry.lba, entry.size);
        },
    };
}
