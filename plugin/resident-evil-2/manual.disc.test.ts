import path from 'node:path';
import { Bytes, isValidAssetOutput } from '@mabelguide/sdk';
import { beforeAll, describe, expect, it } from 'vitest';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { RE2_BUILDS } from './addresses.js';
import { buildRe2Part, openRe2Discs } from './assets.js';
import { DISCS, fileAt } from './discs.fixtures.js';
import { re2ItemPicture, re2ItemPictures, re2PictureFile, RE2_PICTURES_ASSET } from './item-pictures.js';
import { RE2_ITEMS } from './items.js';
import { RE2_CREATURES } from './notes/manual-creatures.js';
import { RE2_PAPER_NOTES } from './notes/manual-papers.js';
import { RE2_KEY_NOTES, RE2_SUPPLY_NOTES, RE2_WEAPON_NOTES } from './notes/manual-things.js';
import type { Re2StoryId } from './notes/shape.js';
import { RE2_CHAPTERS } from './notes/walkthrough.js';
import { re2PageOf } from './pages.js';
import { re2KnownIn } from './pins.js';
import { re2WorldOf, type Re2World } from './playthrough.fixtures.js';
import { readScreen, RUNS, snapshotsIn } from './runs.fixtures.js';
import { re2MayBe, type Re2Known } from './branches.js';
import { RE2_ROOM_HEADER_BYTES, RE2_STEP_BYTES, re2FoundIn, re2ScriptParts, re2ScriptsIn, type Re2Found } from './scripts.js';
import { re2RoomOf } from './steps.js';
import { re2ThingLabel } from './things.js';

/* What the Manual says of a thing, a creature and a paper, against the scripts of the rooms on the player's discs. */

const STORIES: readonly Re2StoryId[] = ['leon-a', 'claire-a', 'leon-b', 'claire-b'];
/** Steps of a script: is this carried, take it away, and put this creature here. */
const ASKS = 0x5e;
const TAKES = 0x62;
const CREATURE = { step: 0x44, kind: 3 } as const;

interface Room {
    readonly name: string;
    readonly character: 'leon' | 'claire';
    readonly asks: ReadonlySet<number>;
    readonly creatures: ReadonlySet<number>;
    readonly found: readonly Re2Found[];
}

function stepsIn(part: Bytes): Bytes[] {
    return re2ScriptsIn(part).flatMap(({ from, end }) => {
        const steps: Bytes[] = [];
        for (let at = from; at < end; ) {
            const bytes = RE2_STEP_BYTES[part.readUInt8(at)] ?? NaN;
            steps.push(part.subarray(at, at + bytes));
            at += bytes;
        }
        return steps;
    });
}

function roomsOn(disc: PsxDisc): Room[] {
    const character = RE2_BUILDS.find(b => b.id === disc.buildId)?.character;
    if (!character) throw new Error('not a disc of the game');
    return disc.listDir(character === 'leon' ? 'PL0/RDT' : 'PL1/RDT').flatMap(({ name, lba, size }): Room[] => {
        const room = /^ROOM([1-7][0-9A-F]{2})/i.exec(name)?.[1]?.toLowerCase();
        if (room === undefined) return [];
        const parts = re2ScriptParts(new Bytes(disc.readRange(lba, RE2_ROOM_HEADER_BYTES)), size).map(({ from, to }) => new Bytes(disc.readRange(lba, to - from, from)));
        const steps = parts.flatMap(stepsIn);
        const found = re2FoundIn(parts);
        const numbers = (kind: number, at: number): number[] => steps.filter(s => s.readUInt8(0) === kind).map(s => s.readUInt8(at));
        const keys = found.flatMap(f => (f.kind === 'door' ? [f.key] : []));
        return [{ name: room, character, asks: new Set([...numbers(ASKS, 1), ...numbers(TAKES, 1), ...keys]), creatures: new Set(numbers(CREATURE.step, CREATURE.kind)), found }];
    });
}

