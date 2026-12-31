import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SUIKODEN2_SAVE } from './addresses.js';
import type { Suikoden2Area } from './area.js';
import { suikoden2Assets } from './assets.js';
import { openRom, ROM, romInput, SAVE, wholeGame } from './disc.fixtures.js';
import { Suikoden2Disc } from './disc.js';
import { suikoden2Text } from './names.js';
import { SUIKODEN2_PEOPLE } from './people.js';
import { SUIKODEN2_PLACES, SUIKODEN2_SCENES, suikoden2PlaceOf } from './places.js';
import { COMMAND2, CONDITION2, readSuikoden2Events, type Suikoden2Command } from './script.js';
import { SUIKODEN2_ROADS, SUIKODEN2_STEPS, type Suikoden2Step } from './story.js';

/* The story held to the player's own disc, and to a finished save. */
interface Scene {
    readonly file: string;
    readonly needs: readonly string[];
    /** What mustn't be set for it to begin. */
    readonly shutBy: readonly string[];
    readonly sets: readonly string[];
    readonly clears: readonly string[];
    readonly joins: readonly number[];
    readonly words: string;
}
const keyOf = (index: number, mask: number): string => `${index} ${mask}`;
const markOf = ({ index, mask }: Pick<Suikoden2Step, 'index' | 'mask'>): string => keyOf(index, mask);
/** Marks that a screen uses for itself, and that every other wipes: they say nothing of the story. */
const isPassing = (mark: string): boolean => /^([0-3]|4[5-8]|144|23[5-9]) /.test(mark);
const CLEAR = 0x0a;
/** Somebody's own mark is set, and which. */
const [PERSON, JOINS] = [0x54, 31];

/** Where in a command each thing that is said is, by its list and its line in it. */
function linesOf({ kind, args }: Suikoden2Command): [number, number][] {
    const FROM: Readonly<Record<number, number>> = { [COMMAND2.says]: 1, 0x17: 0, 0x1a: 0, 0x19: 2 };
    const from = FROM[kind];
    const pair = (i: number): [number, number] => [args[i] ?? 0, args[i + 1] ?? 0];
    if (from !== undefined) return [pair(from)];
    return kind === COMMAND2.choose ? Array.from({ length: args[2] ?? 0 }, (_, i) => pair(3 + 2 * i)) : [];
}
/** What a line says, in the letters the reader knows; the rest of its signs are gaps. */
function wordsAt({ file, textTables }: Suikoden2Area, [list, line]: [number, number]): string {
    const lines = file.findPointer(textTables + 4 * list);
    const at = lines === null ? null : file.findPointer(lines + 4 * line);
    if (at === null) return '';
    let words = '';
    for (let i = at; file.u8(i) !== 0; i++) words += file.u8(i) === 0x10 ? ' ' : (suikoden2Text(Uint8Array.of(file.u8(i))) ?? ' ');
    return words;
}

let read: readonly Scene[] | undefined;
function everyScene(): readonly Scene[] {
    if (read) return read;
    const disc = new Suikoden2Disc(openRom());
    read = [...SUIKODEN2_PLACES.flatMap(p => p.files), ...SUIKODEN2_SCENES].flatMap(file => {
        const area = disc.area(file);
        return area.screens().flatMap(screen => readSuikoden2Events(area, screen).map(({ begins, commands }): Scene => {
            const marks = (kind: number): string[] => commands.filter(c => c.kind === kind).map(c => keyOf(c.args[0] ?? 0, c.args[1] ?? 0));
            return {
                file,
                needs: begins.filter(c => c.kind === CONDITION2.isSet).map(c => keyOf(c.args[0] ?? 0, c.args[1] ?? 0)).filter(mark => !isPassing(mark)),
                shutBy: begins.filter(c => c.kind === CONDITION2.isClear).map(c => keyOf(c.args[0] ?? 0, c.args[1] ?? 0)),
                sets: marks(COMMAND2.set), clears: marks(CLEAR),
                joins: commands.filter(c => c.kind === PERSON && c.args[1] === JOINS).map(c => c.args[0] ?? 0),
                words: commands.flatMap(linesOf).map(line => wordsAt(area, line)).join(' '),
            };
        }));
    });
    return read;
}

/**
 * Every mark that must be set before each one can be, whichever scene sets it. Worked out from the top: each waits for
 * all others until a way to set it shows that it doesn't, so a round of scenes can't answer for itself.
 */
