import fs from 'node:fs';
import { guard, guardNotNull } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { consolePsx } from '../fake-psx.js';
import * as known from './addresses.js';
import { openRom, ROM, romInput, SAVE, wholeGame } from './disc.fixtures.js';
import { SuikodenDisc } from './disc.js';
import type { SuikodenArea } from './area.js';
import { SUIKODEN_ALL_GROUPS } from './evidence.js';
import { readSuikodenGround, type Spot } from './ground.js';
import { suikodenAssets } from './assets.js';
import { SUIKODEN_ITEMS } from './names.js';
import { SUIKODEN_PLACES } from './places.js';
import { readSuikodenRaw } from './raw.js';
import { CONDITION, readSuikodenEvents, thingsAway } from './script.js';
import { suikodenMarksBefore } from './story.js';
import { SUIKODEN_RECRUITS, type SuikodenNeed } from './recruits.js';
import { suikodenState } from './source.js';
import { doorsOf, spotsOf, treasuresOf } from './ways.js';

describe('Suikoden’s disc', () => {
    it.runIf(ROM)('SUIKO-01: is the first US release, whose program uses each address that is read', () => {
        const disc = openRom();
        expect(disc.buildId).toBe(known.SUIKODEN_BUILD);
        const file = disc.findFile('MAIN.EXE');
        guardNotNull(file, 'no MAIN.EXE');
        const bytes = disc.readRange(file.lba, file.size);
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        /* `lui` with the address's upper half, and within a few orders a load, store or add with the lower */
        const upper = new Map<number, number[]>();
        for (let at = 0x800; at + 4 <= bytes.length; at += 4) if (view.getUint32(at, true) >>> 26 === 0xf) upper.set(view.getUint16(at, true), [...(upper.get(view.getUint16(at, true)) ?? []), at]);
        const uses = (address: number): number => (upper.get(((address + 0x8000) >>> 16) & 0xffff) ?? []).filter(at => [4, 8, 12, 16].some(n => at + n + 4 <= bytes.length && view.getUint32(at + n, true) >>> 26 !== 0xf && view.getUint16(at + n, true) === (address & 0xffff))).length;
        const addresses = { ...known.SUIKODEN_RAM, ...known.SUIKODEN_TABLES, root: known.SUIKODEN_AREA.root };
        /* the saved block is only ever come to through a pointer */
        const unused = Object.entries(addresses).filter(([name, address]) => name !== 'save' && uses(address) === 0).map(([name]) => name);
        expect(unused).toEqual([]);
        /* an address that is nobody's */
        expect(uses(0x80181729)).toBe(0);
    }, wholeGame);

    it.runIf(ROM)('SUIKO-08: every screen has ground where the party is set down on it', () => {
        const disc = new SuikodenDisc(openRom());
        const missed = new Set<string>();
        const screens: number[] = [];
        for (const file of SUIKODEN_PLACES.flatMap(p => p.files)) {
            const area = disc.area(file);
            const all = area.screens().map(screen => ({ ...screen, events: readSuikodenEvents(area, screen.number) }));
            screens.push(all.length);
            for (const { number, section, events } of all) {
                const arrivals = all.flatMap(from => doorsOf(from.events, from.number, { width: 1, height: 1, floor: new Uint8Array(1) })).flatMap(({ way }): Spot[] => (way.to === 'screen' && way.area === null && way.screen === number ? [way] : []));
                /* the floor is found from the doors on it alone, so that an arrival isn't its own proof */
                const { width, floor } = readSuikodenGround(section, spotsOf(events));
                for (const { x, y } of arrivals) if (floor[(y + 1) * width + x + 1] !== 1) missed.add(`${file} ${number}`);
            }
        }
        expect(screens.reduce((a, b) => a + b, 0)).toBeGreaterThan(600);
        /* a lift, a scene off the edge of the screen, and ledges and doorways half in the wall: of 1,046 arrivals, eight */
        expect([...missed].sort()).toEqual(['VA4 6', 'VA9 0', 'VA9 1', 'VE2 0', 'VF1 8', 'VF2 3', 'VF3 1']);
    }, wholeGame);

    it.runIf(ROM)('SUIKO-04: just two screens are drawn without what isn’t there yet: a village’s later look, and one of two boats', () => {
        const disc = new SuikodenDisc(openRom());
        const away = SUIKODEN_PLACES.flatMap(place => place.files.flatMap(file => {
            const area = disc.area(file);
            return area.screens().map(s => ({ at: `${file} ${s.number}`, count: thingsAway(readSuikodenEvents(area, s.number), suikodenMarksBefore(place.id)).size }));
        }));
        expect(away.filter(a => a.count > 0)).toEqual([{ at: 'VI1 0', count: 12 }, { at: 'VS2 0', count: 1 }]);
    }, wholeGame);

    it.runIf(ROM)('SUIKO-09: every way out leads to a named place, and every treasure is a thing with a mark of its own', () => {
        const inputs = [romInput()];
        const layers = suikodenAssets.listAssets(inputs, 'files').assets.filter(a => !a.id.startsWith('picture-')).flatMap(a => suikodenAssets.buildAsset(a.id, inputs)).flatMap(o => (o.kind === 'location' ? (o.location.map?.layers ?? []) : []));
        const pins = layers.flatMap(l => l.landmarks.map(p => ({ ...p, on: l.id })));
        expect(pins.filter(p => p.label === 'Way out' || / something/.test(p.context ?? '')).map(p => p.id)).toEqual([]);
        const disc = new SuikodenDisc(openRom());
        const marks = SUIKODEN_PLACES.flatMap(p => p.files).flatMap(file => {
            const area = disc.area(file);
            return area.screens().flatMap(s => treasuresOf(readSuikodenEvents(area, s.number)).map(({ mark: { index, mask }, event }) => ({ mark: `${index} ${mask}`, at: `${file} ${s.number} ${event}` })));
        });
        /* only a town that has a file for the end of the story, and the village that is seen twice, have a mark in two files */
        const shared = marks.flatMap(m => marks.filter(o => o.mark === m.mark && o.at < m.at).map(o => `${o.at.split(' ')[0]} ${m.at.split(' ')[0]}`));
        expect([...new Set(shared)].sort()).toEqual(['VA2 VZ2', 'VI1 VI2']);
        expect(marks.length).toBeGreaterThan(100);
    }, wholeGame);
});

