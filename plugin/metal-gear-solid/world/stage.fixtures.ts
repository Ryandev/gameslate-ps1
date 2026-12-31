import type { PsxDisc } from '../../psx-iso.js';
import { MGS_CARD } from '../pins.js';
import { MGS_THING } from './place.js';
import { mgsNameCode } from './stage-files.js';
import { MGS_COMMAND } from './walk.js';

/* A made-up place, in the game's own formats: one room of 10 m by 8 with a crate in it. Nothing here is the game's. */
const SECTOR = 2048;
type Bytes = readonly number[];
const big = (value: number, bytes: number): number[] => Array.from({ length: bytes }, (_, i) => (value >>> (8 * (bytes - 1 - i))) & 0xff);
const little = (value: number, bytes: number): number[] => big(value, bytes).reverse();
const letters = (text: string, length = text.length): number[] => Array.from({ length }, (_, i) => text.charCodeAt(i) || 0);

/** The script's values and steps, as bytes. */
export const script = {
    number: (value: number): number[] => [0x09, ...big(value, 4)],
    name: (code: number): number[] => [0x06, ...big(code, 2)],
    proc: (code: number): number[] => [0x08, ...big(code, 2)],
    given: (index: number): number[] => [0x20, index],
    text: (text: string): number[] => [0x07, text.length + 1, ...letters(text), 0],
    kept: (code: number): number[] => big(code, 4),
    sign: (sign: number): number[] => [0x31, sign],
    sum: (...parts: Bytes[]): number[] => [0x30, parts.flat().length + 3, ...parts.flat(), 0x31, 0],
    block: (...steps: Bytes[]): number[] => [0x40, ...big(steps.flat().length + 3, 2), ...steps.flat(), 0],
    call: (proc: number, ...values: Bytes[]): number[] => [0x70, values.flat().length + 4, ...big(proc, 2), ...values.flat(), 0],
    command: (command: number, values: Bytes[], options: Readonly<Record<string, Bytes[]>> = {}): number[] => {
        const body = [...big(command, 2), 0, ...values.flat(), ...Object.entries(options).flatMap(([letter, list]) => [0x50, letter.charCodeAt(0), 0, ...list.flat()]), 0];
        return [0x60, ...big(body.length + 2, 2), ...body];
    },
    file: (main: Bytes, procs: ReadonlyMap<number, Bytes> = new Map()): Uint8Array => {
        const bodies = [...procs.values()].flat();
        let at = 0;
        const list = [...procs].flatMap(([name, body]) => {
            const row = [...big(name, 2), ...big(at, 2)];
            at += body.length;
            return row;
        });
        const table = [...list, 0, 0, 0, 0, ...bodies];
        return Uint8Array.from([...big(table.length, 4), ...table, ...big(main.length, 4), ...main]);
    },
} as const;
const { number, name, block, command, sum, kept, sign, text } = script;
export const spot = (x: number, y: number, z: number): number[][] => [number(x), number(y), number(z)];

const NAMES = { ground: 0x1111, crate: 0x2222, picture: 0x3333, walls: 0x4444, part: 0x5555, door: 0x6666, item: 0x7777 } as const;
export const MADE_UP = { ...NAMES, card: 3, doorAt: [0, 0, -4000], itemAt: [3000, 0, 2000], to: 's01a' } as const;
/** The room's sides, in millimetres. */
const ROOM = { left: -5000, right: 5000, near: -4000, far: 4000 } as const;

export const thing = (kind: number, own: number, options: Readonly<Record<string, Bytes[]>>): number[] => command(MGS_COMMAND.thing, [name(kind), name(own)], options);