/** A thing the player can come by, and the mark that is set as they do, by its set. */
interface Way {
    readonly item: number;
    readonly mark: string;
}
const TAKEN_BANKS: ReadonlyMap<string, string> = new Map([['8', 'pickups'], ['34', 'latePickups']]);

/** What someone hands over in a script that the story starts, with the mark of a thing taken set beside it. */
function givenIn(world: Re2World, known: Re2Known): Way[] {
    type Act = NonNullable<ReturnType<Re2World['rooms']['get']>>[number];
    const isRun = ({ when }: Act): boolean =>
        re2MayBe(when.map(w => ({ isOther: w.isOther, tests: w.asks.map(a => (a.kind === 'mark' ? markAsked(a.mark, a.value) : null)) })), known);
    return [...world.rooms].flatMap(([room, acts]) =>
        acts.flatMap((act): Way[] => {
            if (act.kind !== 'gives' || !isRun(act)) return [];
            const isStarted = act.script === undefined || act.script < 2 || acts.some(a => a.kind === 'start' && a.starts === act.script && isRun(a));
            if (!isStarted) return [];
            const beside = acts.flatMap(a => (a.kind === 'set' && a.value === 1 && a.script === act.script && JSON.stringify(a.when) === JSON.stringify(act.when) ? [a.mark.split('/')] : []));
            const marks = beside.flatMap(([bank = '', mark]) => (TAKEN_BANKS.has(bank) ? [`${TAKEN_BANKS.get(bank)} ${mark}`] : []));
            return marks.length > 0 ? marks.map(mark => ({ item: act.item, mark })) : [{ item: act.item, mark: `none in ${room}` }];
        }),
    );
}
const markAsked = (key: string, value: number) => {
    const [bank = NaN, mark = NaN] = key.split('/').map(Number);
    return { bank, mark, value };
};

/** In a story whose scripts never hand it over: two are carried from the start, and the rest are the other scenario's (its rooms ask for them all the same). */
const NEVER_HAD: readonly string[] = [
    'lighter in leon-a', 'power-room-key in leon-a',
    'lockpick in claire-a', 'power-room-key in claire-a',
    'lighter in leon-b', 'cord in leon-b', 'mo-disk in leon-b',
    'lockpick in claire-b', 'cord in claire-b', 'mo-disk in claire-b',
];

/** Where on the game's screen the large picture is, and a step of the console's 32 shades. */
const LOOKED_AT = { x: 57, y: 88 } as const;
const SHADE = 8;

/** The main hall and the middle of the laboratory: the two rooms the words count a side from. */
const MIDDLE_ROOMS = ['200', '608'] as const;
const SIDES = [[/\bwest\b|\bleft\b/, -1], [/\beast\b|\bright\b/, 1]] as const;

/** Named alike by the game, or with a slip or a letter that says less than ours. */
const OWN_NAMES = ['Picture', 'Film', 'Mixed Herb', 'Precinct Key', 'Mugnum Parts'];

/** The names of the things in the disc's own program, by their numbers from 1: a letter is 36 below ours, and a name ends on 0xf7. */
function gameNamesOn(disc: PsxDisc): string[] {
    const LETTER = 36;
    const END = 0xf7;
    const program = Buffer.from(disc.exe.bytes);
    const first = program.indexOf(Buffer.from([...[...'Knife'].map(c => c.charCodeAt(0) - LETTER), END, 'H'.charCodeAt(0) - LETTER]));
    if (first < 0) throw new Error('no names');
    const names: string[] = [];
    for (let at = first; names.length < 99; ) {
        const end = program.indexOf(END, at);
        names.push([...program.subarray(at, end)].map(b => (b === 0 ? ' ' : b === 1 ? '.' : /[a-z]/i.test(String.fromCharCode(b + LETTER)) ? String.fromCharCode(b + LETTER) : '.')).join(''));
        at = end + 1;
    }
    return names;
}