/** What can be asked, by the game's number; and what says only where one stands, that one presses, or who hasn't joined. */
const ASKED: ReadonlySet<number> = new Set([0x07, 0x08, 0x0d, 0x0e, 0x10, 0x13, 0x14, 0x16, 0x17, 0x18]);
const NOT_ASKED: ReadonlySet<number> = new Set([0x01, 0x02, 0x04, 0x05, 0x0b, 0x0c, 0x11]);
/** What a script asks before it lets somebody join, in the words of recruits.ts; nothing for where one stands or presses. */
function asked(file: SuikodenArea['file'], list: number | null): string[] {
    const args = [0, 2, 2, 0, 1, 0, 0, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 2, 2, 1, 1, 1, 1, 1];
    const found: string[] = [];
    for (let at = list ?? -1; at >= 0 && file.u8(at) !== 6; at += 1 + (args[file.u8(at)] ?? 0)) {
        const [kind, a, b] = [file.u8(at), file.u8(at + 1), file.u8(at + 2)];
        if (!ASKED.has(kind) && !NOT_ASKED.has(kind)) found.push(`something of kind ${kind}`);
        if (kind === CONDITION.isClear) found.push(`clear ${a} ${Math.log2(b)}`);
        if (kind === 0x07) found.push(`mark ${a} ${Math.log2(b)}`);
        if (kind === 0x0d) found.push(`potch ${a * 100}`);
        if (kind === 0x0e) found.push(`with ${a}`);
        if (kind === 0x10) found.push(`joined ${a}`);
        if (kind === 0x13) found.push(`level ${a} ${b}`);
        if (kind === 0x14) found.push(`castle ${b}`);
        if (kind === 0x16) found.push(`stars ${a}`);
        if (kind === 0x17) found.push(`carried ${a}`);
        if (kind === 0x18) found.push(`worn ${a}`);
    }
    return found;
}
const told = (n: SuikodenNeed): string => ('bit' in n ? `${n.kind === 'until' || n.kind === 'clear' ? 'clear' : 'mark'} ${n.index} ${n.bit}` : n.kind === 'level' ? `level ${n.who} ${n.value}` : `${n.kind} ${n.value}`);
/** Only the guides say it: the story has to let the party back into the castle, and no script of the place asks for that. */
const FROM_GUIDES: Readonly<Record<number, string>> = { 50: 'mark 24 1' };
/** The script of the room, which sets somebody down there from that mark on, and not their own. */
const SET_DOWN: Readonly<Record<number, string>> = { 12: 'mark 14 3' };
/** The first script of these is over once they have been spoken to, and a second goes on asking: it ends no chance. */
const ASKS_AGAIN: Readonly<Record<number, string>> = { 97: 'clear 160 2' };

