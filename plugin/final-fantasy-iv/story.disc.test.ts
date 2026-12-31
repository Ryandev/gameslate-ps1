import type { Condition } from '@mabelguide/sdk';
import { FFIV_SIZE, isFfivOpen, readFfivField } from './field.js';
import { FFIV_SIDES } from './side-trips.js';
import { ffivHappened } from './marks.js';
import { describe, expect, it } from 'vitest';
import type { FfivCartridge } from './cartridge.js';
import { openMaps, ROM } from './disc.fixtures.js';
import type { FfivMaps } from './assets.js';
import { ffivChestRows, ffivSpellRows, FFIV_CHEST_COUNT, FFIV_NO_CHEST, readFfivLevels, readFfivSpellName } from './lists.js';
import { FFIV_PLACES } from './places.js';
import { FFIV_ELEMENT, ffivBeastName, readFfivCalls, readFfivFight, readFfivPeopleOn, readFfivScript, readFfivWeakness, type FfivCall } from './script.fixtures.js';
import { ffivLetters } from './letters.js';
import { FFIV_LEARNERS } from './spells.js';
import { FFIV_STEPS, FFIV_STORY, type FfivStep } from './story.js';

/* The guide held to the player's own disc: its marks, its fights, its spells. */
const placesOf = new Map(FFIV_PLACES.map(p => [p.id, p.floors.map(f => f.map)]));
function callsAt({ cartridge, happensOn }: { cartridge: FfivCartridge; happensOn: FfivMaps['happensOn'] }, place: string): FfivCall[] {
    return (placesOf.get(place) ?? []).flatMap(map => [
        ...happensOn(map).events.flatMap(({ event }) => readFfivCalls(cartridge, 'spot', event)),
        ...readFfivPeopleOn(cartridge, map).flatMap(who => readFfivCalls(cartridge, 'person', who)),
    ]);
}
const settersOf = (step: FfivStep, maps: FfivMaps): FfivCall[] =>
    callsAt({ cartridge: maps.cartridge, happensOn: map => maps.happensOn(map) }, step.at).filter(({ script }) => step.marks.slice(0, 1).every(mark => readFfivScript(maps.cartridge, script).sets.includes(mark)));

const first = ({ marks: [mark = -1] }: FfivStep): number => mark;
/** What every spot and everybody in the game can do, wherever they are. */
const everyCall = (cartridge: FfivMaps['cartridge']): FfivCall[] => [
    ...Array.from({ length: 0xff }, (_, spot) => readFfivCalls(cartridge, 'spot', spot)), ...Array.from({ length: 0x1ff }, (_, who) => readFfivCalls(cartridge, 'person', who)),
].flat();
/** The marks a side trip's end is told by. */
const marksIn = (condition: Condition): number[] => Array.from({ length: 256 }, (_, mark) => mark).filter(mark => JSON.stringify(condition).includes(JSON.stringify(ffivHappened(mark))));

/** Set by a scene that no spot or person of the place begins: on a World Map, or straight after another. */
const BY_A_SCENE = ['ship', 'airship', 'way_down'];

