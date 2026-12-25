/**
 * Multi-chunk SNES-LZ decompressor matching `KOK.BIN @ 0x80103574`. Past `maxBytes` it stops, so
 * what it returns is longer than that when the whole is.
 */
export function decompressCtSnesLz(buf: Uint8Array, startOffset = 0, maxBytes = Infinity): Uint8Array {
    const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    let end = startOffset + 2 + view.getUint16(startOffset, true);
    const firstHdr = buf[end] ?? 0;
    const offBits = (firstHdr & 0xc0) !== 0 ? 11 : 12;
    const offMask = (1 << offBits) - 1;
    const out: number[] = [];
    let pos = startOffset + 2;
    let nextBits = 8;

    for (;;) {
        while (pos < end) {
            if (out.length > maxBytes) return Uint8Array.from(out);
            const flags = buf[pos] ?? 0;
            pos++;
            const nb = nextBits;
            nextBits = 8;
            for (let bit = 0; bit < nb; bit++) {
                if (((flags >>> bit) & 1) === 0) {
                    out.push(buf[pos] ?? 0);
                    pos++;
                } else {
                    const w = view.getUint16(pos, true);
                    pos += 2;
                    const count = (w >>> offBits) + 3;
                    const dist = w & offMask;
                    for (let c = 0; c < count; c++) {
                        const src = out.length - dist;
                        out.push(src >= 0 && src < out.length ? (out[src] ?? 0) : 0);
                    }
                }
            }
        }
        const hdr = buf[end] ?? 0;
        const tailBits = hdr & 0x3f;
        if (tailBits === 0) break;
        const nextU16 = view.getUint16(end + 1, true);
        pos = end + 3;
        end = startOffset + nextU16;
        nextBits = tailBits;
    }

    return Uint8Array.from(out);
}
