import fs from 'node:fs';
import { guard, guardNotNull } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import * as known from './addresses.js';
import type { SuikodenArea } from './area.js';
import { suikodenAssets } from './assets.js';
import { openRom, ROM, romInput, SAVE, wholeGame } from './disc.fixtures.js';
import { SuikodenDisc } from './disc.js';
import { SUIKODEN_PEOPLE, SUIKODEN_STARS } from './names.js';
import { suikodenPlaceOf, SUIKODEN_PLACES } from './places.js';
import { readSuikodenRaw } from './raw.js';
import { SUIKODEN_RECRUITS } from './recruits.js';
import { CONDITION, readSuikodenEvents } from './script.js';
import { SUIKODEN_STEPS, type SuikodenStep } from './story.js';
import { SUIKODEN_MARKS_FROM } from './visited.js';

/* The story held to the player's own disc, and to a finished save. */
const COMMAND = { text: 0x04, set: 0x09, areaText: 0x1c, clear: 0x29, recruit: 0x45, house: 0x4b } as const;

/** What a script says, in the game's own letters; the rest of its signs are left as gaps. */
function wordsAt(file: SuikodenArea['file'], from: number): string {
    const [SKIP_ONE, SKIP_TWO] = [new Set([4, 5, 6, 8]), 7];
    let words = '';
    for (let at = from; file.u8(at) !== 0; at++) {
        const sign = file.u8(at);
        if (sign >= 0x11 && sign <= 0x2a) words += String.fromCharCode(97 + sign - 0x11);
        else if (sign >= 0x2b && sign <= 0x44) words += String.fromCharCode(65 + sign - 0x2b);
        else words += ' ';
        if (SKIP_ONE.has(sign)) at++;
        if (sign === SKIP_TWO) at += 2;
    }
    return words;
}

interface Scene {
    readonly file: string;
    /** The marks it waits for: to begin, and for whoever it is about to be there. */
    readonly needs: readonly string[];
    readonly sets: readonly string[];
    readonly clears: readonly string[];
    readonly words: string;
    /** Whom it takes in: it says so, or gives them their spot in the headquarters. */
    readonly joins: readonly number[];
    /** Whether it waits for the player to talk to somebody. */
    readonly isAsked: boolean;
}
const keyOf = (index: number, mask: number): string => `${index} ${mask}`;
const markOf = ({ offset, bit }: SuikodenStep): string => keyOf(offset - SUIKODEN_MARKS_FROM, 1 << bit);

function scenesOf(area: SuikodenArea, screen: number): Scene[] {
    const { file } = area;
    const entry = area.screenTable + 16 * screen;
    const from = file.findPointer(entry) ?? 0;
    const args = [0, 2, 2, 0, 1, 0, 0, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 2, 2, 1, 1, 1, 1, 1];
    return readSuikodenEvents(area, screen).map(({ number, isPerson, begins, commands }): Scene => {
        const shown: string[] = [];
        for (let at = isPerson ? (file.findPointer(from + 0x18 * number + 0xc) ?? -1) : -1; at >= 0 && file.u8(at) !== 6; at += 1 + (args[file.u8(at)] ?? 0)) if (file.u8(at) === CONDITION.isSet) shown.push(keyOf(file.u8(at + 1), file.u8(at + 2)));
        const marks = (kind: number): string[] => commands.filter(c => c.kind === kind).map(c => keyOf(c.args[0] ?? 0, c.args[1] ?? 0));
        const said = commands.flatMap(({ kind, args: [, a = 0, b = 0] }): number[] => {
            const table = kind === COMMAND.areaText ? area.textTable : kind === COMMAND.text && a !== 0xff ? file.findPointer(entry + 0xc) : null;
            if (table === null) return [];
            const list = file.findPointer(table + 4 * a);
            const at = kind === COMMAND.areaText && list !== null ? file.findPointer(list + 4 * b) : list;
            return at === null ? [] : [at];
        });
        const joins = commands.flatMap(({ kind, args: c }) => (kind === COMMAND.recruit ? [c.at(-1) ?? 0] : kind === COMMAND.house && (c[0] ?? 0) < 3 ? [c[1] ?? 0] : []));
        const needs = [...begins.filter(c => c.kind === CONDITION.isSet).map(c => keyOf(c.args[0] ?? 0, c.args[1] ?? 0)), ...shown];
        return { file: file.name, needs, sets: marks(COMMAND.set), clears: marks(COMMAND.clear), words: said.map(at => wordsAt(file, at)).join(' '), joins, isAsked: begins.some(c => c.kind === CONDITION.talk) };
    });
}

