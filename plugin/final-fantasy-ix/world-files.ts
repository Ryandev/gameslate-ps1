import { guard, guardNotNull } from '@mabelguide/sdk';
import type { GroundCorner } from '../highest-ground.js';
import { emptyVram, loadVramBlock, VRAM } from '../psx-vram.js';
import { FF9_FOLDER, readFf9Box, type Ff9Archive } from './archive.js';
import { FF9_WORLD, type Ff9World } from './world-times.js';

/*
 * The world's own ground, worked out from the disc itself: no public source describes it (README). One file holds
 * 24 blocks across by 20 down, each listed twice, for some have another form once the story has come to them;
 * `world-times.ts` says when. A block is four squares, west and east of the north then the south.
 * Its pictures are the ones every block shares, or its town's own, which a neighbour of the same town may hold.
 */
const SECTOR = 2048;
const LIST_AT = 4;
const SQUARE_UNITS = FF9_WORLD.blockUnits / 2;
const [SQUARE_LIST, CORNER_BYTES, FACE_BYTES] = [8, 8, 16];
export const ff9HasWorld = (archive: Ff9Archive, { files }: Ff9World): boolean => archive.filesIn(FF9_FOLDER.ground).some(f => f.id === files.ground && f.sectors > 0);
const MIXED_PART = 0x00;
/** A town's own pictures are given from the corner of the page nothing shared is on. */
const OWN_PAGE = 0xa0;
const TIM = 0x10;

export interface Ff9WorldCorner extends GroundCorner {
    readonly u: number;
    readonly v: number;
}
export interface Ff9WorldTriangle {
    readonly corners: readonly [Ff9WorldCorner, Ff9WorldCorner, Ff9WorldCorner];
    readonly page: number;
    readonly colours: number;
    /** What kind of ground; which numbers can be walked on no source says. */
    readonly kind: number;
    /** Which quarter of its block it is in: 0 north-west, 1 north-east, 2 south-west, 3 south-east. */
    readonly square: number;
    /** Which of its square's happenings it is the ground of, such as a way into a town; 0 for none. */
    readonly happens: number;
    /** It moves as water does: the sea, the shores, the rivers and falls. */
    readonly isWater: boolean;
}
export interface Ff9WorldBlock {
    readonly triangles: readonly Ff9WorldTriangle[];
    /** The pictures of its own; null when it uses the shared ones only. */
    readonly own: Uint16Array | null;
}

const viewOf = (bytes: Uint8Array): DataView => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** A pack: how many, where each starts, then the things themselves. */
function pictureVideo(pack: Uint8Array): Uint16Array {
    const words = emptyVram();
    const view = viewOf(pack);
    const count = view.getUint32(0, true);
    guard(4 + 4 * count <= pack.length, 'a pack of pictures ends inside its list');
    for (let i = 0; i < count; i++) {
        const picture = pack.subarray(view.getUint32(4 + 4 * i, true));
        guard(picture[0] === TIM, () => `picture ${i} of a pack begins with ${picture[0]}`);
        loadVramBlock(words, picture, loadVramBlock(words, picture, 8).end);
    }
    return words;
}

function fileOf(archive: Ff9Archive, folder: number, id: number): Uint8Array {
    const file = archive.filesIn(folder).find(f => f.id === id);
    guardNotNull(file, `folder ${folder} of this disc has no file ${id}`);
    return archive.read(file);
}

function sharedPack(archive: Ff9Archive, shared: number, id: number): Uint8Array {
    const pack = readFf9Box(fileOf(archive, FF9_FOLDER.shared, shared)).find(p => p.kind === MIXED_PART)?.things.find(t => t.id === id);
    guardNotNull(pack, `the world’s shared file has no pack ${id}`);
    return pack.bytes;
}
/** What the world says of its areas: their names, and the battles in them. */
export const readFf9AreaPack = (archive: Ff9Archive, { files: { shared, areas } }: Ff9World): Uint8Array => sharedPack(archive, shared, areas);

export function readFf9SharedPictures(archive: Ff9Archive, { files: { shared, pictures } }: Ff9World): Uint16Array {
    return pictureVideo(sharedPack(archive, shared, pictures));
}

