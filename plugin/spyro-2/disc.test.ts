import type { AssetOutput, MapLandmark } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { decodeItype, opName } from '../mips.js';
import { SPYRO_SECOND } from '../spyro/formats.js';
import { SPYRO_METRE } from '../spyro/level-map.js';
import { spyroView } from '../spyro/level-file.js';
import { spyroReach } from '../spyro/reach.js';
import { spyroFaces, spyroGround } from '../spyro/world.js';
import { SPYRO2_BUILDS, SPYRO2_RAM } from './addresses.js';
import { buildSpyro2Level, spyro2File, spyro2LevelFile, spyro2Things } from './assets.js';
import { openedSpyro2Disc, SPYRO2_DISC } from './discs.fixtures.js';
import { SPYRO2_THING, spyro2Stands, spyro2Worth } from './pins.js';
import { SPYRO2_SKILL_POINTS } from './notes/skill-points.js';
import { SPYRO2_GUIDE } from './guide.js';
import { SPYRO2_LEVEL_NOTES } from './notes/levels.js';
import { SPYRO2_GEMS_A_LEVEL, SPYRO2_MOVES, SPYRO2_PLACES, SPYRO2_TOLL_LIST, spyro2HasGems, type Spyro2Level } from './places.js';

/*
 * On the player's own disc: each address in the routine `addresses.ts` names beside it, and every level against the game's own tables of
 * what there is. Those are read here from the disc: none of them is written down.
 */
const EXE_HEAD = 0x800;
/** Where each routine begins and ends, and which of the addresses it is to load, store or point at. */
const ROUTINES: Readonly<Record<string, readonly [from: number, bytes: number, ...names: (keyof typeof SPYRO2_RAM)[]]>> = {
    'the turn of every frame': [0x8001b140, 0x13c, 'doing'],
    'the loading of a level': [0x8001c734, 0xec8, 'level', 'demo', 'frames', 'position', 'facing', 'lives', 'gemsHeld', 'gemsIn', 'orbsIn', 'taken', 'visited'],
    'a gem taken': [0x80039678, 0x1f4, 'gemsHeld', 'gemsIn', 'taken'],
    'the orders of who talks': [0x8003a0d8, 0x490, 'orbs', 'orbsIn', 'talismansIn', 'tolls', 'gemsHeld'],
    'talking': [0x80016328, 0xe3c, 'doing', 'talismans', 'talismansIn'],
    'the count of skill points': [0x800175a4, 0x100, 'skills'],
    'play': [0x800159c8, 0x21c, 'doing', 'demo', 'sparx'],
};
/** The game's own lists of what there is, by its place for a level: gems by the hundred, orbs, the kind of its talisman. */
const SKILL_NAMES = 0x80064720;
const [GEMS_MOST, ORBS_MOST, TALISMAN_KIND, NUMBERS] = [0x800647f4, 0x80064834, 0x800648f4, 0x80064994];

/** The slots of the file that hold the levels' programs: one a level, the one before its pictures and world. */
const PROGRAM_SLOT = 14;
const SKILL_BYTES = 17;
/** "3 Laps of Supercharge", by its place in the list. */
const LAPS = 3;
/** The seaweed's own routine is in the first home's program too: "All Seaweed" is the towers' (S2AP). */
const ALSO_MARKED: Readonly<Record<string, readonly number[]>> = { summer_forest: [14] };

