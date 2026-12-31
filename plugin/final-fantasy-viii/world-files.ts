import { guard, guardNotNull } from '@mabelguide/sdk';
import type { GroundCorner } from '../highest-ground.js';
import { emptyVram, loadVramBlock, VRAM } from '../psx-vram.js';
import type { Ff8Archive } from './archive.js';

/*
 * The World Map's own files: its ground (a piece of 8192 units a side at a time, each 4 by 4 blocks), the land's
 * pictures, and one file of everything else, with the sea's and the roads' among it. The layout is the FF8 Modding
 * Wiki's and ff8-decomp's (CC0), each checked on the discs. The story changes a few places: until then the
 * game puts other pieces there, which lie after the world's own.
 */
export const FF8_WORLD = { across: 32, down: 24, pieceUnits: 8192, west: -0x20000, north: -0x18000 } as const;
const SECTOR = 2048;
/** Where the world's program has the places the story changes (two corners, in pieces), and which piece stands there until then. */
const CHANGES = { placesAt: 0x2d9a0, count: 7, piecesAt: 0x2d9bc, pieceBytes: 6, pieceCount: 67 } as const;
/** Which of those places are still as they were, a bit each, by how far the world has come (ff8-decomp's). */
const STILL = [0x11d, 0x10d, 0x101, 0] as const;
/** Where the world's program lists its files: a place and a size for each. */
const FILES_AT = 0x2cca4;
const LISTED = { ground: 0, land: 2, rest: 4 } as const;
const PIECE = { bytes: 0x9000, blocks: 4, blockUnits: 2048 } as const;
const [FACE_BYTES, CORNER_BYTES] = [16, 8];
const LAND = { bytes: 0x12800, count: 20, tables: 20, pixels: 0x2020, side: 256, tableColours: 256 } as const;
/** Sections of the file of everything else. */
const SECTIONS = { count: 48, fightAreas: 0, fights: 3, laterFights: 5, landings: 8, pictures: 37, roads: 38 } as const;
const LANDING_BYTES = 12;
/** Which pictures a face takes its own from. */
const [KIND_BITS, SEA, ROAD] = [0x60, 0x40, 0x60];
const SEA_PICTURES = { column: 768, row: 256, tablesColumn: 768, tablesRow: 192 } as const;
const ROAD_PICTURES = { column: 832, row: 256, tablesRow: 240 } as const;

export interface Ff8WorldCorner extends GroundCorner {
    readonly u: number;
    readonly v: number;
}
export interface Ff8WorldFace {
    /** From the piece's north-west corner: x to the east, z to the south. */
    readonly corners: readonly [Ff8WorldCorner, Ff8WorldCorner, Ff8WorldCorner];
    readonly picture: number;
    readonly from: 'land' | 'sea' | 'road';
    readonly kind: number;
}

const viewOf = (bytes: Uint8Array): DataView => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** One piece's faces, out of its file. */
export function readFf8WorldPiece(piece: Uint8Array): Ff8WorldFace[] {
    const view = viewOf(piece);
    return Array.from({ length: PIECE.blocks ** 2 }, (_, i) => i).flatMap(block => {
        const at = view.getUint32(4 + 4 * block, true);
        const [faces, corners] = [view.getUint8(at), view.getUint8(at + 1)];
        const cornersAt = at + 4 + faces * FACE_BYTES;
        guard(cornersAt + corners * CORNER_BYTES <= piece.length, () => `block ${block} runs past its piece of the World Map`);
        const [west, north] = [(block % PIECE.blocks) * PIECE.blockUnits, Math.floor(block / PIECE.blocks) * PIECE.blockUnits];
        return Array.from({ length: faces }, (__, n): Ff8WorldFace => {
            const face = at + 4 + n * FACE_BYTES;
            const corner = (which: 0 | 1 | 2): Ff8WorldCorner => {
                const own = view.getUint8(face + which);
                guard(own < corners, () => `a face has corner ${own} of ${corners}`);
                const from = cornersAt + own * CORNER_BYTES;
                return { x: west + view.getInt16(from, true), height: 0 - view.getInt16(from + 2, true), z: north - view.getInt16(from + 4, true), u: view.getUint8(face + 6 + 2 * which), v: view.getUint8(face + 7 + 2 * which) };
            };
            const kindBits = view.getUint8(face + 14) & KIND_BITS;
            return { corners: [corner(0), corner(1), corner(2)], picture: view.getUint8(face + 12), from: kindBits === SEA ? 'sea' : kindBits === ROAD ? 'road' : 'land', kind: view.getUint8(face + 13) };
        });
    });
}