function squareAt(block: Uint8Array, at: number, square: number): Ff9WorldTriangle[] {
    const view = viewOf(block);
    const [corners, faces, cornersAt, facesAt] = [view.getUint8(at), view.getUint16(at + 2, true), view.getUint32(at + 4, true), view.getUint32(at + 8, true)];
    guard(facesAt + faces * FACE_BYTES <= block.length, () => `a square’s ${faces} faces run past its block`);
    const [west, north] = [(square % 2) * SQUARE_UNITS, Math.floor(square / 2) * SQUARE_UNITS];
    return Array.from({ length: faces }, (_, i) => {
        const face = facesAt + i * FACE_BYTES;
        const corner = (which: number, spot: number): Ff9WorldCorner => {
            const n = view.getUint8(face + which);
            guard(n < corners, () => `a face has corner ${n} of ${corners}`);
            const from = cornersAt + n * CORNER_BYTES;
            return { x: west + view.getInt16(from, true), height: 0 - view.getInt16(from + 2, true), z: north - view.getInt16(from + 4, true), u: view.getUint8(face + spot), v: view.getUint8(face + spot + 1) };
        };
        return {
            corners: [corner(0, 4), corner(1, 8), corner(2, 12)] as const,
            colours: view.getUint16(face + 6, true),
            page: view.getUint16(face + 10, true),
            kind: (view.getUint16(face + 14, true) >> 2) & 0x3f,
            square,
            happens: view.getUint16(face + 14, true) >> 14,
            isWater: (view.getUint8(face + 3) & 1) !== 0,
        };
    });
}

interface Listed {
    readonly from: number;
    readonly ground: number;
    readonly pictures: number;
}

/** The world's ground, a block at a time. Null for a block that is all sea. */
export class Ff9WorldGround {
    private readonly owners = new Map<number, Uint16Array>();

    /** `changed` has the blocks, by their place in the list, that the story has given their other form. */
    constructor(private readonly file: Uint8Array, private readonly changed: ReadonlySet<number> = new Set()) {
        const view = viewOf(file);
        guard(view.getUint16(0, true) === FF9_WORLD.across && view.getUint16(2, true) === FF9_WORLD.down, 'the world isn’t 24 blocks by 20');
    }

    private listed(column: number, row: number): Listed {
        const block = row * FF9_WORLD.across + column;
        const at = LIST_AT + 8 * block + (this.changed.has(block) ? 4 : 0);
        const view = viewOf(this.file);
        return { from: view.getUint16(at, true), ground: view.getUint8(at + 2), pictures: view.getUint8(at + 3) };
    }

    private bytesOf({ from, ground, pictures }: Listed): Uint8Array {
        guard((from + ground + pictures) * SECTOR <= this.file.length, () => `a block at ${from} runs past the world`);
        return this.file.subarray(from * SECTOR, (from + ground + pictures) * SECTOR);
    }

    /** Its town's pictures, its own or the nearest block's of the same town. */
    private ownPictures(column: number, row: number): Uint16Array | null {
        const town = this.bytesOf(this.listed(column, row))[2];
        const near = Array.from({ length: FF9_WORLD.across * FF9_WORLD.down }, (_, i) => ({ i, column: i % FF9_WORLD.across, row: Math.floor(i / FF9_WORLD.across) }))
            .filter(b => {
                const listed = this.listed(b.column, b.row);
                return listed.pictures > 0 && this.bytesOf(listed)[2] === town;
            })
            .map(b => ({ ...b, away: (b.column - column) ** 2 + (b.row - row) ** 2 }))
            .sort((a, b) => a.away - b.away)[0];
        if (near === undefined) return null;
        const known = this.owners.get(near.i);
        if (known) return known;
        const block = this.bytesOf(this.listed(near.column, near.row));
        const words = pictureVideo(block.subarray(viewOf(block).getUint32(4, true)));
        this.owners.set(near.i, words);
        return words;
    }

    block(column: number, row: number): Ff9WorldBlock | null {
        const listed = this.listed(column, row);
        if (listed.ground === 0) return null;
        const bytes = this.bytesOf(listed);
        const view = viewOf(bytes);
        const triangles = Array.from({ length: view.getUint8(0) }, (_, square) => squareAt(bytes, view.getUint32(SQUARE_LIST + 4 * square, true), square)).flat();
        return { triangles, own: triangles.some(t => t.page === OWN_PAGE) ? this.ownPictures(column, row) : null };
    }
}

export const isOwnPicture = (triangle: Ff9WorldTriangle): boolean => triangle.page === OWN_PAGE;

/** The colour at (u, v) of a face's picture: always 256 colours. */
export function ff9ColourAt(words: Uint16Array, { page, colours }: Pick<Ff9WorldTriangle, 'page' | 'colours'>, u: number, v: number): number {
    const at = (((page >> 4) & 1) * 256 + v) * VRAM.width + (page & 0xf) * 64 + (u >> 1);
    const index = ((words[at] ?? 0) >> (8 * (u & 1))) & 0xff;
    return words[(colours >> 6) * VRAM.width + (colours & 0x3f) * 16 + index] ?? 0;
}

export const openFf9World = (archive: Ff9Archive, { files, changed }: Pick<Ff9World, 'files' | 'changed'>): Ff9WorldGround => new Ff9WorldGround(fileOf(archive, FF9_FOLDER.ground, files.ground), changed);