const suite = SPYRO2_DISC === '' ? describe.skip : describe;
suite('Spyro 2: the disc', () => {
    const disc = SPYRO2_DISC === '' ? undefined : openedSpyro2Disc();
    const opened = () => {
        if (!disc) throw new Error('no disc');
        return disc;
    };
    const exeView = () => {
        const { bytes, loadAddress } = opened().exe;
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        return { view, at: (address: number): number => address - loadAddress + EXE_HEAD };
    };
    /** Every whole address a run of code makes, from the two halves it is written in. */
    const reaches = (from: number, bytes: number): Set<number> => {
        const { view, at } = exeView();
        const [found, high] = [new Set<number>(), new Map<number, number>()];
        for (let pc = from; pc < from + bytes; pc += 4) {
            const word = view.getUint32(at(pc), true);
            const { op, rs, rt, imm } = decodeItype(word);
            const base = high.get(rs);
            if (opName(word) === 'lui') high.set(rt, ((imm & 0xffff) << 16) >>> 0);
            else if (base !== undefined && (opName(word) === 'addiu' || op >= 0x20)) {
                found.add(base + imm);
                if (opName(word) === 'addiu') high.set(rt, base + imm);
            }
        }
        return found;
    };

    it('SPYRO2-18: is the build that is read, and its program keeps things where the reader looks', () => {
        expect(SPYRO2_BUILDS.map(b => b.id)).toContain(opened().buildId);
        const missing = Object.entries(ROUTINES).flatMap(([routine, [from, bytes, ...names]]) => {
            const found = reaches(from, bytes);
            return names.filter(name => !found.has(SPYRO2_RAM[name])).map(name => `${name} in ${routine}`);
        });
        expect(missing).toEqual([]);
        const proved = new Set(Object.values(ROUTINES).flatMap(([, , ...names]) => names));
        expect(Object.keys(SPYRO2_RAM).filter(name => ![...proved].some(p => p === name))).toEqual([]);
    });

    it('SPYRO2-18: what is written of each level, and of what Moneybags asks, is what the game’s own lists say', () => {
        const { view, at } = exeView();
        const talismans = [...SPYRO2_PLACES].map(({ at: i }) => view.getUint8(at(TALISMAN_KIND) + i) !== 0);
        for (const { at: i, id, number, orbs } of SPYRO2_PLACES) expect([id, view.getUint8(at(NUMBERS) + i), view.getUint8(at(ORBS_MOST) + i)]).toEqual([id, number, orbs]);
        expect(SPYRO2_PLACES.map(p => p.hasTalisman)).toEqual(talismans);
        for (const [toll, { gems }] of SPYRO2_TOLL_LIST) expect([toll, view.getInt16(at(SPYRO2_RAM.tolls) + 4 * toll, true)]).toEqual([toll, gems]);
    });

    it('SPYRO2-19: every gem, orb and talisman of the game’s own lists is a pin on the Map of its level', { timeout: 180_000 }, () => {
        const read = spyro2File(opened());
        const { view, at } = exeView();
        const sold = new Set<string>();
        for (const level of SPYRO2_PLACES) {
            const { things } = spyro2Things(spyro2LevelFile(read, level).things());
            const pins = landmarksOf(buildSpyro2Level(level.id, read));
            expect([level.id, new Set(pins.map(p => p.id)).size]).toEqual([level.id, pins.length]);
            /* a speedway pays for its targets, and has none lying in it */
            const isPaid = level.kind === 'speedway';
            const most = 100 * view.getUint8(at(GEMS_MOST) + level.at);
            expect([level.id, spyro2HasGems(level) ? SPYRO2_GEMS_A_LEVEL : 0]).toEqual([level.id, most]);
            const lying = pins.filter(p => p.category === 'gems' || p.category === 'containers').reduce((all, { label }) => all + Number(/worth (\d+)$/.exec(label)?.[1]), 0);
            expect([level.id, things.reduce((all, thing) => all + spyro2Worth(thing), 0), lying]).toEqual([level.id, isPaid ? 0 : most, isPaid ? 0 : most]);
            const bits = pins.filter(p => p.category === 'orbs').flatMap(orbBits);
            expect([level.id, [...bits].sort((a, b) => a - b)]).toEqual([level.id, Array.from({ length: level.orbs }, (_, i) => i)]);
            expect([level.id, pins.filter(p => p.category === 'talismans').length]).toEqual([level.id, level.hasTalisman ? 1 : 0]);
            for (const { context } of pins.filter(p => p.category === 'moneybags')) sold.add(context ?? '');
        }
        for (const { toll } of SPYRO2_MOVES) expect([...sold].filter(what => what.includes(SPYRO2_TOLL_LIST.get(toll)?.what ?? 'nothing'))).toHaveLength(1);
    });

    it('SPYRO2-25: each skill point has the name the game’s own list gives it', () => {
        const { view, at } = exeView();
        const nameAt = (i: number): string => {
            const from = at(view.getUint32(at(SKILL_NAMES) + 4 * i, true));
            const letters: string[] = [];
            for (let k = from; view.getUint8(k) !== 0; k++) letters.push(String.fromCharCode(view.getUint8(k)));
            return letters.join('');
        };
        expect(SPYRO2_SKILL_POINTS.map(({ at: i, name }) => [i, name])).toEqual(SPYRO2_SKILL_POINTS.map(({ at: i }) => [i, nameAt(i)]));
        /* the one left out is the one before it again */
        expect([4, 3].map(nameAt)).toEqual([nameAt(3), nameAt(3)]);
        expect(SPYRO2_SKILL_POINTS.map(s => s.at).sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
    });

    /** The whole words of a level's own program: it is in the slot before the level's. */
    const programOf = ({ at }: Pick<Spyro2Level, 'at'>): number[] => {
        const read = spyro2File(opened());
        const words = (from: number, bytes: number): number[] => {
            const view = spyroView(read(from, bytes));
            return Array.from({ length: bytes >> 2 }, (_, i) => view.getUint32(4 * i, true));
        };
        const [start = 0, bytes = 0] = words(8 * (PROGRAM_SLOT + 2 * at), 8);
        return words(start, bytes);
    };
    /** An address made by two instructions, one right after the other: which register has it, and what the second one is. */
    const madeAt = (words: readonly number[], i: number): { readonly address: number; readonly op: number; readonly rt: number } | undefined => {
        const [high, low] = [words[i] ?? 0, words[i + 1] ?? 0];
        const [{ rt: from, imm }, { op, rs, rt, imm: rest }] = [decodeItype(high), decodeItype(low)];
        return opName(high) === 'lui' && rs === from ? { address: (((imm & 0xffff) << 16) >>> 0) + rest, op, rt } : undefined;
    };

    it('SPYRO2-25: each skill point is marked by the program of its own level', () => {
        const speedways = SPYRO2_PLACES.filter(p => p.kind === 'speedway');
        for (const level of SPYRO2_PLACES) {
            const words = programOf(level);
            const marks = new Set(words.flatMap((_, i) => { const at = (madeAt(words, i)?.address ?? 0) - SPYRO2_RAM.skills; return at >= 0 && at < SKILL_BYTES ? [at] : []; }));
            /* a run of the supercharge is timed in every level, so where its laps count is S2AP's word */
            const isTimed = marks.delete(LAPS);
            if (level.kind === 'level') expect([level.id, isTimed]).toEqual([level.id, true]);
            /* the speedways share one routine, that counts on from the first one's */
            const which = level.kind === 'speedway' ? [...marks].map(at => at + speedways.indexOf(level)) : [...marks];
            const own = SPYRO2_SKILL_POINTS.filter(s => s.level === level.id && s.at !== LAPS).map(s => s.at);
            expect([level.id, which.sort((a, b) => a - b)]).toEqual([level.id, [...own, ...(ALSO_MARKED[level.id] ?? [])].sort((a, b) => a - b)]);
        }
        expect(SPYRO2_SKILL_POINTS.find(s => s.at === LAPS)?.level).toBe('fracture_hills');
    });

    it('SPYRO2-26, SPYRO2-28: the orbs a way is said to ask for are what its home’s own program compares them with', () => {
        const asked = (id: string): number[] => {
            const words = programOf(SPYRO2_PLACES.find(p => p.id === id) ?? { at: -1 });
            return words.flatMap((_, i) => {
                const made = madeAt(words, i);
                if (made?.address !== SPYRO2_RAM.orbs) return [];
                const next = words.slice(i + 2, i + 8).find(word => opName(word) === 'slti' && decodeItype(word).rs === made.rt);
                return next === undefined ? [] : [decodeItype(next).imm];
            });
        };
        const told = (home: string, text: string): string[] => [...text.matchAll(/(\d+) orbs/g)].map(([, orbs]) => `${home} ${orbs}`);
        const said = [
            ...(SPYRO2_GUIDE.walkthrough?.chapters.flatMap(c => c.steps) ?? []).filter(s => s.id !== 'to_dragon_shores').flatMap(s => [...told(s.locationId ?? '', s.text), ...(s.done && 'counter' in s.done && s.done.counter === 'orbs' ? [`${s.locationId} ${s.done.gte}`] : [])]),
            ...told('dragon_shores', SPYRO2_LEVEL_NOTES.dragon_shores?.through ?? ''),
            ...Object.entries(SPYRO2_LEVEL_NOTES).flatMap(([id, { later = [] }]) => later.flatMap(need => (typeof need === 'number' ? [`${id} ${need}`] : []))),
        ];
        const homes = ['summer_forest', 'autumn_plains', 'winter_tundra', 'dragon_shores'];
        const does = homes.flatMap(id => asked(id).map(orbs => `${id} ${orbs}`));
        expect(said.filter(one => !does.includes(one))).toEqual([]);
        /* two homes share a routine, so a number one of them says is enough */
        const numbers = (all: readonly string[]) => [...new Set(all.map(one => Number(one.split(' ')[1])))].sort((a, b) => a - b);
        expect(numbers(said)).toEqual(numbers(does));
    });

    it('SPYRO2-23, SPYRO2-24, SPYRO2-26: every pin a step or a price is sent to is there, and every level walked in has one way home', { timeout: 180_000 }, () => {
        const read = spyro2File(opened());
        const pins = new Map(SPYRO2_PLACES.map(({ id }) => [id, landmarksOf(buildSpyro2Level(id, read))]));
        const has = (level: string | undefined, pin: string): boolean => (pins.get(level ?? '') ?? []).some(p => p.id === pin);
        const steps = SPYRO2_GUIDE.walkthrough?.chapters.flatMap(c => c.steps) ?? [];
        expect(steps.filter(s => s.pinId !== undefined && !has(s.locationId, s.pinId)).map(s => s.id)).toEqual([]);
        const sellers = [...SPYRO2_TOLL_LIST].map(([toll, { level, thing, what }]) => [toll, pins.get(level)?.find(p => p.id === `thing_${thing}`)?.context?.includes(what)]);
        expect(sellers.filter(([, is]) => is !== true)).toEqual([]);
        for (const { id, kind } of SPYRO2_PLACES) expect([id, pins.get(id)?.filter(p => p.label === 'Way home').length]).toEqual([id, kind === 'level' ? 1 : 0]);
        expect([...pins.values()].flat().filter(p => p.label === 'Whirlwind').length).toBeGreaterThan(20);
    });

    it('SPYRO2-20: gems that lie about are over ground that is drawn, and every pin is inside the Map', { timeout: 180_000 }, () => {
        const read = spyro2File(opened());
        const off: string[] = [];
        for (const level of SPYRO2_PLACES.filter(l => l.kind !== 'speedway')) {
            const file = spyro2LevelFile(read, level);
            const { start, things } = spyro2Things(file.things());
            const stands = spyro2Stands(things);
            const { reached } = spyroReach(spyroGround(file.world(), SPYRO_SECOND), [start, ...stands]);
            const isOver = ({ x, y, z }: { x: number; y: number; z: number }): boolean => [-512, 0, 512].some(dx => [-512, 0, 512].some(dy => reached(x + dx, y + dy).some(g => g <= z + 400 && z - g < 4000)));
            const lost = stands.filter(({ type }) => type === SPYRO2_THING.gem).filter(thing => !isOver(thing));
            /* one gem of the first home is on a bank under water, too steep to stand on */
            if (lost.length > (level.id === 'summer_forest' ? 1 : 0)) off.push(`${level.id}: ${lost.length}`);
            const place = buildSpyro2Level(level.id, read).at(-1);
            if (place?.kind !== 'location') throw new Error(level.id);
            const [layer] = place.location.map?.layers ?? [];
            const [width = 0, height = 0] = layer?.viewBox ?? [];
            const outside = (layer?.landmarks ?? []).filter(({ kind, world: [wx, , wz] }) => {
                const [u, v] = [(layer?.affine[0] ?? 0) * wx + (layer?.affine[2] ?? 0), (layer?.affine[4] ?? 0) * wz + (layer?.affine[5] ?? 0)];
                return kind !== 'calibration' && (u < 0 || v < 0 || u > width || v > height);
            });
            expect([level.id, outside.map(p => p.label)]).toEqual([level.id, []]);
        }
        expect(off).toEqual([]);
    });

    it('SPYRO2-21: the faces fit the ground he is held up by: he starts on one in every level', () => {
        const read = spyro2File(opened());
        const far: string[] = [];
        for (const level of SPYRO2_PLACES) {
            const file = spyro2LevelFile(read, level);
            const { start } = spyro2Things(file.things());
            const faces = spyroFaces(file.world(), SPYRO_SECOND);
            let near = Infinity;
            for (let i = 0; i < faces.count; i++) {
                if (faces.up[i] !== 1) continue;
                const [xs, ys, zs] = [0, 1, 2].map(axis => [0, 1, 2, 3].map(k => faces.at[12 * i + 3 * k + axis] ?? 0));
                if (!xs || !ys || !zs || Math.min(...xs) > start.x || Math.max(...xs) < start.x || Math.min(...ys) > start.y || Math.max(...ys) < start.y) continue;
                near = Math.min(near, Math.abs(start.z - Math.max(...zs)));
            }
            /* a speedway starts in the air */
            if (level.kind !== 'speedway' && near / SPYRO_METRE >= 2) far.push(`${level.id}: ${near}`);
        }
        expect(far).toEqual([]);
    });
});

function orbBits({ collectedBy }: MapLandmark): number[] {
    const masks = [...JSON.stringify(collectedBy ?? {}).matchAll(/"mask":(\d+)/g)].map(([, mask]) => Number(mask));
    return masks.map(mask => Math.log2(mask));
}
function landmarksOf(outputs: readonly AssetOutput[]): MapLandmark[] {
    const place = outputs.at(-1);
    return place?.kind === 'location' ? (place.location.map?.layers ?? []).flatMap(l => l.landmarks) : [];
}