let waits: ReadonlyMap<string, ReadonlySet<string>> | undefined;
function waitsFor(mark: string): ReadonlySet<string> {
    waits ??= everyWait(everyScene());
    return waits.get(mark) ?? new Set();
}
/** `never` is a mark that isn't set on this road, so what asks for it doesn't come. */
function everyWait(scenes: readonly Scene[], never?: string): ReadonlyMap<string, ReadonlySet<string>> {
    const ways = new Map<string, (readonly string[])[]>();
    for (const { sets, needs } of scenes) for (const mark of new Set(sets)) if (!isPassing(mark) && mark !== never) ways.set(mark, [...(ways.get(mark) ?? []), needs]);
    /* a mark no scene can come to set is the program's own, and waits for nothing we know of */
    const can = new Set(scenes.flatMap(s => s.needs).filter(mark => !ways.has(mark) && mark !== never));
    for (let was = -1; was !== can.size; ) {
        was = can.size;
        for (const [mark, all] of ways) if (all.some(needs => needs.every(n => can.has(n)))) can.add(mark);
    }
    const found = new Map([...ways.keys()].filter(mark => can.has(mark)).map(mark => [mark, new Set(can)]));
    for (let changed = true; changed; ) {
        changed = false;
        for (const [mark, had] of found) {
            const each = (ways.get(mark) ?? []).filter(needs => needs.every(n => can.has(n))).map(needs => new Set(needs.flatMap(n => [n, ...(found.get(n) ?? [])])));
            const left = new Set([...had].filter(m => each.every(way => way.has(m))));
            if (left.size === had.size) continue;
            found.set(mark, left);
            changed = true;
        }
    }
    return found;
}

type Road = keyof typeof SUIKODEN2_ROADS;
/** What each mark waits for on one road: no scene of the other counts. */
function waitsOn(road: Road): ReadonlyMap<string, ReadonlySet<string>> {
    return everyWait(everyScene().filter(s => !NOBODY_COMES.has(s.file)), markOf(SUIKODEN2_ROADS[road === 'left' ? 'stayed' : 'left']));
}

const HQ = 'the headquarters';
/** The same place at another time of the story is the same place to a step. */
const plain = (id: string): string => SUIKODEN2_PLACES.find(p => p.id === id)?.name.replace(/ \(later.*\)$/, '') ?? id;
const whereOf = (file: string): string => (file.startsWith('VK') ? HQ : plain(suikoden2PlaceOf(file)?.id ?? file));
const whereIs = ({ at }: Suikoden2Step): string => (at === null ? HQ : plain(at));
const textOf = ({ title, text }: Suikoden2Step): string => `${title}. ${text}`;

/** Files that no way leads to: the makers' own rooms, which set and take back marks to try the story from the middle. */
const NOBODY_COMES = new Set(['VA04', 'VA12']);
/** Marks set in another place as well, each with why that is no earlier time. */
const ALSO_ELSEWHERE: ReadonlyMap<string, string> = new Map([
    ['step_sleep', 'a passing mark, which later screens use for their own ends, long after the camp'],
    ['step_wait', 'the scene at the gate is on a ground of its own'],
    ['step_city_fight', 'the fight is on a ground of its own'],
    ['step_last_answer', 'the other end of the story, which is over then too'],
]);
/** Where the scene of the look at Radat is. "Let's get out of here" sets its second end, and from then on a scene there walks the party out again. */
const TURNED_AWAY = ['VD05'];
/** Names a step uses though no scene behind the player has said them, each with why it may. */
const NOT_SAID_YET: ReadonlyMap<string, string> = new Map([
    ['step_flour: Mercenary Fortress', 'the fort he stands in, to tell the way from'],
    ['step_white_deer: White Deer Inn', 'the one house on the road, now that the gate stays shut'],
    ['step_camp: Muse-Highland Checkpoint', 'the border checkpoint that those in city hall tell him the way to'],
    ['step_forest_path: Path to Matilda', 'the one road to Matilda, which the plan has just named'],
    ['step_camus_asks: Muse-Matilda Checkpoint', 'the border where he has just seen the two armies'],
    ['step_drakemouth: Drakemouth Village', 'the first place on the one road to Tinto, where he has just been asked to go'],
    ['step_twin_head: Twin Head Pass', 'the next on that road'],
    ['step_mine: Tinto Mine', 'the mine he has just heard is the way in'],
]);