export function madeUpScript(): Uint8Array {
    const opensIt = block(command(MGS_COMMAND.if, [sum(kept(MGS_CARD), number(MADE_UP.card), sign(14)), block(command(MGS_COMMAND.tell, [name(MADE_UP.door)]))]));
    const leaves = block(command(MGS_COMMAND.load, [text(MADE_UP.to)]));
    const trap = (box: string, body: Bytes): number[] => command(MGS_COMMAND.trap, [name(mgsNameCode(box)), number(0), number(0), body]);
    return script.file(
        block(
            command(MGS_COMMAND.mapDefine, [name(MADE_UP.part)], { h: [name(MADE_UP.walls), number(0)], k: [name(MADE_UP.ground)] }),
            command(MGS_COMMAND.map, [], { a: [name(MADE_UP.part)] }),
            thing(MGS_THING.wall, 1, { m: [name(MADE_UP.crate)], p: spot(-2000, 0, 0), d: spot(0, 0, 0) }),
            thing(MGS_THING.door, MADE_UP.door, { p: spot(...MADE_UP.doorAt), t: [number(2)] }),
            thing(MGS_THING.item, MADE_UP.item, { p: spot(...MADE_UP.itemAt), b: [number(1)], i: [number(13)] }),
            thing(MGS_THING.camera, 2, { p: spot(-4500, 2500, 3500) }),
            trap('opens', opensIt),
            trap('leaves', leaves),
        ),
    );
}

type Corner = readonly [x: number, y: number, z: number];
/** Faces lying flat at one height, each a rectangle with one picture on the whole of it. */
export function madeUpModel(faces: readonly { readonly left: number; readonly right: number; readonly near: number; readonly far: number; readonly y: number }[]): Uint8Array {
    /* round the face, with the clock seen from above */
    const corners = faces.flatMap(({ left, right, near, far, y }): Corner[] => [[left, y, near], [right, y, near], [right, y, far], [left, y, far]]);
    const start = 32 + 88;
    const lists = [
        corners.flatMap(corner => [...corner.flatMap(n => little(n, 2)), 0, 0]),
        faces.flatMap((_, i) => [4 * i, 4 * i + 1, 4 * i + 2, 4 * i + 3]),
        faces.flatMap(() => [0, 0, 255, 0, 255, 255, 0, 255]),
        faces.flatMap(() => little(MADE_UP.picture, 2)),
    ];
    const at = lists.map((_, i) => start + lists.slice(0, i).flat().length);
    const part = new Uint8Array(88);
    const row = (offset: number, value: number): void => part.set(little(value, 4), offset);
    row(4, faces.length);
    row(44, -1);
    row(52, corners.length);
    [56, 60, 76, 80].forEach((offset, i) => row(offset, at[i] ?? 0));
    return Uint8Array.from([...little(0, 4), ...little(1, 4), ...new Array<number>(24).fill(0), ...part, ...lists.flat()]);
}

/** The room's floor, the crate's own floor cut out of it by its four walls, and two named boxes by the far wall. */
export function madeUpWalls(version = 2): Uint8Array {
    const { left, right, near, far } = ROOM;
    const round = (l: number, r: number, n: number, f: number): (readonly [number, number, number, number])[] => [[l, n, r, n], [r, n, r, f], [r, f, l, f], [l, f, l, n]];
    const walls = [...round(left, right, near, far), ...round(-3000, -1000, -1000, 1000)].flatMap(([x0, z0, x1, z1]) => [x0, z0, 0, 3000, x1, z1, 0, 3000].flatMap(n => little(n, 2)));
    const corner = (x: number, z: number): number[] => [x, z, 0, 0].flatMap(n => little(n, 2));
    const floor = [...[0, 0, 0, 2, 0, 0, 0, 0].flatMap(n => little(n, 2)), ...corner(left, near), ...corner(right, near), ...corner(right, far), ...corner(left, far)];
    const box = (own: string, x: number): number[] => [x, 3000, 0, 0, x + 1000, 4000, 2000, 0].flatMap(n => little(n, 2)).concat(letters(own, 12), [0, 0, 0, 0]);
    const view = [...box('a view', 0).slice(0, 28), 0, 0xff, 0, 0];
    const boxes = [...box('opens', -500), ...box('leaves', 1000), ...view];
    const [wallsAt, floorsAt] = [48, 48 + walls.length];
    const boxesAt = floorsAt + floor.length;
    const marksAt = boxesAt + boxes.length;
    return Uint8Array.from([
        ...little(version, 2), ...new Array<number>(8).fill(0), ...little(1, 2), ...little(0, 4), ...little(24, 4), ...little(0, 4),
        ...[3, 8, 1, 0].flatMap(n => little(n, 2)), ...[wallsAt, floorsAt, boxesAt, marksAt].flatMap(n => little(n, 4)),
        ...walls, ...floor, ...boxes, ...new Array<number>(8).fill(0),
    ]);
}

