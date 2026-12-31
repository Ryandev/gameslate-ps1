import { guardNotNull } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { BOF4_GAME_PROGRAM, BOF4_PARTS } from './addresses.js';
import { Bof4Block } from './block.js';
import { readEmi, type EmiPart } from './emi.js';
import { bof4IdOf } from './places.js';
import { bof4Header, Bof4Program, exitsOf, type Bof4Exit } from './program.js';
import { bof4Vram } from './textures.js';

/** A map as it lies on the disc: its ground, its pictures, and where its ways out lead. */
export class Bof4Map {
    readonly id: number;
    readonly block: Bof4Block;
    private readonly program: Bof4Program;
    private seen: Uint16Array | null = null;

    constructor(readonly file: string, private readonly parts: readonly EmiPart[], private readonly game: Bof4Program) {
        const partAt = (to: number): Uint8Array => {
            const part = parts.find(p => p.to === to);
            guardNotNull(part, () => `${file} has nothing for ${to.toString(16)}`);
            return part.bytes;
        };
        this.id = bof4IdOf(file);
        this.block = new Bof4Block(file, partAt(BOF4_PARTS.block));
        this.program = new Bof4Program(file, partAt(BOF4_PARTS.program), BOF4_PARTS.program);
    }

    exits(section: number): Bof4Exit[] {
        const header = bof4Header(this.game, this.id);
        return header === null ? [] : exitsOf(this.program, header, section);
    }

    get vram(): Uint16Array {
        this.seen ??= bof4Vram(this.parts);
        return this.seen;
    }
}

/** The maps of a disc. Only the last is kept: together they would fill the sandbox. */
export class Bof4Disc {
    private last: Bof4Map | null = null;
    private game: Bof4Program | null = null;

    constructor(private readonly disc: Pick<PsxDisc, 'findFile' | 'readRange'>) {}

    private parts(path: string): EmiPart[] {
        const file = this.disc.findFile(path);
        guardNotNull(file, () => `the disc has no ${path}`);
        return readEmi(path, this.disc.readRange(file.lba, file.size));
    }

    map(file: string): Bof4Map {
        if (this.last?.file === file) return this.last;
        if (this.game === null) {
            const [program] = this.parts(BOF4_GAME_PROGRAM.path);
            guardNotNull(program, 'the game’s own program is empty');
            this.game = new Bof4Program('the game', program.bytes, BOF4_GAME_PROGRAM.base);
        }
        this.last = new Bof4Map(file, this.parts(`BIN/WORLD/AREA${file}.EMI`), this.game);
        return this.last;
    }
}
