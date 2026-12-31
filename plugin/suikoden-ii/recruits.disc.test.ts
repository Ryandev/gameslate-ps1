import { describe, expect, it } from 'vitest';
import { openRom, ROM, wholeGame } from './disc.fixtures.js';
import { Suikoden2Disc } from './disc.js';
import { SUIKODEN2_HUNT, SUIKODEN2_HUNT_MARKS, SUIKODEN2_RUIN_CHESTS } from './missable.js';
import { SUIKODEN2_PEOPLE } from './people.js';
import { SUIKODEN2_PLACES, SUIKODEN2_WORLDS } from './places.js';
import { SUIKODEN2_RECRUITS, type Suikoden2MarkBit, type Suikoden2Need, type Suikoden2Recruit } from './recruits.js';
import { COMMAND2, readSuikoden2Events, type Suikoden2Command } from './script.js';
import { SUIKODEN2_STAR_PEOPLE } from './stars.js';

/* Who can join, held to the player's own disc: what a script asks before somebody joins, and what an answer closes. */
const [CLEARS, PERSON, JOINS, ROUTINE] = [0x0a, 0x54, 31, 0x1e];
const ASKS = { set: 0x03, clear: 0x04, inParty: 0x10, joined: 0x17, notJoined: 0x18, castle: 0x21, carried: 0x1a } as const;
const [EXACTLY, AT_LEAST, MOST] = [0, 1, 4];
const HERE_BIT = 1;

interface Scene {
    readonly file: string;
    readonly screen: number;
    /** What it waits for, in one word each: "mark 94 1", "castle 3", "with 18". */
    readonly asks: ReadonlySet<string>;
    /** Who mustn't have joined for it. */
    readonly before: ReadonlySet<number>;
    readonly closedBy: ReadonlySet<string>;
    /** The hours of play a part of the program is told to compare with. */
    readonly hours: readonly number[];
    /** Its stretches between answers: the marks each sets, and whom it takes in. */
    readonly parts: readonly { readonly sets: readonly string[]; readonly joins: readonly number[] }[];
    readonly clears: readonly string[];
}
const markOf = ({ index, mask }: Suikoden2MarkBit): string => `mark ${index} ${mask}`;
const pair = (args: readonly number[]): string => `mark ${args[0] ?? 0} ${args[1] ?? 0}`;

function partsOf(commands: readonly Suikoden2Command[]): Scene['parts'] {
    const parts: { sets: string[]; joins: number[] }[] = [{ sets: [], joins: [] }];
    for (const { kind, args } of commands) {
        if (kind === COMMAND2.label) parts.push({ sets: [], joins: [] });
        const last = parts.at(-1);
        if (kind === COMMAND2.set) last?.sets.push(pair(args));
        if (kind === PERSON && args[1] === JOINS) last?.joins.push(args[0] ?? 0);
    }
    return parts;
}

let known: Scene[] | null = null;
function scenes(): Scene[] {
    if (known) return known;
    const disc = new Suikoden2Disc(openRom());
    const files = [...SUIKODEN2_PLACES.flatMap(p => p.files), ...SUIKODEN2_WORLDS.map(w => `W${w.letter}`)];
    known = files.flatMap(file => {
        const area = disc.area(file);
        return area.screens().flatMap(screen => readSuikoden2Events(area, screen).map(({ begins, commands }): Scene => {
            const of = (kind: number): (readonly number[])[] => begins.filter(b => b.kind === kind).map(b => b.args);
            return {
                file, screen: screen.number,
                asks: new Set([
                    ...of(ASKS.set).map(pair),
                    ...of(ASKS.castle).filter(a => a[0] === AT_LEAST || (a[0] === EXACTLY && a[1] === MOST)).map(a => `castle ${a[1]}`),
                    ...of(ASKS.inParty).filter(a => a[0] === 1).map(a => `with ${a[1]}`),
                    ...of(ASKS.joined).filter(a => a[1] === HERE_BIT || a[1] === 2).map(a => `joined ${a[0]}`),
                    ...of(ASKS.carried).filter(a => a[0] === 0).map(a => `carried ${(a[1] ?? 0) >> 4} ${a[2]}`),
                ]),
                before: new Set(of(ASKS.notJoined).filter(a => a[1] === 2).map(a => a[0] ?? 0)),
                closedBy: new Set(of(ASKS.clear).map(pair)),
                hours: commands.flatMap(({ kind, args: [, count, hour = 0, minute] }) => (kind === ROUTINE && count === 2 && minute === 0 ? [hour] : [])),
                parts: partsOf(commands),
                clears: commands.filter(c => c.kind === CLEARS).map(c => pair(c.args)),
            };
        }));
    });
    return known;
}
const joinsOf = (who: number): Scene[] => scenes().filter(s => s.parts.some(p => p.joins.includes(who)));

