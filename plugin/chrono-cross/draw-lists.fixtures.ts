/** One shape or sprite the console was told to draw, its words as they lie in memory. */
export interface DrawnShape {
    readonly kind: number;
    readonly words: readonly number[];
}

const END = 0xffffff;
const MOST_LINKS = 60_000;
/** A frame's list has at least this many links; a shorter chain is something else in memory. */
const LEAST_LINKS = 500;
const WORDS_MOST = 16;

function wordsIn(kind: number): number {
    const [isShaded, isQuad, isTextured] = [(kind >> 4) & 1, (kind >> 3) & 1, (kind >> 2) & 1];
    if (kind >= 0x20 && kind < 0x40) return 1 + (3 + isQuad) * (1 + isTextured) + (isShaded ? 2 + isQuad : 0);
    if (kind >= 0x60 && kind < 0x80) return 2 + isTextured + (((kind >> 3) & 3) === 0 ? 1 : 0);
    if (kind === 0x02) return 3;
    return kind >= 0x40 && kind < 0x60 ? WORDS_MOST + 1 : 1;
}

/**
 * The longest list of shapes left in a snapshot's memory: the console draws from chains of packets,
 * each naming the next, so a frame's is the longest chain nothing else leads into.
 */
export function longestDrawList(ram: Uint8Array): DrawnShape[] {
    const view = new DataView(ram.buffer, ram.byteOffset, ram.byteLength);
    const words = Uint32Array.from({ length: ram.length >> 2 }, (_, i) => view.getUint32(4 * i, true));
    const nextOf = (i: number): number => {
        const at = (words[i] ?? 0) & END;
        if (at === END) return -1;
        return at & 3 || at >= ram.length ? -2 : at >> 2;
    };
    const [unknown, broken] = [-1, 0];
    const links = new Int32Array(words.length).fill(unknown);
    const isLedTo = new Uint8Array(words.length);
    for (let i = 0; i < words.length; i++) {
        const chain: number[] = [];
        let at = i;
        while (at >= 0 && links[at] === unknown && chain.length < MOST_LINKS) {
            links[at] = broken;
            chain.push(at);
            at = nextOf(at);
        }
        let length = at === -1 ? 1 : at < 0 ? broken : (links[at] ?? broken);
        for (const link of chain.reverse()) {
            length = length === broken || (words[link] ?? 0) >>> 24 > WORDS_MOST ? broken : length + 1;
            links[link] = length;
        }
    }
    links.forEach((length, i) => {
        const next = nextOf(i);
        if (length !== broken && next >= 0) isLedTo[next] = 1;
    });
    const head = links.reduce((best, length, i) => (length > LEAST_LINKS && !isLedTo[i] && length > (links[best] ?? 0) ? i : best), -1);
    const shapes: DrawnShape[] = [];
    for (let at = head; at >= 0; at = nextOf(at)) {
        const count = (words[at] ?? 0) >>> 24;
        for (let k = 1; k <= count; ) {
            const kind = (words[at + k] ?? 0) >>> 24;
            const length = wordsIn(kind);
            if (kind >= 0x20 && kind < 0x80) shapes.push({ kind, words: [...words.subarray(at + k, at + k + length)] });
            k += length;
        }
    }
    return shapes;
}
