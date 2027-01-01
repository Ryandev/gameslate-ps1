import { guardNotNull } from '@mabelguide/sdk';
import type { PsxDisc } from '../psx-iso.js';
import { BOF4_GAME_PROGRAM, BOF4_NAMES, BOF4_PARTS } from './addresses.js';
import { Bof4Block } from './block.js';
import { readEmi, readEmiSome, type EmiPart } from './emi.js';
import { isBof4Talk } from './faces.js';
import { bof4FightsOf, BOF4_FIGHT_PART, readBof4Fight, type Bof4Foe } from './foes.js';
import { bof4GoalsOf, type Bof4Goal } from './goals.js';
import { bof4KeepersOf, BOF4_STOCK, type Bof4Keeper, type Bof4Stock } from './keepers.js';
import { bof4LooksIn, isBof4Look } from './looks.js';
import { bof4IdOf } from './places.js';
import { bof4Header, Bof4Program } from './program.js';
import { BOF4_SIGNS } from './signs.js';
import { bof4Vram } from './textures.js';
import { BOF4_LINES, Bof4Words } from './thing-rows.js';
import { bof4ThereIn, type Bof4There } from './there.js';
import { bof4ChestsOf, bof4FindsOf, Bof4Names, type Bof4Treasure } from './treasure.js';
import { bof4ExitsOf, type Bof4Exit } from './ways.js';

export type Bof4FightKind = 'chance' | 'story';
const fightFile = (of: Bof4FightKind, number: number): string => `BIN/BWORLD/${of === 'chance' ? 'AREAB' : 'BOSS'}${String(number).padStart(3, '0')}.EMI`;

/** A map as it lies on the disc: its ground, its pictures, and where its ways out lead. */
export class Bof4Map {
    readonly id: number;
    readonly block: Bof4Block;
    readonly program: Bof4Program;
    private readonly header: number;
    private seen: Uint16Array | null = null;

    constructor(readonly file: string, private readonly parts: readonly EmiPart[], game: Bof4Program) {
        const partAt = (to: number): Uint8Array => {
            const part = parts.find(p => p.to === to);
            guardNotNull(part, () => `${file} has nothing for ${to.toString(16)}`);
            return part.bytes;
        };
        this.id = bof4IdOf(file);
        this.block = new Bof4Block(file, partAt(BOF4_PARTS.block));
        this.program = new Bof4Program(file, partAt(BOF4_PARTS.program), BOF4_PARTS.program);
        const header = bof4Header(game, this.id);
        guardNotNull(header, () => `${file} has no lists`);
        this.header = header;
    }

    exits(section: number): Bof4Exit[] {
        return bof4ExitsOf(this.program, this.header, this.id, section);
    }
    there(section: number): Bof4There[] {
        return bof4ThereIn(this.program, this.header, section);
    }
    /** What can be picked up in a section of so many floors. */
    treasures(section: number, floors: number): Bof4Treasure[] {
        const finds = Array.from({ length: floors }, (_, floor) => bof4FindsOf(this.program, this.header, section, floor)).flat();
        return [...bof4ChestsOf(this.program, this.there(section)), ...finds];
    }

    keepers(section: number, stock: Bof4Stock, names: Bof4Names): Bof4Keeper[] {
        return bof4KeepersOf(this.program, this.there(section), stock, names);
    }

    /** Those by whom a step of the story ends, in a section of a place's map. */
    goals(section: number, place: string): Bof4Goal[] {
        return bof4GoalsOf(this.program, this.header, this.there(section), place);
    }

    /** The fights one meets by chance here, by their files' numbers. */
    get fights(): number[] {
        return bof4FightsOf(this.program, this.header);
    }

    get vram(): Uint16Array {
        this.seen ??= bof4Vram(this.parts, this.block.moving());
        return this.seen;
    }
}

/** The maps of a disc. Only the last is kept: together they would fill the sandbox. */
export class Bof4Disc {
    private last: Bof4Map | null = null;
    private own: Bof4Program | null = null;
    private called: Bof4Names | null = null;
    private told: Bof4Words | null = null;
    private sold: Bof4Stock | null = null;

    constructor(private readonly disc: Pick<PsxDisc, 'findFile' | 'readRange'>) {}

    private parts(path: string): EmiPart[] {
        const file = this.disc.findFile(path);
        guardNotNull(file, () => `the disc has no ${path}`);
        return readEmi(path, this.disc.readRange(file.lba, file.size));
    }

    /** The game's own program. */
    get game(): Bof4Program {
        if (this.own === null) {
            const [program] = this.parts(BOF4_GAME_PROGRAM.path);
            guardNotNull(program, 'the game’s own program is empty');
            this.own = new Bof4Program('the game', program.bytes, BOF4_GAME_PROGRAM.base);
        }
        return this.own;
    }
    /** The parts of the file that has the sheet of signs. */
    get signs(): EmiPart[] {
        return this.parts(BOF4_SIGNS.path);
    }
    /** The menu's lines about things. */
    get words(): Bof4Words {
        if (this.told === null) {
            const part = this.parts(BOF4_LINES.path).find(p => p.to === BOF4_LINES.to);
            guardNotNull(part, 'the disc has no lines about things');
            this.told = new Bof4Words(new Bof4Program('the menu’s lines', part.bytes, part.to), this.game, this.names);
        }
        return this.told;
    }

    map(file: string): Bof4Map {
        if (this.last?.file === file) return this.last;
        this.last = new Bof4Map(file, this.parts(`BIN/WORLD/AREA${file}.EMI`), this.game);
        return this.last;
    }

    private some(path: string, isWanted: Parameters<typeof readEmiSome>[2]): EmiPart[] {
        const file = this.disc.findFile(path);
        guardNotNull(file, () => `the disc has no ${path}`);
        return readEmiSome(path, (sector, bytes) => this.disc.readRange(file.lba + sector, bytes), isWanted);
    }
    /** Who stands in a fight: one met by chance, or one of the story's own. */
    foes(of: Bof4FightKind, number: number): Bof4Foe[] {
        const [part] = this.some(fightFile(of, number), ({ to }) => to === BOF4_FIGHT_PART);
        guardNotNull(part, () => `${fightFile(of, number)} has nobody in it`);
        return readBof4Fight(part.bytes);
    }
    /** How those in a fight are drawn. */
    looks(of: Bof4FightKind, number: number): ReturnType<typeof bof4LooksIn> {
        return bof4LooksIn(this.some(fightFile(of, number), isBof4Look));
    }
    /** The faces of those who talk on a map. */
    talk(file: string): EmiPart[] {
        return this.some(`BIN/WORLD/AREA${file}.EMI`, isBof4Talk);
    }

    /** The part of a file that has a list of so many bytes. */
    private program({ path, at, count, bytes }: (typeof BOF4_STOCK)[keyof typeof BOF4_STOCK]): Bof4Program {
        const part = this.parts(path).find(p => !p.isPicture && at >= p.to && at + count * bytes <= p.to + p.bytes.length);
        guardNotNull(part, () => `${path} has no list of stock`);
        return new Bof4Program(path, part.bytes, part.to);
    }
    get stock(): Bof4Stock {
        this.sold ??= { shops: this.program(BOF4_STOCK.shops), fish: this.program(BOF4_STOCK.fish) };
        return this.sold;
    }

    get names(): Bof4Names {
        if (this.called === null) {
            const part = this.parts(BOF4_NAMES.path)[BOF4_NAMES.part];
            guardNotNull(part, 'the disc has no names of things');
            this.called = new Bof4Names(part.bytes);
        }
        return this.called;
    }
}