describe('SUIKO2-15: the story, on the disc', () => {
    it.runIf(ROM)('ends each step by a mark that a script sets in that place, and that none takes back', () => {
        const scenes = everyScene().filter(s => !NOBODY_COMES.has(s.file));
        const setIn = (step: Suikoden2Step): string[] => scenes.filter(s => s.sets.includes(markOf(step))).map(s => whereOf(s.file));
        expect(SUIKODEN2_STEPS.filter(step => !setIn(step).includes(whereIs(step))).map(s => `${s.id}: ${setIn(s).join()}`)).toEqual([]);
        expect(SUIKODEN2_STEPS.filter(step => setIn(step).some(place => place !== whereIs(step))).map(s => s.id)).toEqual([...ALSO_ELSEWHERE.keys()]);
        expect(SUIKODEN2_STEPS.filter(step => scenes.some(s => s.clears.includes(markOf(step)))).map(s => s.id)).toEqual(['step_sleep']);
        expect(SUIKODEN2_STEPS.filter(s => isPassing(markOf(s))).map(s => s.id)).toEqual(SUIKODEN2_STEPS.filter(s => s.isWiped).map(s => s.id));
        /* the reader does see a mark taken back */
        expect(scenes.flatMap(s => s.clears).filter(mark => !isPassing(mark)).length).toBeGreaterThan(50);
    }, wholeGame);

    it.runIf(ROM)('has no step wait for a later one, and opens the two roads in the one scene that ends the step before them', () => {
        const back = SUIKODEN2_STEPS.flatMap((step, i) => {
            const asked = waitsFor(markOf(step));
            return SUIKODEN2_STEPS.slice(i + 1).filter(later => asked.has(markOf(later))).map(later => `${step.id} ${later.id}`);
        });
        expect(back).toEqual([]);
        const fork = SUIKODEN2_STEPS.find(s => s.id === 'step_tinto_night');
        for (const mark of [fork, ...Object.values(SUIKODEN2_ROADS)]) expect(everyScene().filter(s => mark && s.sets.includes(markOf(mark))).map(s => s.file)).toEqual(['VG18']);
        for (const [road, mark] of Object.entries(SUIKODEN2_ROADS)) for (const step of SUIKODEN2_STEPS.filter(s => s.road === road)) expect(waitsFor(markOf(step)).has(markOf(mark)), step.id).toBe(true);
    }, wholeGame);

    it.runIf(ROM)('names somebody or somewhere only once a scene the player has come to has said it', () => {
        const scenes = everyScene();
        const names = [...new Set([
            ...SUIKODEN2_PEOPLE.filter(name => name !== '' && name !== 'Hero').map(name => (name === 'Tai Ho' ? name : (name.split(' ')[0] ?? name))),
            ...SUIKODEN2_PLACES.filter(p => !p.name.includes('(later')).map(p => p.name), 'Jowston Hill', 'Anabelle', 'Makai',
        ])];
        const saidAs = (name: string): RegExp => new RegExp(`\\b${name.replace(/^The | (Village|Pass|Mountain|Checkpoint)$/g, '').replace(/[^A-Za-z]+/g, '\\W+')}\\b`, 'i');
        const early: string[] = [];
        const told = new Set<string>();
        for (const [i, step] of SUIKODEN2_STEPS.entries()) {
            const before = SUIKODEN2_STEPS.slice(0, i);
            const [been, over] = [new Set(before.map(whereIs)), new Set<string>()];
            for (const s of before) for (const mark of [markOf(s), ...waitsFor(markOf(s))]) over.add(mark);
            for (const name of names.filter(n => !told.has(n) && new RegExp(`\\b${n}\\b`).test(textOf(step)))) {
                told.add(name);
                const said = saidAs(name);
                if (!scenes.some(s => been.has(whereOf(s.file)) && s.needs.every(n => over.has(n)) && said.test(s.words))) early.push(`${step.id}: ${name}`);
            }
        }
        expect(early).toEqual([...NOT_SAID_YET.keys()]);
        expect(told.size).toBeGreaterThan(45);
    }, wholeGame);

    it.runIf(ROM)('gives a second end to every step that nothing later asks for, and to no other', () => {
        for (const road of ['stayed', 'left'] as const) {
            const waits = waitsOn(road);
            const steps = SUIKODEN2_STEPS.filter(s => s.road === undefined || s.road === road);
            const passable = steps.slice(0, -1).filter((step, i) => !steps.slice(i + 1).some(later => waits.get(markOf(later))?.has(markOf(step))));
            /* the two that the camp's last mark ends have its second end */
            expect(passable.map(s => s.id), road).toEqual(steps.filter(s => s.or ?? s.isWiped).map(s => s.id));
            for (const step of passable) {
                if (!step.or || steps.some(s => step.or && markOf(s) === markOf(step.or))) continue;
                /* not the end of a step: then it shuts the step's own scene, and can't be set before the step is due */
                const second = markOf(step.or);
                const own = everyScene().filter(s => s.sets.includes(markOf(step)));
                expect(own.length, step.id).toBeGreaterThan(0);
                if (step.id === 'step_radat_look') expect(TURNED_AWAY.filter(file => everyScene().some(s => s.file === file && s.needs.includes(second) && !s.shutBy.includes(second)))).toEqual(TURNED_AWAY);
                else expect(own.filter(s => !s.shutBy.includes(second)), step.id).toEqual([]);
                const before = steps[steps.indexOf(step) - 1];
                expect(before && waits.get(second)?.has(markOf(before)), `${step.id}: ${second}`).toBe(true);
            }
        }
    }, 3 * wholeGame);

    it.runIf(ROM)('sends the player for somebody to the place where a scene has them join', () => {
        const places = [...new Set(SUIKODEN2_PLACES.map(p => plain(p.id)))].join('|');
        const people = SUIKODEN2_PEOPLE.filter(name => name !== '').join('|');
        const sent = SUIKODEN2_STEPS.flatMap(({ text }) => [...text.matchAll(new RegExp(`(${people}), [^.,]*\\b(${places}), comes if`, 'g'))].map(([, who = '', where = '']) => ({ who, where })));
        expect(sent.map(s => s.who)).toEqual(['Tai Ho', 'Amada']);
        for (const { who, where } of sent) expect(everyScene().filter(s => s.joins.includes(SUIKODEN2_PEOPLE.indexOf(who))).map(s => whereOf(s.file)), who).toContain(where);
    }, wholeGame);

    it.runIf(ROM)('gives the way to a place as it lies on the World Map', () => {
        const DEGREES: Readonly<Record<string, number>> = { north: 0, 'north-east': 45, east: 90, 'south-east': 135, south: 180, 'south-west': 225, west: 270, 'north-west': 315 };
        const HALF_A_QUARTER = 45;
        const inputs = [romInput()];
        const maps = suikoden2Assets.listAssets(inputs, 'files').assets.filter(a => a.id.startsWith('world-')).flatMap(a => suikoden2Assets.buildAsset(a.id, inputs));
        const parts = maps.flatMap(o => (o.kind === 'location' ? (o.location.map?.layers ?? []).map(l => l.landmarks.filter(p => p.id.startsWith('place_')).map(p => ({ name: p.label.replace(/^The | \(later.*\)$/g, ''), x: p.world[0], y: p.world[2] }))) : []));
        expect(parts.length).toBe(10);
        const places = SUIKODEN2_PLACES.filter(p => !p.name.includes('(later')).map(p => p.name).sort((a, b) => b.length - a.length).join('|');
        const wrong: string[] = [];
        let ways = 0;
        for (const step of SUIKODEN2_STEPS) {
            for (const [line, to = '', way = '', from = ''] of step.text.matchAll(new RegExp(`(${places}) is (north|south|east|west|north-east|north-west|south-east|south-west) of (?:the )?(${places})`, 'g'))) {
                ways++;
                const turns = parts.flatMap(pins => pins.filter(p => p.name === from).flatMap(a => pins.filter(p => p.name === to).map(b => (Math.atan2(b.x - a.x, a.y - b.y) * 180) / Math.PI)));
                const off = turns.map(turn => Math.abs(((turn - (DEGREES[way] ?? 0) + 540) % 360) - 180));
                if (off.length === 0 || Math.min(...off) > HALF_A_QUARTER) wrong.push(`${line}: ${off.map(Math.round).join()}`);
            }
            /* none slips by unread */
            const all = step.text.match(/\bis (north|south|east|west)(-east|-west)? of\b/g)?.length ?? 0;
            const known = [...step.text.matchAll(new RegExp(`(${places}) is [a-z-]+ of (?:the )?(${places})`, 'g'))].length;
            if (all !== known) wrong.push(`${step.id}: ${step.text}`);
        }
        expect(wrong).toEqual([]);
        expect(ways).toBeGreaterThan(20);
    }, wholeGame);

    it.runIf(SAVE)('has every step over in a finished save, but those after the last fight, and one road alone', () => {
        const [BLOCK, SAVED_FROM] = [0x2000, 0x280];
        const card = fs.readFileSync(SAVE ?? '');
        const from = BLOCK + SAVED_FROM + SUIKODEN2_SAVE.marks;
        const isOpen = ({ index, mask }: Pick<Suikoden2Step, 'index' | 'mask'>): boolean => ((card[from + index] ?? 0) & mask) === 0;
        const taken = isOpen(SUIKODEN2_ROADS.stayed) ? 'left' : 'stayed';
        expect(isOpen(SUIKODEN2_ROADS[taken])).toBe(false);
        const open = SUIKODEN2_STEPS.filter(s => isOpen(s) && (s.road === undefined || s.road === taken));
        expect(open.filter(s => !s.isWiped).map(s => s.id)).toEqual(['step_called', 'step_last_answer']);
        expect(SUIKODEN2_STEPS.filter(s => s.road !== undefined && s.road !== taken && !isOpen(s))).toEqual([]);
    });
});