describe.runIf(ROM)('the guide and the disc’s own scripts', () => {
    it('FF4-12: a script sets each step’s mark, in the place the step names', () => {
        const maps = openMaps();
        const all = new Set(Array.from({ length: 254 }, (_, i) => i + 1).flatMap(script => readFfivScript(maps.cartridge, script).sets));
        expect(FFIV_STEPS.filter(s => !s.marks.every(mark => all.has(mark))).map(s => s.id)).toEqual([]);
        expect(FFIV_STEPS.filter(step => settersOf(step, maps).length === 0).map(s => s.id)).toEqual(BY_A_SCENE);
    });

    it('FF4-12: none waits for a mark that only a later step sets', () => {
        const maps = openMaps();
        const wrong = FFIV_STEPS.flatMap((step, i) => {
            const later = new Set(FFIV_STEPS.slice(i + 1).flatMap(s => s.marks));
            const setters = settersOf(step, maps);
            return setters.length > 0 && setters.every(({ needs }) => needs.some(mark => later.has(mark))) ? [step.id] : [];
        });
        expect(wrong).toEqual([]);
    });

    it('FF4-12: the end of a chapter waits for the step before it: in the scripts, or by the only way there', () => {
        const { cartridge } = openMaps();
        const calls = everyCall(cartridge);
        const held = FFIV_STORY.filter(({ steps }) => {
            const [before, last] = steps.slice(-2);
            const setters = calls.filter(({ script }) => last && readFfivScript(cartridge, script).sets.includes(first(last)));
            return setters.length > 0 && setters.every(({ needs }) => before?.marks.some(mark => needs.includes(mark)));
        });
        const byScript = held.map(c => c.steps.at(-1)?.id);
        expect(byScript).toEqual(['cure', 'ship', 'elder_again', 'airship', 'zot_out', 'tower_out', 'drill']);
        expect(FFIV_STORY.map(c => c.steps.at(-1)?.id).filter(id => !byScript.includes(id))).toEqual(['inn', 'throne', 'falcon', 'last']);
        /* the only way down to the last one, in the Crystal Palace, waits for the step before */
        const [CORE, WAY_DOWN] = [0x48, 0x4d];
        expect(readFfivCalls(cartridge, 'spot', WAY_DOWN).filter(({ needs }) => needs.length > 0).map(c => c.needs)).toEqual([[CORE]]);
        expect(FFIV_STORY.at(-1)?.steps.at(-2)?.marks).toEqual([CORE]);
    });

    it('FF4-12: nobody walks into the castle from outside, so the throne waits for the key to the waterway', () => {
        const maps = openMaps();
        const YARD = 0x24;
        const { kindAt } = readFfivField(maps.cartridge, YARD);
        const { ways } = maps.happensOn(YARD);
        /* one comes in beside the way back out: all the ground that can be walked to from there */
        const reached = ways.filter(way => way.to === 'world').map(({ x, y }) => ({ x, y }));
        expect(reached.length).toBeGreaterThan(0);
        for (const { x, y } of reached)
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
                const next = { x: x + dx, y: y + dy };
                if (next.x < 0 || next.y < 0 || next.x >= FFIV_SIZE || next.y >= FFIV_SIZE || !isFfivOpen(kindAt(next.x, next.y)) || reached.some(r => r.x === next.x && r.y === next.y)) continue;
                reached.push(next);
            }
        expect(ways.filter(way => way.to === 'map' && reached.some(r => r.x === way.x && r.y === way.y))).toEqual([]);
        const KEY = 0xef;
        const gives = Array.from({ length: 254 }, (_, i) => readFfivScript(maps.cartridge, i + 1)).filter(s => s.gives.includes(KEY));
        expect(gives.map(s => s.sets)).toEqual([[0x05]]);
    });

    it('FF4-14: a side trip is told only once every mark its script asks for can be there', () => {
        const { cartridge } = openMaps();
        const calls = everyCall(cartridge);
        const early = FFIV_SIDES.flatMap(({ id, from, done }) => {
            const known = new Set(from);
            /* what has to be over for the marks it is told from */
            for (const step of FFIV_STEPS.slice(0, Math.max(...from.map(mark => FFIV_STEPS.findIndex(s => first(s) === mark))) + 1)) known.add(first(step));
            for (const side of FFIV_SIDES) if (from.some(mark => marksIn(side.done).includes(mark))) for (const mark of side.from) known.add(mark);
            const setters = calls.filter(({ script }) => marksIn(done).some(mark => readFfivScript(cartridge, script).sets.includes(mark)));
            return setters.length > 0 && !setters.some(({ needs }) => needs.every(mark => known.has(mark))) ? [id] : [];
        });
        /* these three ask for one thing more, and say so in what they need */
        expect(early).toEqual(['bahamut', 'wake', 'excalibur']);
        expect(FFIV_SIDES.filter(s => early.includes(s.id) && s.needs === undefined)).toEqual([]);
    });

    it('FF4-12: no step that can be passed by gives what a later one takes', () => {
        const maps = openMaps();
        const of = (step: FfivStep, what: 'gives' | 'takes'): number[] => settersOf(step, maps).flatMap(({ script }) => readFfivScript(maps.cartridge, script)[what]);
        const needed = FFIV_STEPS.flatMap((step, i) => (FFIV_STEPS.slice(i + 1).some(later => of(later, 'takes').some(item => of(step, 'gives').includes(item))) ? [step] : []));
        expect(needed.map(s => s.id)).toEqual(expect.arrayContaining(['necklace', 'sealed_crystal']));
        expect(needed.filter(s => s.orNext).map(s => s.id)).toEqual([]);
    });

    it('FF4-12: only a step that says so has a mark the story takes away again', () => {
        const maps = openMaps();
        const cleared = new Set(Array.from({ length: 254 }, (_, i) => i + 1).flatMap(script => readFfivScript(maps.cartridge, script).clears));
        expect(FFIV_STEPS.filter(s => s.marks.length === 1 && s.marks.some(mark => cleared.has(mark))).map(s => s.id)).toEqual(['tower_out']);
    });

    it('FF4-13: what a fight’s tip says hurts somebody does, by the game’s own table', () => {
        const { cartridge } = openMaps();
        const { fire, ice, bolt, holy, air } = FFIV_ELEMENT;
        const beasts = new Map(Array.from({ length: 224 }, (_, i) => [ffivLetters(ffivBeastName(cartridge, i)).trim(), i] as const));
        const hurts: readonly (readonly [string, number])[] = [['Octomamm', bolt], ['Milon Z.', fire], ['Cagnazzo', ice], ['Golbez', fire], ['Odin', bolt], ['Leviatan', bolt], ['Plague', air], ['Dark Elf', holy]];
        const wrong = hurts.filter(([name, element]) => {
            const same = [...Array(224).keys()].filter(i => ffivLetters(ffivBeastName(cartridge, i)).trim() === name);
            return !beasts.has(name) || !same.some(i => (readFfivWeakness(cartridge, i) & element) !== 0);
        });
        expect(wrong).toEqual([]);
    });

    it('FF4-15: lists each chest once, with a pin and where it is, and leaves out the marks of none', () => {
        const rows = ffivChestRows(openMaps());
        expect(rows).toHaveLength(FFIV_CHEST_COUNT);
        const marks = new Set(rows.map(r => Number(r.id.slice('chest_'.length))));
        expect(marks.size).toBe(FFIV_CHEST_COUNT);
        expect(Array.from({ length: FFIV_CHEST_COUNT + FFIV_NO_CHEST.size }, (_, i) => i).filter(i => !marks.has(i))).toEqual([...FFIV_NO_CHEST]);
        expect(rows.filter(r => r.pinId !== r.id || !placesOf.has(r.locationId ?? ''))).toEqual([]);
        /* named apart in each place, and by nothing of what is inside, for the names are shown at every level */
        expect(new Set(rows.map(r => `${r.locationId}: ${r.name}`)).size).toBe(rows.length);
        expect(rows.filter(r => !/(chest|hidden)( \d+)?$/i.test(r.name)).map(r => r.name)).toEqual([]);
    });

    it('FF4-16: has every spell a level brings, and says of every other how it comes, as the scripts teach it', () => {
        const { cartridge } = openMaps();
        const levels = readFfivLevels(cartridge);
        const rows = ffivSpellRows(cartridge, spell => readFfivSpellName(cartridge, spell));
        expect(new Set(rows.map(r => r.id)).size).toBe(rows.length);
        expect(rows.find(r => r.id === 'spell_4_60')).toMatchObject({ name: 'Odin', locationName: 'Rydia: summons' });
        const taught = Array.from({ length: 254 }, (_, i) => i + 1).flatMap(script => readFfivScript(cartridge, script).teaches);
        for (const { list, spells, how, name } of FFIV_LEARNERS) {
            expect([...(levels[list]?.keys() ?? [])].filter(spell => !spells.includes(spell)), name).toEqual([]);
            const byScript = Object.entries(how).filter(([, words]) => /^(The story|Won)/.test(words)).map(([spell]) => Number(spell));
            expect(byScript.filter(spell => !taught.some(([to, what]) => to === list && what === spell)), name).toEqual([]);
        }
    });

    it('FF4-14: the guards of the best weapons give them, and the collector and the smith theirs', () => {
        const { cartridge } = openMaps();
        const scripts = Array.from({ length: 254 }, (_, i) => readFfivScript(cartridge, i + 1));
        const [MURASAME, MASAMUNE, HOLY_LANCE, RAGNAROK, EXCALIBUR, KNIFE, ADAMANT, ADAMANT_ARMOR, RAT_TAIL, PINK_TAIL] = [47, 48, 40, 63, 27, 62, 247, 154, 246, 249];
        const guardOf = (item: number) => scripts.filter(s => s.gives.includes(item)).map(s => s.fights.flatMap(f => readFfivFight(cartridge, 0x100 + f)).map(b => ffivLetters(ffivBeastName(cartridge, b)).trim()));
        expect([MURASAME, RAGNAROK, HOLY_LANCE, MASAMUNE].map(guardOf)).toEqual([[['White D.']], [['Wyvern']], [['Plague']], [['Ogopogo']]]);
        const paid = (item: number) => scripts.filter(s => s.gives.includes(item)).flatMap(s => [...s.takes, ...s.sets]);
        expect([paid(ADAMANT), paid(ADAMANT_ARMOR), paid(EXCALIBUR), paid(KNIFE)]).toEqual([[RAT_TAIL, 0x4a], [PINK_TAIL], [0x4c], [248, 0x4f]]);
    });
});