/** Where a field lets the player out onto the World Map. */
export interface Ff8Landing {
    readonly x: number;
    readonly height: number;
    readonly z: number;
}

/** What comes by chance in a part of the world, and the story's count from which its enemies may be named. */
export interface Ff8WorldFight {
    readonly region: string;
    readonly from: number;
    readonly numbers: readonly number[];
}
/** The World Map's parts by their number; two or three may be one country. */
const REGIONS: readonly { readonly name: string; readonly ids: readonly number[]; readonly from: number }[] = [
    { name: 'Balamb', ids: [0], from: 20 }, { name: 'Dollet', ids: [1], from: 290 }, { name: 'Timber', ids: [2], from: 290 }, { name: 'Galbadia', ids: [3, 4, 19], from: 350 },
    { name: 'Winhill', ids: [6], from: 750 }, { name: 'Centra', ids: [7], from: 750 }, { name: 'Trabia', ids: [8, 9, 17], from: 750 }, { name: 'Esthar', ids: [10, 11, 12, 13], from: 2000 },
    { name: 'Cactuar Island', ids: [14], from: 3300 }, { name: 'Island Closest to Hell', ids: [15], from: 3300 }, { name: 'Island Closest to Heaven', ids: [18], from: 3300 },
];
/** Esthar's own list once monsters have come down on it; its rows are counted from here. */
const LATER = { region: 10, firstRow: 80, name: 'Esthar, later', from: 3167 } as const;
const [AREA_BYTES, FIGHT_ROW] = [4, 16];

export class Ff8WorldFiles {
    private readonly rest: Uint8Array;
    private readonly land: DataView;
    private readonly video: Uint16Array;
    private readonly groundLba: number;
    private readonly program: DataView;

    constructor(private readonly archive: Pick<Ff8Archive, 'read' | 'worldProgram'>) {
        const program = viewOf(archive.worldProgram());
        this.program = program;
        const file = (n: number): { lba: number; size: number } => ({ lba: program.getUint32(FILES_AT + 8 * n, true), size: program.getUint32(FILES_AT + 8 * n + 4, true) });
        const [ground, land] = [file(LISTED.ground), file(LISTED.land)];
        guard(ground.size >= FF8_WORLD.across * FF8_WORLD.down * PIECE.bytes && land.size === LAND.count * LAND.bytes, 'the world’s program has no list of files where it should be');
        this.groundLba = ground.lba;
        this.land = viewOf(archive.read(land));
        this.rest = archive.read(file(LISTED.rest));
        this.video = this.readVideo();
    }

    private section(n: number): Uint8Array {
        const view = viewOf(this.rest);
        guard(n < SECTIONS.count, () => `the world has no section ${n}`);
        return this.rest.subarray(view.getUint32(4 * n, true), view.getUint32(4 * n + 4, true));
    }

    /** The sea's and the roads' pictures, laid out as in the console's memory. */
    private readVideo(): Uint16Array {
        const words = emptyVram();
        for (const n of [SECTIONS.pictures, SECTIONS.roads]) {
            const section = this.section(n);
            const view = viewOf(section);
            for (let i = 0; ; i++) {
                const at = view.getUint32(4 * i, true);
                if (at === 0) break;
                /* a table of colours, then the pixels */
                loadVramBlock(words, section, loadVramBlock(words, section, at + 8).end);
            }
        }
        return words;
    }

