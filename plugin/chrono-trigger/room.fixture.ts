import { CT_DISC_OFFSETS } from './addresses.js';

/* A made-up room, packed as the disc packs one, for tests: nothing in it is the game's. */

/** `bytes` as the game's packing holds them with nothing repeated: eight at a time, plain. */
export function packed(bytes: readonly number[]): Uint8Array {
    const out: number[] = [];
    for (let i = 0; i < bytes.length; i += 8)
        out.push(0, ...Array.from({ length: 8 }, (_, k) => bytes[i + k] ?? 0));
    return Uint8Array.from([out.length & 0xff, out.length >>> 8, ...out, 0]);
}

/** A room's package holding these parts, by number. */
export function roomPackage(parts: Readonly<Record<number, readonly number[]>>): Uint8Array {
    const pkg = new Uint8Array(CT_DISC_OFFSETS.submapPackageBytes);
    const view = new DataView(pkg.buffer);
    let at = 0;
    for (let i = 0; i < 12; i++) {
        const part = parts[i];
        view.setUint16(CT_DISC_OFFSETS.submapTrailerOff + i * 2, part ? at : 0xffff, true);
        if (!part) continue;
        const bytes = packed(part);
        pkg.set(bytes, at);
        at += bytes.length;
    }
    return pkg;
}