function wordOf(need: Suikoden2Need): string | null {
    switch (need.kind) {
        case 'castle': case 'with': case 'joined': return `${need.kind} ${need.value}`;
        case 'carried': return `carried ${need.table} ${need.item}`;
        case 'mark': case 'done': return markOf(need);
        /* the program itself counts these: docs/specs/suikoden-ii.md */
        case 'stars': case 'armed': case 'ran': case 'level': case 'likes': case 'onlyWomen': case 'withAny': case 'until': return null;
    }
}
/** What the program itself looks at, in code that a script calls: how big the headquarters is, and who stands beside the hero. */
const PROGRAMS_OWN: ReadonlyMap<number, readonly string[]> = new Map([[14, ['castle 3']], [46, ['mark 155 4']], [62, ['castle 4']]]);
/** Marks that look the same and lose nobody: these are set once somebody has joined, or are the story's own people. */
const LOSES_NOBODY: ReadonlySet<number> = new Set([27, 40, 105, 5, 6, 73, 89, 92, 93, 122]);
const saysOf = ({ needs, asks = [] }: Suikoden2Recruit): Set<string> => new Set([...needs.flatMap(n => wordOf(n) ?? []), ...asks.map(markOf)]);
const nameOf = (who: number): string => `${who} ${SUIKODEN2_PEOPLE[who]}`;

describe('SUIKO2-11: who can join, against the disc', () => {
    it.runIf(ROM)('tells of everything a script waits for before somebody joins', () => {
        const untold = SUIKODEN2_RECRUITS.flatMap(recruit => {
            const told = new Set([...saysOf(recruit), ...(PROGRAMS_OWN.get(recruit.who) ?? [])]);
            const lacks = joinsOf(recruit.who).map(s => [...s.asks].filter(word => !told.has(word) && !(word.startsWith('castle') && [...told].some(t => t.startsWith('castle') && t >= word))));
            const least = lacks.sort((a, b) => a.length - b.length)[0];
            return least === undefined ? [`${nameOf(recruit.who)}: never joins`] : least.length > 0 ? [`${nameOf(recruit.who)}: ${least.join(', ')}`] : [];
        });
        expect(untold).toEqual([]);
    }, wholeGame);

    it.runIf(ROM)('asks for nothing that no script of theirs does', () => {
        const all = scenes();
        const extra = SUIKODEN2_RECRUITS.flatMap(recruit => {
            const own = new Set([...(recruit.asks ?? []), ...recruit.needs.flatMap(n => (n.kind === 'done' ? [n] : []))].map(markOf));
            const theirs = all.filter(s => s.file === recruit.file || s.before.has(recruit.who) || s.parts.some(p => p.joins.includes(recruit.who) || p.sets.some(set => own.has(set))));
            const heard = new Set([...theirs.flatMap(s => [...s.asks]), ...(PROGRAMS_OWN.get(recruit.who) ?? [])]);
            const words = [...saysOf(recruit)].filter(word => !heard.has(word));
            return words.length > 0 ? [`${nameOf(recruit.who)}: ${words.join(', ')}`] : [];
        });
        expect(extra).toEqual([]);
    }, wholeGame);

    it.runIf(ROM)('has everybody whom talking brings in, in the place where they join, and none but them', () => {
        const wrong = SUIKODEN2_RECRUITS.filter(r => !joinsOf(r.who).some(s => s.file === r.file && s.screen === r.screen)).map(r => `${nameOf(r.who)}: ${joinsOf(r.who).map(s => `${s.file} ${s.screen}`).join(', ')}`);
        expect(wrong).toEqual([]);
    }, wholeGame);

    it.runIf(ROM)('says who can’t be asked while the story keeps them from it, and nobody else', () => {
        const away = 'mark 151 64';
        const wrong = SUIKODEN2_RECRUITS.filter(r => r.pause === undefined || markOf(r.pause) === away).filter(recruit => {
            /* elsewhere, one that waits against them is somebody else's */
            const theirs = scenes().filter(s => (s.file === recruit.file && s.before.has(recruit.who)) || s.parts.some(p => p.joins.includes(recruit.who)));
            return recruit.pause === undefined && theirs.some(s => s.closedBy.has(away));
        });
        expect(wrong.map(r => nameOf(r.who))).toEqual([]);
        const places = new Set(scenes().filter(s => s.closedBy.has(away) || s.asks.has(away)).map(s => s.file));
        expect(SUIKODEN2_RECRUITS.filter(r => r.pause && markOf(r.pause) === away && !places.has(r.file)).map(r => nameOf(r.who))).toEqual([]);
    }, wholeGame);

    it.runIf(ROM)('knows every answer that loses somebody for good: a mark nothing clears, set where they don’t join, that every way to join waits against', () => {
        const all = scenes();
        const cleared = new Set(all.flatMap(s => s.clears));
        const lost = SUIKODEN2_STAR_PEOPLE.filter(who => !LOSES_NOBODY.has(who)).flatMap(who => {
            const ways = joinsOf(who);
            if (ways.length === 0) return [];
            const closes = [...(ways[0]?.closedBy ?? [])].filter(m => ways.every(w => w.closedBy.has(m)) && !cleared.has(m));
            return closes.filter(m => all.some(s => s.parts.some(p => p.sets.includes(m) && !p.joins.includes(who)))).map(m => `${nameOf(who)}: ${m}`);
        });
        const told = SUIKODEN2_RECRUITS.filter(r => !LOSES_NOBODY.has(r.who)).flatMap(r => r.needs.flatMap(n => (n.kind === 'until' ? [`${nameOf(r.who)}: ${markOf(n)}`] : [])));
        expect(lost).toEqual(told.sort((a, b) => Number.parseInt(a, 10) - Number.parseInt(b, 10)));
        expect(lost).toHaveLength(5);
    }, wholeGame);
});