const NOTES = [...RE2_WEAPON_NOTES, ...RE2_SUPPLY_NOTES, ...RE2_KEY_NOTES];
const numbersOf = (ids: readonly string[]): number[] => [...RE2_ITEMS].filter(([, id]) => ids.includes(id)).map(([number]) => number);
const idsOf = ({ item, also = [] }: (typeof NOTES)[number]): string[] => [item, ...also];

describe.runIf(DISCS.length > 0)('Resident Evil 2: the Manual, against the player’s discs', () => {
    const discs: PsxDisc[] = [];
    const rooms: Room[] = [];
    const worlds: Re2World[] = [];
    beforeAll(() => {
        discs.push(...DISCS.map(at => openPsxDisc(fileAt(at))).filter(d => d !== null && d !== undefined));
        rooms.push(...discs.flatMap(roomsOn));
        worlds.push(...discs.map(re2WorldOf));
    }, 120_000);

    /** The stories a disc's script may put a thing out in. */
    const storiesWith = (numbers: readonly number[], marks?: readonly number[]): Set<Re2StoryId> =>
        new Set(rooms.flatMap(({ character, found }) =>
            found
                .filter(f => f.kind === 'thing' && numbers.includes(f.item) && (marks === undefined || marks.includes(f.mark)))
                .flatMap(f => STORIES.filter(s => s.startsWith(character) && re2MayBe(f.when, re2KnownIn(character, s.endsWith('b') ? 'b' : 'a'))))));

    it('RE2-30: each room a thing is said to be for asks for it, or has the lock it opens', () => {
        const wrong = NOTES.flatMap(note => (note.askedIn ?? []).filter(room => !rooms.some(r => r.name === room && numbersOf(idsOf(note)).some(n => r.asks.has(n)))).map(room => `${note.item} in ${room}`));
        expect(rooms.length).toBeGreaterThan(200);
        expect(wrong).toEqual([]);
    });

    it('RE2-30: no key opens a door that its entry leaves out', () => {
        const isDoor = (n: number) => rooms.flatMap(r => r.found.flatMap(f => (f.kind === 'door' && f.key === n ? [r.name] : [])));
        const left = RE2_KEY_NOTES.flatMap(note => numbersOf(idsOf(note)).flatMap(isDoor).filter(room => !note.askedIn?.includes(room)).map(room => `${note.item} in ${room}`));
        expect([...new Set(left)]).toEqual([]);
    });

    it('RE2-29, RE2-30: a thing is listed in every story whose rooms put it out', () => {
        const wrong = NOTES.flatMap(note => [...storiesWith(numbersOf(idsOf(note)))].filter(s => note.stories && !note.stories.includes(s)).map(s => `${note.item} in ${s}`));
        /* the clock room's script puts out half a stone for both, and gives Leon a plug in its place as he comes for it */
        expect(wrong).toEqual(['jaguar-stone-left in leon-a', 'jaguar-stone-left in leon-b']);
    });

    it('RE2-30: each paper is in its room, by its own mark, in the stories that have it', () => {
        for (const { number, room, taken, stories } of RE2_PAPER_NOTES) {
            const marks = taken.flatMap(t => (t.kind === 'been' ? [] : [t.mark]));
            const inRoom = rooms.flatMap(r => r.found.flatMap(f => (f.kind === 'thing' && f.item === number ? [{ room: r.name, mark: f.mark }] : [])));
            expect(inRoom.some(f => f.room === room), String(number)).toBe(true);
            expect([...new Set(inRoom.map(f => f.mark))].sort(), String(number)).toEqual([...marks].sort());
            expect(taken.every(t => t.kind === (Number(room[0]) >= 5 ? 'latePickups' : 'pickups')), String(number)).toBe(true);
            expect([...storiesWith([number])].filter(s => !(stories ?? STORIES).includes(s)), String(number)).toEqual([]);
        }
    });

    it('RE2-30: every creature is in the rooms that have the player know it, and no kind in none', () => {
        const wrong = RE2_CREATURES.flatMap(({ id, kinds, metIn }) => [
            ...metIn.filter(room => !rooms.some(r => r.name === room && kinds.some(k => r.creatures.has(k)))).map(room => `${id} in ${room}`),
            ...kinds.filter(k => !rooms.some(r => r.creatures.has(k))).map(k => `${id} ${k}`),
        ]);
        expect(wrong).toEqual([]);
    });

    /** Every way a story's scripts have of handing a thing over: put out to be taken, or given by someone, with the mark each sets. */
    const waysIn = (story: Re2StoryId): Way[] => {
        const [character, scenario] = [story.startsWith('leon') ? 'leon' : 'claire', story.endsWith('b') ? 'b' : 'a'] as const;
        const known = re2KnownIn(character, scenario);
        const putOut = rooms.filter(r => r.character === character).flatMap(({ name, found }) =>
            found.flatMap(f => (f.kind === 'thing' && re2MayBe(f.when, known) ? [{ item: f.item, mark: `${Number(name[0]) >= 5 ? 'latePickups' : 'pickups'} ${f.mark}` }] : [])));
        return [...putOut, ...worlds.filter(w => w.character === character).flatMap(w => givenIn(w, known))];
    };

    it('RE2-51: the marks that tick a key are those of its own taking, in each story, and no other thing’s there', () => {
        const marksIn = (note: (typeof NOTES)[number], story: Re2StoryId): string[] =>
            (note.taken ?? []).filter(t => t.stories?.includes(story) ?? true).flatMap(t => (t.kind === 'been' ? [] : [`${t.kind} ${t.mark}`]));
        const noWay: string[] = [];
        const everywhere = new Map(RE2_KEY_NOTES.map(n => [n.item, new Set<string>()]));
        let held = 0;
        for (const story of STORIES) {
            const ways = waysIn(story);
            for (const note of RE2_KEY_NOTES.filter(n => n.stories?.includes(story) ?? true)) {
                const numbers = numbersOf(idsOf(note));
                const theirs = marksIn(note, story);
                const own = ways.filter(w => numbers.includes(w.item)).map(w => w.mark);
                own.forEach(m => everywhere.get(note.item)?.add(m));
                if (own.length === 0) noWay.push(`${note.item} in ${story}`);
                /* an entry for several things with no marks has no tick, and is named by the bag alone */
                if (note.title === undefined || note.taken) expect(own.filter(m => !theirs.includes(m)), `${note.item} in ${story}`).toEqual([]);
                expect(ways.filter(w => !numbers.includes(w.item) && theirs.includes(w.mark)).map(w => RE2_ITEMS.get(w.item) ?? w.item), `${note.item} in ${story}`).toEqual([]);
                held += own.length;
            }
        }
        expect(RE2_KEY_NOTES.flatMap(n => STORIES.flatMap(s => marksIn(n, s)).filter(m => !everywhere.get(n.item)?.has(m)).map(m => `${n.item} ${m}`))).toEqual([]);
        expect(noWay).toEqual(NEVER_HAD);
        expect(held).toBeGreaterThan(80);
    });

    it('RE2-38: a side named in words is that side of the middle on the Map', () => {
        const floors = openRe2Discs(discs)?.floors;
        if (!floors) throw new Error('no discs');
        const middleOf = (name: string): { readonly floor: number; readonly x: number } | null => {
            const page = re2PageOf({ ...re2RoomOf(name), level: 0, isScenarioB: false, cameFrom: 0, entry: 0, hasHappened: () => false });
            const piece = floors[page.floor]?.pieces[page.piece];
            return piece ? { floor: page.floor, x: piece.x + piece.width / 2 } : null;
        };
        const middles = MIDDLE_ROOMS.map(middleOf);
        const told = [...RE2_CHAPTERS.flatMap(c => c.steps), ...RE2_PAPER_NOTES].flatMap(({ room, place }) => {
            const side = SIDES.find(([word]) => word.test(place))?.[1];
            const [at, middle] = [middleOf(room), middles.find(m => m?.floor === middleOf(room)?.floor)];
            return side === undefined || !at || !middle ? [] : [{ place, isSo: Math.sign(at.x - middle.x) === side }];
        });
        expect(told.length).toBeGreaterThan(8);
        expect(told.filter(t => !t.isSo).map(t => t.place)).toEqual([]);
    });

    it('RE2-39: every thing has the name the game gives it, but for the ones the game shortens or shares', () => {
        const [disc] = discs;
        if (!disc) throw new Error('no disc');
        const bare = (name: string): string => name.toLowerCase().replace(/[^a-z]/g, '');
        const named = gameNamesOn(disc);
        expect(named).toHaveLength(99);
        const others = named.flatMap((name, i) => {
            const id = RE2_ITEMS.get(i + 1);
            return id === undefined || name.includes('.') || OWN_NAMES.includes(name) || bare(re2ThingLabel(id)).startsWith(bare(name)) ? [] : [`${name}: ${re2ThingLabel(id)}`];
        });
        expect(others).toEqual([]);
    });

    it('RE2-31: every thing has its picture, the same on both discs', () => {
        const [first, second] = discs.map(re2PictureFile);
        expect(first && second && Buffer.compare(Buffer.from(first), Buffer.from(second))).toBe(0);
        const opened = openRe2Discs(discs);
        if (!opened || !first) throw new Error('no discs');
        const pictures = buildRe2Part(RE2_PICTURES_ASSET, opened);
        expect(pictures).toEqual(re2ItemPictures(first));
        expect(pictures.map(p => p.id)).toEqual([...RE2_ITEMS.values()]);
        expect(pictures.filter(p => !isValidAssetOutput(p))).toEqual([]);
    });

    it('RE2-31: every picture is of the thing alone: nothing is left of the frame, and something is of the thing', () => {
        const [disc] = discs;
        if (!disc) throw new Error('no disc');
        const shown = re2ItemPictures(re2PictureFile(disc)).map(p => {
            if (p.kind !== 'image') throw new Error(`${p.id} is no picture`);
            const { width, height, pixels } = p;
            const clear = (i: number): boolean => pixels[4 * i + 3] === 0;
            const edge = Array.from({ length: width * height }, (_, i) => i).filter(i => i < width || i >= width * (height - 1) || i % width === 0 || i % width === width - 1);
            const drawn = Array.from({ length: width * height }, (_, i) => i).filter(i => !clear(i)).length / (width * height);
            return { id: p.id, edge: edge.filter(clear).length / edge.length, drawn };
        });
        expect(shown.filter(s => s.edge < 0.7 || s.drawn < 0.05 || s.drawn > 0.9)).toEqual([]);
    });

    it('RE2-31: the picture is the one the game shows when the thing is looked at', () => {
        const looked = snapshotsIn(RUNS).filter(s => s.seen?.picture !== undefined);
        const [disc] = discs;
        if (!disc) throw new Error('no disc');
        const file = re2PictureFile(disc);
        const pictures = [...RE2_ITEMS].map(([item, id]) => ({ id, ...re2ItemPicture(file, item) }));
        for (const { dir, where, seen } of looked) {
            const screen = readScreen(path.join(dir, 'screen.png'));
            const differs = (id: string): number => {
                const picture = pictures.find(p => p.id === id);
                if (!picture) throw new Error(`no picture ${id}`);
                const { width, height, pixels } = picture;
                const dots = Array.from({ length: width * height }, (_, i) => {
                    const shown = screen.rgbAt(LOOKED_AT.x + (i % width), LOOKED_AT.y + Math.floor(i / width));
                    return Math.max(...shown.map((v, c) => Math.abs(v - (pixels[4 * i + c] ?? NaN))));
                });
                return dots.filter(by => by > SHADE).length;
            };
            expect(differs(seen?.picture ?? ''), where).toBe(0);
            expect(pictures.filter(p => p.id !== seen?.picture && differs(p.id) === 0), where).toEqual([]);
        }
        expect(looked.length > 0).toBe(RUNS !== undefined);
    });
});