describe('who can join', () => {
    it.runIf(ROM)('SUIKO-12: waits for just what the game’s own script asks', () => {
        const disc = new SuikodenDisc(openRom());
        const [RECRUIT, SET] = [0x45, 0x09];
        const wrong = SUIKODEN_RECRUITS.flatMap(recruit => recruit.files.map(file => ({ ...recruit, file }))).flatMap(recruit => {
            const area = disc.area(recruit.file);
            const from = area.file.findPointer(area.screenTable + 16 * recruit.screen) ?? 0;
            const events = readSuikodenEvents(area, recruit.screen);
            const asksOf = ({ number, isPerson }: (typeof events)[number]): string[] => {
                const event = from + 0x18 * number;
                return [...asked(area.file, area.file.findPointer(event + 0x10)), ...(isPerson ? asked(area.file, area.file.findPointer(event + 0x0c)) : [])];
            };
            const joining = events.filter(e => e.commands.some(c => c.kind === RECRUIT && c.args.includes(recruit.who)));
            /* a wager or a fight comes first, in a script of its own, which leaves a mark the joining asks for */
            const before = events.filter(e => e.commands.some(c => c.kind === SET && (recruit.asks ?? []).some(m => c.args[0] === m.index && c.args[1] === 1 << m.bit)));
            /* what comes first is done once: it asks that its own mark be clear */
            const own = new Set((recruit.asks ?? []).map(m => `clear ${m.index} ${m.bit}`));
            const scripts = joining.flatMap(e => [asksOf(e), [...asksOf(e), ...before.flatMap(asksOf)]]).map(all => [...new Set(all)].filter(n => !own.has(n) && n !== ASKS_AGAIN[recruit.who]).sort());
            const ours = [...recruit.needs.map(told), ...(recruit.asks ?? []).map(m => `mark ${m.index} ${m.bit}`)].filter(n => n !== FROM_GUIDES[recruit.who] && !(n === SET_DOWN[recruit.who] && events.some(e => !e.isPerson && asksOf(e).includes(n)))).sort();
            return scripts.some(s => s.join() === ours.join()) ? [] : [{ who: recruit.who, ours, scripts }];
        });
        expect(wrong).toEqual([]);
    }, wholeGame);
});

describe('a save somebody shared', () => {
    const [SAVE_BYTES, HEAD, SAVED_FROM, SUM_AT] = [0x2000, 0x2000, 0x284, 0x210];

    it.runIf(SAVE)('SUIKO-02: reads as its own title and the game’s rules say', () => {
        const card = fs.readFileSync(SAVE ?? '');
        const file = Uint8Array.from(card.subarray(HEAD, HEAD + SAVE_BYTES));
        const view = new DataView(file.buffer);
        const summed = file.subarray(0, 0x1fe4).reduce((sum, byte, i) => (i === SUM_AT || i === SUM_AT + 1 ? sum : sum + byte), 0);
        expect(summed & 0xffff).toBe(view.getUint16(SUM_AT, true));
        const psx = consolePsx(known.SUIKODEN_BUILD);
        psx.writeBytes(known.SUIKODEN_RAM.save, file.subarray(SAVED_FROM, SAVED_FROM + known.SUIKODEN_SAVE.bytes));
        psx.writeU32(known.SUIKODEN_RAM.running, known.SUIKODEN_PLAYING);
        psx.writeU32(known.SUIKODEN_RAM.program, 0x80190000);
        /* a loaded game's mode is that of one just begun */
        psx.writeU32(known.SUIKODEN_RAM.save + known.SUIKODEN_SAVE.mode, known.SUIKODEN_MODE.justBegun);
        const raw = readSuikodenRaw(psx.memory);
        guard(raw !== null && raw !== 'title', 'the save isn’t read as a game');
        const state = suikodenState(raw, 1, SUIKODEN_ALL_GROUPS);
        guardNotNull(state, 'the save gives no state');
        /* the title on the memory card ends in the hero's level, in wide letters */
        const title = new TextDecoder('shift_jis').decode(file.subarray(4, 68)).normalize('NFKC');
        const level = Number(/LV\s*(\d+)/.exec(title)?.[1]);
        expect(level).toBeGreaterThan(0);
        expect(state.counters).toMatchObject({ member1_who: 8, member1_level: level });
        expect(SUIKODEN_PLACES.map(p => p.id)).toContain(state.locationId);
        /* nobody has more health than their most, and each thing worn is where such a thing goes */
        const people = raw.people.filter(p => p.maxHp > 0);
        expect(people.length).toBeGreaterThan(5);
        expect(people.filter(p => p.hp > p.maxHp || p.level > 99)).toEqual([]);
        const [helmets, armour, shields] = [[1, 8, 42, 44], [9, 24], [67, 70]];
        const inside = (item: number, ends: readonly number[]): boolean => ends.some((from, i) => i % 2 === 0 && item >= from && item <= (ends[i + 1] ?? 0));
        const worn = people.flatMap(p => p.things.filter(t => t.worn > 0));
        expect(worn.length).toBeGreaterThan(people.length);
        const places = [helmets, armour, shields];
        expect(worn.filter(t => !inside(t.item, places[t.worn - 1] ?? [27, 56])).map(t => `${SUIKODEN_ITEMS[t.item]} ${t.worn}`)).toEqual([]);
        /* the castle's size follows from how many have joined */
        const { stars = 0, castle } = state.counters ?? {};
        if (stars >= 90) expect(castle).toBe(4);
    });
});