describe('SUIKO2-12: what is over for good, against the disc', () => {
    it.runIf(ROM)('gives the hunt the hours the scripts give it, and ends it where they do', () => {
        const over = markOf(SUIKODEN2_HUNT_MARKS.over);
        const stage = (mask: number): string => markOf({ index: SUIKODEN2_HUNT_MARKS.index, mask });
        const hunt = scenes().filter(s => s.closedBy.has(over));
        const hoursAt = (mask: number): number[] => {
            const at = new Set(hunt.filter(s => s.parts.some(p => p.sets.includes(stage(mask)))).map(s => s.file));
            return [...new Set(hunt.filter(s => at.has(s.file)).flatMap(s => s.hours))];
        };
        /* the woods' own hour is asked as one comes in, before the stage's own scene */
        expect(SUIKODEN2_HUNT.map(({ mask }) => hoursAt(mask))).toEqual(SUIKODEN2_HUNT.map(({ hours }) => (hours === null ? [] : [hours])));
        for (const [i, { mask }] of SUIKODEN2_HUNT.entries()) expect(hunt.filter(s => s.parts.some(p => p.sets.includes(stage(mask)))).every(s => s.asks.has(stage(i === 0 ? 2 : mask / 2)))).toBe(true);
    }, wholeGame);

    it.runIf(ROM)('has the ruin’s chests where nobody comes again, and one mark for the chest and the lamb', () => {
        const disc = new Suikoden2Disc(openRom());
        const takers = (index: number, mask: number): string[] => SUIKODEN2_PLACES.flatMap(p => p.files).flatMap(file => {
            const area = disc.area(file);
            return area.screens().flatMap(screen => readSuikoden2Events(area, screen).flatMap(({ commands }) => commands.filter(c => c.kind === COMMAND2.take && c.args[0] === index && c.args[1] === mask).map(() => `${file} ${screen.number}`)));
        });
        expect(SUIKODEN2_RUIN_CHESTS.masks.flatMap(mask => takers(SUIKODEN2_RUIN_CHESTS.index, mask)).map(at => at.slice(0, 4)).sort()).toEqual(['VD10', 'VD11', 'VD13', 'VD13', 'VD13', 'VD13']);
        expect(takers(6, 8)).toEqual(['VH10 1', 'VH10 2']);
        expect(takers(23, 8)).toEqual(['VG18 1']);
    }, wholeGame);
});