/** Names a step uses though no scene behind the player has said them, each with why it may. */
const NOT_SAID_YET: ReadonlyMap<string, string> = new Map([
    ['step_lenankamp: Viktor', 'he is in the party from the step before, and the menu shows his name'],
    ['step_dwarves: Dwarf Trail', 'the only road to the dwarves, where the elf has just asked to be taken'],
    ['step_rapids: Teien', 'the towns the freed lands open: its people send the player there, whether he asks them or not'],
    ['step_factory: Kirov', 'the only road to the factory he has just been told of'],
    ['step_joshua: Dragon Knights’ Fortress', 'the Dragon Knights were the plan; where they live is behind the den the player has just come through'],
    ['step_checkpoint: Northern Checkpoint', 'the battle he has just given the order for'],
]);

let read: readonly Scene[] | undefined;
function everyScene(): readonly Scene[] {
    if (read) return read;
    const disc = new SuikodenDisc(openRom());
    read = SUIKODEN_PLACES.flatMap(p => p.files).flatMap(file => {
        const area = disc.area(file);
        return area.screens().flatMap(s => scenesOf(area, s.number));
    });
    return read;
}
let waits: ReadonlyMap<string, ReadonlySet<string>> | undefined;
/**
 * Every mark that must be set before this one can be, whichever scene sets it. Worked out from the top: each mark
 * waits for all others until a way to set it shows that it doesn't, so a round of scenes can't answer for itself.
 */