    /** Which piece stands at a place, at a stage of the world. */
    private pieceAt(column: number, row: number, stage: number): number {
        const own = row * FF8_WORLD.across + column;
        const [mask, { program }] = [STILL[stage] ?? 0, this];
        const isIn = (place: number): boolean => {
            const [from, to] = [0, 2].map(o => program.getInt16(CHANGES.placesAt + 4 * place + o, true));
            guard(from !== undefined && to !== undefined, 'a place has two corners');
            const { across } = FF8_WORLD;
            return column >= from % across && column <= to % across && row >= Math.floor(from / across) && row <= Math.floor(to / across);
        };
        if (!Array.from({ length: CHANGES.count }, (_, i) => i).some(i => ((mask >> i) & 1) === 1 && isIn(i))) return own;
        const at = Array.from({ length: CHANGES.pieceCount }, (_, i) => CHANGES.piecesAt + i * CHANGES.pieceBytes).find(a => program.getInt16(a, true) === own);
        guardNotNull(at, () => `no piece for the changed place ${own} of the World Map`);
        return program.getUint16(at + 2, true);
    }

    piece(column: number, row: number, stage: number): Ff8WorldFace[] {
        return readFf8WorldPiece(this.archive.read({ lba: this.groundLba + (this.pieceAt(column, row, stage) * PIECE.bytes) / SECTOR, size: PIECE.bytes }));
    }

    /** A face's colour at a spot of its picture, as the console holds it; 0 is nothing there. */
    colourAt({ from, picture }: Ff8WorldFace, u: number, v: number): number {
        const word = (column: number, row: number): number => this.video[row * VRAM.width + column] ?? 0;
        if (from === 'land') {
            const at = (picture >> 4) * LAND.bytes;
            const index = this.land.getUint8(at + LAND.pixels + v * LAND.side + u);
            return this.land.getUint16(at + LAND.tables + 2 * ((picture & 0xf) * LAND.tableColours + index), true);
        }
        if (from === 'sea') return word(SEA_PICTURES.tablesColumn + ((word(SEA_PICTURES.column + (u >> 1), SEA_PICTURES.row + v) >> (8 * (u & 1))) & 0xff), SEA_PICTURES.tablesRow + picture);
        return word(picture * 16 + ((word(ROAD_PICTURES.column + (u >> 2), ROAD_PICTURES.row + v) >> (4 * (u & 3))) & 0xf), ROAD_PICTURES.tablesRow);
    }

    /** What comes by chance on the World Map, by country. */
    fights(): Ff8WorldFight[] {
        const [areas, before, later] = [viewOf(this.section(SECTIONS.fightAreas)), viewOf(this.section(SECTIONS.fights)), viewOf(this.section(SECTIONS.laterFights))];
        const rowOf = (list: DataView, row: number): number[] => ((row + 1) * FIGHT_ROW <= list.byteLength && row >= 0 ? Array.from({ length: FIGHT_ROW / 2 }, (_, i) => list.getUint16(row * FIGHT_ROW + 2 * i, true)) : []);
        const count = areas.byteLength < AREA_BYTES ? 0 : Math.floor(areas.getUint32(0, true) / AREA_BYTES);
        guard(AREA_BYTES * (count + 1) <= areas.byteLength, () => `the World Map's ${count} kinds of ground don't fit their list`);
        const rows = Array.from({ length: count }, (_, i) => ({ region: areas.getUint8(AREA_BYTES * (i + 1)), row: areas.getUint16(AREA_BYTES * (i + 1) + 2, true) }));
        return [
            ...REGIONS.map(({ name, ids, from }) => ({ region: name, from, numbers: rows.filter(r => ids.includes(r.region)).flatMap(r => rowOf(before, r.row)) })),
            { region: LATER.name, from: LATER.from, numbers: rows.filter(r => r.region === LATER.region).flatMap(r => rowOf(later, r.row - LATER.firstRow)) },
        ];
    }

    /** Where each way out of the fields comes onto the World Map, by its number. */
    landings(): (Ff8Landing | null)[] {
        const section = this.section(SECTIONS.landings);
        const view = viewOf(section);
        return Array.from({ length: Math.floor(section.length / LANDING_BYTES) }, (_, i) => {
            const at = i * LANDING_BYTES;
            const [x, z, down] = [view.getInt32(at, true), view.getInt32(at + 4, true), view.getInt16(at + 8, true)];
            return x === 0 && z === 0 ? null : { x, height: 0 - down, z };
        });
    }
}
