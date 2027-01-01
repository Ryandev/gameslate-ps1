import { createHash } from 'node:crypto';
import type { AssetOutput } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { buildBof4Part } from './assets.js';
import { openRom, ROM, wholeGame } from './disc.fixtures.js';
import { Bof4Disc } from './disc.js';
import { readEmiSome, type EmiPart } from './emi.js';
import { bof4FaceIcon, BOF4_FACES_ASSET, BOF4_IN_MENU, BOF4_IN_TALK, BOF4_SPEAKERS, isBof4Talk } from './faces.js';
import { BOF4_FACE } from './manual-text.js';
import { BOF4_PEOPLE } from './names.js';
import { BOF4_PLACES } from './places.js';
import { bof4Vram } from './textures.js';

/*
 * A line of the talk begins with 0x17, the face it is said with and that face's colours. With 0x40 the face is one of the party's own.
 * Two maps keep the same face in different places, so faces are told apart by what they look like.
 */
const [WORDS_AT, SAID_BY, OF_THE_PARTY, NUMBER] = [0x80010000, 0x17, 0x40, 0x1f];
/** The party's names are not written out: an order, and which of the seven. Here `<4>` is the fifth's. */
const NAME = new RegExp(`${String.fromCharCode(4)}([^ -~])`, 'g');
/** What isn't a letter is an order: a new line, a wait. */
const ORDERS = /[^ -~]+/g;
interface Line {
    readonly said: string;
    /** What the face looks like, or null for one of the party. */
    readonly face: string | null;
    /** Which of the menu's faces it is said with, for one of the party. */
    readonly party: number | null;
}
const lookOf = (out: AssetOutput | undefined): string => (out?.kind === 'image' ? createHash('sha256').update(out.pixels).digest('hex') : 'none');

function linesOf(parts: readonly EmiPart[]): Line[] {
    const words = Buffer.from(parts.find(part => part.to === WORDS_AT)?.bytes ?? []);
    if (words.length === 0 || !parts.some(part => part.isPicture)) return [];
    const video = bof4Vram(parts, []);
    const looks = new Map<string, string>();
    const starts = [...words.keys()].filter(at => words[at] === SAID_BY);
    return starts.map((at, i) => {
        const [who = 0, colours = 0] = [words[at + 1], words[at + 2]];
        const key = `${who & NUMBER} ${colours & NUMBER}`;
        if ((who & OF_THE_PARTY) === 0 && !looks.has(key)) {
            try {
                looks.set(key, lookOf(bof4FaceIcon('x', video, BOF4_IN_TALK, who & NUMBER, colours & NUMBER)));
            } catch {
                /* 0x17 turns up in other orders too, and those can name a place with nothing in it: no face, and no test asks for it */
                looks.set(key, 'nothing there');
            }
        }
        return { said: words.toString('latin1', at + 3, starts[i + 1] ?? words.length).replace(NAME, (_, which: string) => `<${which.charCodeAt(0)}>`).replace(ORDERS, ' '), face: who & OF_THE_PARTY ? null : (looks.get(key) ?? null), party: who & OF_THE_PARTY ? who & NUMBER : null };
    });
}

let read: ReturnType<typeof readAll> | undefined;
const all = (): ReturnType<typeof readAll> => (read ??= readAll());
function readAll() {
    const rom = openRom();
    const talks = new Map(BOF4_PLACES.flatMap(({ files }) => files).map(file => {
        const entry = rom.findFile(`BIN/WORLD/AREA${file}.EMI`);
        const parts = entry ? readEmiSome(file, (sector, bytes) => rom.readRange(entry.lba + sector, bytes), part => isBof4Talk(part) || part.to === WORDS_AT) : [];
        return [file, linesOf(parts)] as const;
    }));
    const icons = new Map(buildBof4Part(BOF4_FACES_ASSET, new Bof4Disc(rom)).map(out => [out.id.slice(BOF4_FACE.length), lookOf(out)]));
    return { talks, icons };
}
/** Each of these but null, the most frequent first. */
const mostOf = <Face>(faces: readonly (Face | null)[]): Face[] => {
    const often = new Map<Face, number>();
    for (const face of faces) if (face !== null) often.set(face, (often.get(face) ?? 0) + 1);
    return [...often].sort(([, a], [, b]) => b - a).map(([face]) => face);
};

describe.runIf(ROM)('BOF4-35: the faces, on the disc', () => {
    it('are each of somebody else', () => {
        expect(all().icons.size).toBe(15);
        expect(new Set(all().icons.values()).size).toBe(15);
    }, wholeGame);
    it.each(['Zig', 'Mami', 'Rasso', 'Elina', 'Marlok', 'Abbess', 'Yuna'])('is %s’s by who answers most when that name is called', name => {
        const { talks, icons } = all();
        const called = new RegExp(`[,.!] ?${name}[?!.,]|"${name}[.!?,]|Captain ${name}[?!]`);
        const answers = [...talks.values()].flatMap(lines => lines.flatMap(({ said }, i) => (called.test(said) ? [lines[i + 1]?.face ?? null] : [])));
        expect(answers.length).toBeGreaterThan(1);
        expect(mostOf(answers)[0]).toBe(icons.get(name.toLowerCase()));
    }, wholeGame);
    it.each([['Marlok', /I am Marlok/], ['Deis', /to call me Deis/]])('is %s’s by who gives that name as their own', (name, own) => {
        const { talks, icons } = all();
        const who = new Set([...talks.values()].flatMap(lines => lines.filter(({ said }) => own.test(said)).map(({ face }) => face)));
        expect([...who]).toEqual([icons.get(name.toLowerCase())]);
    }, wholeGame);
    /* The menu's faces lie in the order of the records, which is that of the names too. Two are left to that order and a look: the one who leads hardly speaks, and Ershin's name is mostly called by those who talk to somebody else. */
    const menuFace = (number: number): string => lookOf(bof4FaceIcon('x', bof4Vram(new Bof4Disc(openRom()).signs, []), BOF4_IN_MENU, number, number));
    it.each(['Nina', 'Ursula'])('is %s’s in the menu by who of the party gives that name as their own', name => {
        const { talks, icons } = all();
        const own = new RegExp(`(name is|I am) <${BOF4_PEOPLE.findIndex(who => who === name)}>`);
        const who = new Set([...talks.values()].flat().filter(({ said, party }) => party !== null && own.test(said)).map(({ party }) => party));
        expect([...who].map(number => menuFace(number ?? -1))).toEqual([icons.get(name.toLowerCase())]);
    }, wholeGame);
    it.each(['Cray', 'Scias', 'Ursula'])('is %s’s in the menu by who of the party answers most when that name is called', name => {
        const { talks, icons } = all();
        const called = new RegExp(`(["]|[,.!] ?)<${BOF4_PEOPLE.findIndex(who => who === name)}>[?!.,]`);
        const [most] = mostOf([...talks.values()].flatMap(lines => lines.flatMap(({ said }, i) => (called.test(said) ? [lines[i + 1]?.party ?? null] : []))));
        expect(menuFace(most ?? -1)).toBe(icons.get(name.toLowerCase()));
    }, wholeGame);
    it('is the chief’s in the camp by who talks most there: nobody calls that one by name', () => {
        const { talks, icons } = all();
        expect(mostOf((talks.get(BOF4_SPEAKERS.tarhn?.file ?? '') ?? []).map(({ face }) => face))[0]).toBe(icons.get('tarhn'));
    }, wholeGame);
});