function waitsFor(mark: string): ReadonlySet<string> {
    waits ??= everyWait(everyScene());
    return waits.get(mark) ?? new Set();
}
function everyWait(scenes: readonly Scene[]): ReadonlyMap<string, ReadonlySet<string>> {
    const ways = new Map<string, (readonly string[])[]>();
    for (const { sets, needs } of scenes) for (const mark of new Set(sets)) ways.set(mark, [...(ways.get(mark) ?? []), needs]);
    /* a mark no scene can come to set is the program's own, and waits for nothing we know of */
    const can = new Set(scenes.flatMap(s => s.needs).filter(mark => !ways.has(mark)));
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
/** Where a scene plays, as a step says it: the headquarters are one place. */
const whereOf = (file: string): string | null => (/^VB5[ABC]/.test(file) ? null : (suikodenPlaceOf(file)?.id ?? file));
const textOf = ({ title, text }: SuikodenStep): string => `${title}. ${text}`;

describe('Suikoden’s story, on the disc', () => {
    it.runIf(ROM)('SUIKO-14: ends each step by a mark that a script sets in that place, and that none takes back', () => {
        const scenes = everyScene();
        const wrong = SUIKODEN_STEPS.filter(step => !scenes.some(s => s.sets.includes(markOf(step)) && whereOf(s.file) === step.at));
        expect(wrong.map(s => s.id)).toEqual([]);
        expect(SUIKODEN_STEPS.filter(step => scenes.some(s => s.clears.includes(markOf(step)))).map(s => s.id)).toEqual([]);
        /* the reader does see a mark taken back */
        expect(scenes.flatMap(s => s.clears).length).toBeGreaterThan(50);
    }, wholeGame);

    it.runIf(ROM)('SUIKO-12: has a row for every Star whom no step of the story brings', () => {
        const LAST_BATTLE = 'VAAD';
        const scenes = everyScene().filter(s => s.file !== LAST_BATTLE);
        const story = new Set(SUIKODEN_STEPS.flatMap(step => [markOf(step), ...waitsFor(markOf(step))]));
        const rows = new Set(SUIKODEN_RECRUITS.map(r => r.who));
        const comesAlong = (s: Scene): boolean => s.sets.some(m => story.has(m)) || (!s.isAsked && s.needs.every(m => story.has(m))) || s.joins.some(who => rows.has(who));
        const stars = SUIKODEN_PEOPLE.slice(0, SUIKODEN_STARS);
        const missed = stars.flatMap((name, who) => (rows.has(who) || scenes.some(s => s.joins.includes(who) && comesAlong(s)) ? [] : [name]));
        expect(missed).toEqual([]);
        /* those that no step waits for, without their rows */
        const asked = [10, 12, 31, 40, 78].map(who => scenes.filter(s => s.joins.includes(who)).some(s => s.sets.some(m => story.has(m)) || !s.isAsked));
        expect(asked).toEqual([false, false, false, false, false]);
    }, wholeGame);

    it.runIf(ROM)('SUIKO-14: has the steps in the order the scripts ask, and says of each other one that they don’t', () => {
        const unasked = SUIKODEN_STEPS.filter((step, i) => {
            const next = SUIKODEN_STEPS[i + 1];
            return next !== undefined && !waitsFor(markOf(next)).has(markOf(step));
        });
        expect(unasked.map(s => s.id)).toEqual(SUIKODEN_STEPS.filter(s => s.orNext).map(s => s.id));
        /* and none waits for a later one */
        const back = SUIKODEN_STEPS.flatMap((step, i) => {
            const asked = waitsFor(markOf(step));
            return SUIKODEN_STEPS.slice(i + 1).filter(later => asked.has(markOf(later))).map(later => `${step.id} ${later.id}`);
        });
        expect(back).toEqual([]);
    }, wholeGame);

    it.runIf(ROM)('SUIKO-14: names somebody or somewhere only once a scene the player has come to has said it', () => {
        const scenes = everyScene();
        const names = [...new Set([
            ...SUIKODEN_PEOPLE.filter(name => name !== 'Hero').map(name => (/^(Tai|Kun) /.test(name) ? name : (name.split(' ')[0] ?? name))),
            ...SUIKODEN_PLACES.filter(p => !p.name.includes('(later)')).map(p => p.name),
            'Kraze', 'Grady', 'Neclord', 'Dunan', 'Leknaat', 'Zorak', 'Windy', 'Teo',
        ])];
        /* the letters the reader knows: an accent, a full stop and an apostrophe are gaps */
        const saidAs = (name: string): RegExp => new RegExp(`\\b${name.replace(/^(Village of the|Mt\.|The) /, '').replace(/[^A-Za-z]+/g, '\\W+')}\\b`, 'i');
        const early: string[] = [];
        const told = new Set<string>();
        for (const [i, step] of SUIKODEN_STEPS.entries()) {
            const [been, over] = [new Set(SUIKODEN_STEPS.slice(0, i).map(s => s.at)), new Set<string>()];
            for (const s of SUIKODEN_STEPS.slice(0, i)) for (const mark of [markOf(s), ...waitsFor(markOf(s))]) over.add(mark);
            for (const name of names.filter(n => !told.has(n) && new RegExp(`\\b${n}\\b`).test(textOf(step)))) {
                told.add(name);
                const said = saidAs(name);
                if (!scenes.some(s => been.has(whereOf(s.file)) && s.needs.every(n => over.has(n)) && said.test(s.words))) early.push(`${step.id}: ${name}`);
            }
        }
        expect(early).toEqual([...NOT_SAID_YET.keys()]);
        expect(told.size).toBeGreaterThan(40);
    }, wholeGame);

    it.runIf(ROM)('SUIKO-14: gives the way to a place as it lies on the World Map', () => {
        const DEGREES: Readonly<Record<string, number>> = { north: 0, 'north-east': 45, east: 90, 'south-east': 135, south: 180, 'south-west': 225, west: 270, 'north-west': 315 };
        const HALF_A_QUARTER = 45;
        const inputs = [romInput()];
        const maps = suikodenAssets.listAssets(inputs, 'files').assets.filter(a => a.id.startsWith('world-')).flatMap(a => suikodenAssets.buildAsset(a.id, inputs));
        const parts = maps.flatMap(o => (o.kind === 'location' ? (o.location.map?.layers ?? []).map(l => l.landmarks.filter(p => p.id.startsWith('place_')).map(p => ({ name: p.label.replace(/^The |, outside$/g, ''), x: p.world[0], y: p.world[2] }))) : []));
        expect(parts.length).toBe(11);
        const wrong: string[] = [];
        let ways = 0;
        const places = SUIKODEN_PLACES.filter(p => !p.name.includes('(later)')).map(p => p.name.replace(/^The /, '')).join('|');
        for (const step of SUIKODEN_STEPS) {
            for (const [line, to = '', way = '', from = ''] of step.text.matchAll(new RegExp(`(${places}) is (north|south|east|west|north-east|north-west|south-east|south-west) of (?:the |where )?(${places})`, 'g'))) {
                ways++;
                const turns = parts.flatMap(pins => pins.filter(p => p.name === from).flatMap(a => pins.filter(p => p.name === to).map(b => (Math.atan2(b.x - a.x, a.y - b.y) * 180) / Math.PI)));
                const off = turns.map(turn => Math.abs(((turn - (DEGREES[way] ?? 0) + 540) % 360) - 180));
                if (off.length === 0 || Math.min(...off) > HALF_A_QUARTER) wrong.push(`${line}: ${off.map(Math.round).join()}`);
            }
        }
        expect(wrong).toEqual([]);
        expect(ways).toBeGreaterThan(15);
    }, wholeGame);

    it.runIf(ROM)('SUIKO-14: has the plates and the paintings in the order the game asks', () => {
        const disc = openRom();
        const orderIn = (id: string, words: RegExp, sides: readonly string[]): number[] => {
            const told = words.exec(SUIKODEN_STEPS.find(s => s.id === id)?.text ?? '')?.[1] ?? '';
            return told.split(/, | and then /).map(side => sides.indexOf(side));
        };
        /* the program keeps the plates' order as a byte for each step, and nowhere else are eight bytes laid out so */
        const file = disc.findFile('MAIN.EXE');
        guardNotNull(file, 'no MAIN.EXE');
        const program = Buffer.from(disc.readRange(file.lba, file.size));
        const plates = Buffer.from(orderIn('step_vault', /step on the ([a-z, ]+)/, ['left', 'right']));
        expect(plates).toHaveLength(8);
        expect(program.indexOf(plates)).toBeGreaterThan(0);
        expect(program.lastIndexOf(plates)).toBe(program.indexOf(plates));
        /* each painting sets a mark of its own, and all but one ask for another's */
        const [ROOM, OWN, IS_SET] = [5, 0x3d, 22];
        const paintings = readSuikodenEvents(new SuikodenDisc(disc).area('VE3'), ROOM)
            .filter(e => e.commands.some(c => c.kind === COMMAND.set) && e.begins.some(b => b.kind === CONDITION.isClear))
            .map(e => {
                const asks = e.commands.find(c => c.kind === OWN && c.args[0] === IS_SET);
                return {
                    x: e.begins.find(b => b.kind === CONDITION.xFromTo)?.args[0] ?? 0,
                    asks: asks ? keyOf(asks.args[1] ?? 0, asks.args[2] ?? 0) : null,
                    sets: e.commands.filter(c => c.kind === COMMAND.set).map(c => keyOf(c.args[0] ?? 0, c.args[1] ?? 0)),
                };
            })
            .sort((a, b) => a.x - b.x);
        const asked: number[] = [];
        for (let next = paintings.findIndex(p => p.asks === null); next >= 0 && !asked.includes(next); ) {
            asked.push(next);
            const sets = paintings[next]?.sets ?? [];
            next = paintings.findIndex(p => p.asks !== null && sets.includes(p.asks));
        }
        expect(asked).toHaveLength(4);
        expect(orderIn('step_neclord', /touch (.+?)\./, ['the first', 'the second', 'the third', 'the fourth'])).toEqual(asked);
    }, wholeGame);

    it.runIf(SAVE)('SUIKO-14: has every step but the last over in a save made before the end', () => {
        const [SAVE_BYTES, SAVED_FROM] = [0x2000, 0x284];
        const card = fs.readFileSync(SAVE ?? '');
        const file = Uint8Array.from(card.subarray(SAVE_BYTES, 2 * SAVE_BYTES));
        const psx = consolePsx(known.SUIKODEN_BUILD);
        psx.writeBytes(known.SUIKODEN_RAM.save, file.subarray(SAVED_FROM, SAVED_FROM + known.SUIKODEN_SAVE.bytes));
        psx.writeU32(known.SUIKODEN_RAM.running, known.SUIKODEN_PLAYING);
        psx.writeU32(known.SUIKODEN_RAM.program, 0x80190000);
        psx.writeU32(known.SUIKODEN_RAM.save + known.SUIKODEN_SAVE.mode, known.SUIKODEN_MODE.justBegun);
        const raw = readSuikodenRaw(psx.memory);
        guard(raw !== null && raw !== 'title', 'the save isn’t read as a game');
        const open = SUIKODEN_STEPS.filter(({ offset, bit }) => ((raw.marks[offset - SUIKODEN_MARKS_FROM] ?? 0) & (1 << bit)) === 0).map(s => s.id);
        expect(open).toEqual(['step_palace']);
    });
});
