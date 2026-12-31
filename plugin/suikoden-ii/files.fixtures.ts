import { packed } from '../suikoden/files.fixtures.js';

/* Made-up files in the game's layout: nothing here is off a disc. */
export const BASE = 0x8010dc50;
export const u16 = (n: number): number[] => [n & 0xff, (n >> 8) & 0xff];
export const u32 = (n: number): number[] => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff];

/** Lays parts one after the other, and gives each's address in memory. */
class Builder {
    private readonly bytes: number[] = [0, 0, 0, 0];

    add(part: readonly number[] | Uint8Array): number {
        while (this.bytes.length % 4 !== 0) this.bytes.push(0);
        const at = BASE + this.bytes.length;
        for (const byte of part) this.bytes.push(byte);
        return at;
    }
    table(pointers: readonly number[]): number {
        return this.add(pointers.flatMap(u32));
    }
    done(root: number): Uint8Array {
        this.bytes.splice(0, 4, ...u32(root));
        return Uint8Array.from(this.bytes);
    }
}
/** A packed block says how, after its length: nought is the first game's way. */
const packedAsBefore = (bytes: Uint8Array): number[] => {
    const one = packed(bytes);
    return [...one.slice(0, 4), 0, ...one.slice(4)];
};
const [SHEET, PALETTE] = [128, 256];
export const [RED, GREEN, BLUE, GREY] = [0x001f, 0x03e0, 0x7c00, 0x4210] as const;

export interface MadeUpFigure {
    readonly x: number;
    readonly y: number;
    readonly kind: number;
}
export interface MadeUpEvent {
    readonly begins: readonly number[];
    readonly script: readonly number[];
}
export interface MadeUpScreen {
    readonly width: number;
    readonly height: number;
    /** The nearest first. Nought is nothing; tile 1 is red, 2 green and in the way, 3 blue. */
    readonly layers: readonly (readonly number[])[];
    /** Counted from 1, as the file does. */
    readonly walkedOn: number;
    /** In halves of a tile, by the left and the foot of it: a grey block of a tile, in the way. */
    readonly things?: readonly { readonly x: number; readonly y: number; readonly layer: number }[];
    readonly events?: readonly MadeUpEvent[];
    readonly figures?: readonly MadeUpFigure[];
    /** The screen whose ground it is on, when not its own. */
    readonly on?: number;
}
export const END = [0xff, 0xfe] as const;
export const [PERSON, THING] = [1, 3] as const;

export function areaBytes(screens: readonly MadeUpScreen[]): Uint8Array {
    const file = new Builder();
    /* a sheet of 64 tiles, each all of the colour of its own number */
    const sheets = file.table([file.add(packedAsBefore(Uint8Array.from({ length: SHEET * SHEET }, (_, i) => ((i >> 11) << 3) | ((i >> 4) & 7))))]);
    const palettes = file.table([file.add(Array.from({ length: PALETTE }, (_, i) => [0, RED, GREEN, BLUE][i] ?? GREY).flatMap(u16))]);
    const [choices, blends] = [file.table([file.add(new Uint8Array(64))]), file.add([4, 0, 0, 0])];
    /* two bits a half, eight tiles across: all four halves of tile 2 are in the way */
    const wall = Uint8Array.from({ length: 64 }, (_, i) => (i === 1 || i === 5 ? 0b01010000 : 0));
    const walls = file.table([file.add(wall), file.add(new Uint8Array(64))]);
    const pieces = file.add([...u16(0), ...u16(-16 & 0xffff), 64, 0, 15, 15, 0, 0, 0, 0]);
    const look = file.add([...u16(1), ...u16(16), ...u16(16), 0, 0, ...u32(pieces), ...u32(0), ...u32(file.add([0xf0, 0, 0, 0]))]);
    const set = file.add([...u16(1), ...u16(1), ...new Uint8Array(20), ...u32(look), ...u32(file.add([1, 0, 0, 0, ...u32(file.add([0]))]))]);
    const grounds = screens.map(({ width, height, layers, walkedOn, things = [] }) => {
        const about = file.table(layers.map(() => file.add([0, 0, 0, 0, ...u16(width * 16), ...u16(height * 16), 0, 0, 0, 0])));
        const tiles = file.table(layers.map(layer => file.add(packedAsBefore(Uint8Array.from(layer.flatMap(u16))))));
        const standing = file.add(things.flatMap(({ x, y, layer }) => [...u16(x), ...u16(y), 0, 2, 4, 0, layer, 0]));
        return file.add([
            ...u16(width * 16), ...u16(height * 16), layers.length, walkedOn, 0, 0, ...u32(about), ...u32(1), ...u32(blends), ...u32(sheets), ...u32(tiles), ...u32(1),
            ...u32(palettes), ...u32(choices), ...u32(walls), ...u32(0), ...u32(0), ...u32(set), ...u32(things.length), ...u32(standing),
        ]);
    });
    const records = screens.flatMap(({ events = [], figures = [], on }, i) => {
        const own = events.flatMap(({ begins, script }) => [0, 0, 0, 0, ...u32(file.add([...begins, 0xff])), ...u32(file.add([...script, ...END]))]);
        const people = figures.flatMap(({ x, y, kind }) => [kind, ...new Uint8Array(11), ...u16(x), ...u16(y), 0, 0, 0, 0]);
        return [on ?? i, ...new Uint8Array(7), ...u16(figures.length), ...u16(events.length), ...u32(0), ...u32(file.add(people)), ...u32(file.add(own))];
    });
    const texts = file.add([0, 0, 0, 0]);
    return file.done(file.add([...u32(file.table([file.add(records), texts])), ...u32(screens.length), ...u32(file.table(grounds))]));
}