/** A picture of 256 colours at most, squeezed as the game's are: each dot by its colour's number. */
export function madeUpPicture(dots: readonly (readonly number[])[], palette: readonly (readonly [number, number, number])[]): Uint8Array {
    const head = new Uint8Array(128);
    const row = (at: number, value: number): void => head.set(little(value, 2), at);
    row(8, (dots[0]?.length ?? 1) - 1);
    row(10, dots.length - 1);
    row(74, 12_345);
    row(76, 1);
    const colours = new Uint8Array(768);
    palette.forEach((colour, i) => colours.set(colour, 3 * i));
    return Uint8Array.from([...head, ...dots.flat(), 0x0c, ...colours]);
}

export interface MadeUpFile {
    readonly name: number;
    readonly kind: string;
    readonly bytes: Uint8Array;
}
const toSector = (bytes: Bytes): number[] => [...bytes, ...new Array<number>((SECTOR - (bytes.length % SECTOR)) % SECTOR).fill(0)];

/** A place as the disc has it: the first file in a list of its own, the rest kept together. */
export function madeUpStage([first, ...rest]: readonly MadeUpFile[]): Uint8Array {
    const tag = (own: number, group: string, kind: number, size: number): number[] => [...little(own, 2), group.charCodeAt(0), kind, ...little(size, 4)];
    const alone = first ? [...little(first.name, 2), first.kind.charCodeAt(0), 0, ...little(first.bytes.length, 4), ...first.bytes] : [];
    let at = 0;
    const together = rest.map(({ name: own, kind, bytes }) => {
        const row = tag(own, 'c', kind.charCodeAt(0), at);
        at += bytes.length;
        return row;
    });
    const tags = [...tag(0, 'n', 'n'.charCodeAt(0), alone.length), ...together.flat(), ...tag(0, 'c', 0xff, at), ...new Array<number>(8).fill(0)];
    const body = [...toSector(alone), ...toSector(rest.flatMap(f => [...f.bytes]))];
    const head = toSector([1, 0, 0, 0, ...tags]);
    head.splice(2, 2, ...little((head.length + body.length) / SECTOR, 2));
    return Uint8Array.from([...head, ...body]);
}

/** Two dots of colour, and a hole. */
export const MADE_UP_PICTURE = madeUpPicture([[1, 1], [2, 0]], [[0, 0, 0], [248, 0, 0], [0, 248, 0]]);
export const madeUpFiles = (): MadeUpFile[] => [
    { name: MADE_UP.picture, kind: 'p', bytes: MADE_UP_PICTURE },
    { name: MADE_UP.ground, kind: 'k', bytes: madeUpModel([{ ...ROOM, y: 0 }]) },
    { name: MADE_UP.crate, kind: 'k', bytes: madeUpModel([{ left: -1000, right: 1000, near: -1000, far: 1000, y: 1500 }]) },
    { name: MADE_UP.walls, kind: 'h', bytes: madeUpWalls() },
    { name: mgsNameCode('scenerio'), kind: 'g', bytes: madeUpScript() },
];

/** A disc with these places on it, and nothing else. */
export function madeUpDisc(places: readonly string[], files: readonly MadeUpFile[] = madeUpFiles()): PsxDisc {
    const stage = madeUpStage(files);
    const all = ['init', ...places];
    const rows = all.flatMap((id, i) => [...letters(id, 8), ...little(1 + (i * stage.length) / SECTOR, 4)]);
    const archive = Uint8Array.from([...toSector([...little(rows.length, 4), ...rows]), ...all.flatMap(() => [...stage])]);
    const lba = 100;
    const readRange = (sector: number, length: number): Uint8Array => archive.slice((sector - lba) * SECTOR, (sector - lba) * SECTOR + length);
    return {
        serial: 'SLUS-00594', buildId: 'SLUS-00594.b8fabd8e', volumeId: '', bootPath: '', sectorCount: 0,
        exe: { pc0: 0, loadAddress: 0, textSize: 0, crc32: 0, bytes: new Uint8Array() },
        findFile: path => (path === 'MGS/STAGE.DIR' ? { name: path, lba, size: archive.length, isDirectory: false } : null),
        readSector: sector => readRange(sector, SECTOR),
        readRange,
        listDir: () => [],
    };
}
