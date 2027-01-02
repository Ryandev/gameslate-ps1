import { CollectibleEntrySchema, decodeHeights, findPinPicture, strokesAtEveryHeight, type AssetOutput, type MapLandmark } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { decodeItype, opName } from '../mips.js';
import { SPYRO_FIRST } from '../spyro/formats.js';
import { spyroSections } from '../spyro/level-file.js';
import { SPYRO_METRE } from '../spyro/level-map.js';
import { spyroReach } from '../spyro/reach.js';
import { spyroShapeFaces, spyroShineOf, type SpyroShine } from '../spyro/shapes.js';
import { spyroThings } from '../spyro/things.js';
import { spyroFaces, spyroGround } from '../spyro/world.js';
import { SPYRO1_BUILDS, SPYRO1_EGG_LEVELS, SPYRO1_RAM, SPYRO1_THING_RECORD } from './addresses.js';
import { buildSpyro1Level, spyro1ExtractorFor, spyro1File, spyro1LevelFile } from './assets.js';
import { openedSpyro1Disc, SPYRO1_DISC } from './discs.fixtures.js';
import { SPYRO1_DRAWN, spyro1FigureParts } from './figures.js';
import { spyro1FoeFacts } from './foe-notes.js';
import { SPYRO1_GUIDE } from './guide.js';
import { spyro1Lists } from './lists.js';
import { SPYRO1_SCREEN } from './notes/story.js';
import { SPYRO1_FOES } from './notes/foes.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { spyro1Pack } from './pack.js';
import { SPYRO1_GEMS, SPYRO1_THING, spyro1Pins, spyro1Stands } from './pins.js';
import { SPYRO1_BOSS_BEGINS, SPYRO1_BOSS_KINDS, SPYRO1_BOSS_THINGS, SPYRO1_HOLDS, SPYRO1_PLACES, spyro1Place } from './places.js';

/*
 * On the player's own disc: each address in the routine `addresses.ts` names beside it, and every level against the game's own tables of
 * what there is, which are read here from the disc. What `SPYRO1_HOLDS` writes down of them, as every guide does, is held against them too.
 */
const EXE_HEAD = 0x800;
/** Where each routine begins and ends, and which of the addresses it is to load, store or point at. */
const ROUTINES: Readonly<Record<string, readonly [from: number, to: number, ...names: (keyof typeof SPYRO1_RAM)[]]>> = {
    ResetLevelState: [0x800125fc, 0x80012780, 'treasureIn', 'dragonsIn', 'eggsIn', 'lives', 'sparx', 'treasure', 'dragons', 'eggs', 'key', 'taken'],
    BuildLoadedLevelRuntime: [0x8001364c, 0x800144c8, 'frames', 'level', 'doing', 'position', 'facing', 'demo', 'key', 'taken', 'sparx', 'things', 'thingsEnd'],
    PauseMenu_Draw: [0x8001b4a0, 0x8001c590, 'treasure', 'dragons', 'eggs', 'treasureIn', 'dragonsMost', 'eggsMost', 'treasureMost'],
    CommitActorKillGems: [0x8003b850, 0x8003b9d4, 'treasure', 'treasureIn', 'taken'],
    BuildSaveGameBuffer: [0x80059900, 0x80059b00, 'treasureIn', 'dragonsIn', 'eggsIn', 'visited', 'exited', 'taken'],
};

/** What neither flies nor walks, beside the gems. */
const LIES = [SPYRO1_THING.dragon, SPYRO1_THING.key, SPYRO1_THING.lockedChest];

const suite = SPYRO1_DISC === '' ? describe.skip : describe;
suite('Spyro the Dragon: the disc', () => {
    const disc = SPYRO1_DISC === '' ? undefined : openedSpyro1Disc();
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
    const reaches = (from: number, to: number): Set<number> => {
        const { view, at } = exeView();
        const [found, high] = [new Set<number>(), new Map<number, number>()];
        for (let pc = from; pc < to; pc += 4) {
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

    it('SPYRO1-16: is the build that is read, and its program keeps things where the reader looks', () => {
        expect(SPYRO1_BUILDS.map(b => b.id)).toContain(opened().buildId);
        const missing = Object.entries(ROUTINES).flatMap(([routine, [from, to, ...names]]) => {
            const found = reaches(from, to);
            return names.filter(name => !found.has(SPYRO1_RAM[name])).map(name => `${name} in ${routine}`);
        });
        expect(missing).toEqual([]);
        const proved = new Set(Object.values(ROUTINES).flatMap(([, , ...names]) => names));
        expect(Object.keys(SPYRO1_RAM).filter(name => ![...proved].some(p => p === name))).toEqual([]);
    });

    it('SPYRO1-27: each count that Reference explains is the one the game draws, and no other', () => {
        const [from, to, lights] = [0x80054600, 0x800557cc, 0x800758e8];
        const drawn = reaches(from, to);
        const counts = ['treasure', 'treasureIn', 'dragons', 'dragonsIn', 'eggs', 'eggsIn', 'lives', 'key', 'sparx'] as const;
        const told = SPYRO1_SCREEN.flatMap(({ rows = [] }) => rows.flatMap(({ of }) => of ?? []));
        expect([...counts.filter(name => drawn.has(SPYRO1_RAM[name])), ...(drawn.has(lights) ? ['lights'] : [])].sort()).toEqual([...told].sort());
    });

    it('SPYRO1-17: every gem, dragon and egg of the game’s own tables is a pin on the Map of its level', { timeout: 120_000 }, () => {
        const read = spyro1File(opened());
        const { view, at } = exeView();
        for (const level of SPYRO1_PLACES) {
            const { things } = spyroThings(spyro1LevelFile(read, level).things(), SPYRO_FIRST);
            const worth = things.reduce((all, { type, drops }) => all + (SPYRO1_GEMS.get(type) ?? SPYRO1_GEMS.get(drops) ?? 0), 0);
            const pins = landmarksOf(buildSpyro1Level(level.id, read));
            const treasure = pins.filter(p => ['treasure', 'chests', 'carried', 'bosses'].includes(p.category ?? '')).reduce((all, { label, context }) => all + Number(/\d+/.exec(`${label} ${context ?? ''}`)?.[0]), 0);
            const count = (category: string): number => pins.filter(p => p.category === category).length;
            /* a flight level pays for its targets, and has none lying in it */
            const isFlight = level.kind === 'flight';
            expect([level.id, worth, treasure]).toEqual([level.id, ...(isFlight ? [0, 0] : Array.from({ length: 2 }, () => view.getInt16(at(SPYRO1_RAM.treasureMost) + 2 * level.at, true)))]);
            const dragons = view.getUint8(at(SPYRO1_RAM.dragonsMost) + level.at);
            expect([level.id, count('dragons')]).toEqual([level.id, level.id === 'gnorc_gnexus' ? dragons - 1 : dragons]);
            expect([level.id, count('eggs')]).toEqual([level.id, level.at < SPYRO1_EGG_LEVELS ? view.getUint8(at(SPYRO1_RAM.eggsMost) + level.at) : 0]);
            expect([level.id, count('targets')]).toEqual([level.id, isFlight ? 32 : 0]);
            expect(count('keys')).toBe(things.some(t => t.type === SPYRO1_THING.lockedChest) ? 1 : 0);
        }
    });

    it('SPYRO1-23: what a side quest asks for is what the game’s own tables say is in the level', () => {
        const { view, at } = exeView();
        const counted = SPYRO1_PLACES.map(({ id, at: i }) => [id, view.getUint16(at(SPYRO1_RAM.treasureMost) + 2 * i, true), view.getUint8(at(SPYRO1_RAM.dragonsMost) + i), i < SPYRO1_EGG_LEVELS ? view.getUint8(at(SPYRO1_RAM.eggsMost) + i) : 0]);
        expect(SPYRO1_PLACES.map(({ id }) => { const [treasure, dragons = 0, eggs = 0] = SPYRO1_HOLDS[id] ?? [0]; return [id, treasure, dragons, eggs]; })).toEqual(counted);
    });

    it('SPYRO1-21: every step’s pin is on the Map of its home', { timeout: 120_000 }, () => {
        const read = spyro1File(opened());
        const steps = (SPYRO1_GUIDE.walkthrough?.chapters ?? []).flatMap(c => c.steps).filter(s => s.pinId !== undefined);
        const pins = new Map([...new Set(steps.map(s => s.locationId ?? ''))].map(home => [home, landmarksOf(buildSpyro1Level(home, read)).map(p => p.id)]));
        expect(pins.size).toBe(6);
        expect(steps.filter(s => !pins.get(s.locationId ?? '')?.includes(s.pinId ?? '')).map(s => s.id)).toEqual([]);
    });

    it('SPYRO1-34: the lists have all 80 dragons and 12 eggs, each on a pin of its level’s Map', { timeout: 120_000 }, () => {
        const read = spyro1File(opened());
        const [notes] = spyro1Lists(SPYRO1_PLACES.map(level => [level, spyroThings(spyro1LevelFile(read, level).things(), SPYRO_FIRST).things]));
        const rows: unknown = notes?.kind === 'notes' ? JSON.parse(notes.json) : null;
        const { dragons, eggs } = z.object({ dragons: z.array(CollectibleEntrySchema), eggs: z.array(CollectibleEntrySchema) }).parse(rows);
        expect([dragons.length, eggs.length]).toEqual([80, 12]);
        const pins = new Map(SPYRO1_PLACES.map(({ id }) => [id, new Set(landmarksOf(buildSpyro1Level(id, read)).map(p => p.id))]));
        expect([...dragons, ...eggs].filter(({ locationId = '', pinId = '' }) => !pins.get(locationId)?.has(pinId))).toEqual([]);
    });

    it('SPYRO1-32: the ground of every level is handed over as a picture, a plan and in 3D, with its heights, more than a metre from its lowest to its highest', { timeout: 120_000 }, () => {
        const read = spyro1File(opened());
        const flat = SPYRO1_PLACES.filter(place => {
            const outputs = buildSpyro1Level(place.id, read);
            expect([place.id, outputs.map(({ kind }) => kind)]).toEqual([place.id, ['image', 'floorplan', 'mesh', 'location']]);
            const plan = outputs.find(o => o.kind === 'floorplan');
            if (plan?.kind !== 'floorplan' || !plan.drawing.heights || strokesAtEveryHeight(plan.drawing).length > 0) return true;
            const { triangles } = decodeHeights(plan.drawing.heights.data);
            const heights = Array.from({ length: triangles.length / 3 }, (_, i) => triangles[3 * i + 2] ?? 0);
            return heights.reduce((a, b) => Math.max(a, b)) - heights.reduce((a, b) => Math.min(a, b)) < 1;
        });
        expect(flat.map(({ id }) => id)).toEqual([]);
    });

    it('SPYRO1-29: each boss has his own pin, by name, in his level', { timeout: 120_000 }, () => {
        const read = spyro1File(opened());
        const named = [...SPYRO1_BOSS_THINGS.keys()].map(id => [id, landmarksOf(buildSpyro1Level(id, read)).filter(p => p.category === PIN_CATEGORIES.bosses).map(p => p.label)]);
        expect(named).toEqual([...SPYRO1_BOSS_THINGS.keys()].map(id => [id, [spyro1Place(id)?.name]]));
    });

    it('SPYRO1-30: every kind of enemy with treasure has a name and a way to beat it, but two that only run from him', { timeout: 120_000 }, () => {
        const read = spyro1File(opened());
        const T = SPYRO1_THING;
        /* what holds treasure and is no enemy: chests, rocks, plants, the thieves' and the bosses' own */
        const still: readonly number[] = [194, 195, 390, 312, 401, 329, 497, T.lockedChest, T.rider, T.held, T.thief, 293, 294, ...SPYRO1_GEMS.keys(), ...SPYRO1_BOSS_KINDS.values()];
        const kinds = new Set(SPYRO1_PLACES.flatMap(place => spyroThings(spyro1LevelFile(read, place).things(), SPYRO_FIRST).things.filter(({ type, drops }) => SPYRO1_GEMS.has(drops) && !still.includes(type)).map(({ type }) => type)));
        const unnamed = [...kinds].filter(kind => !SPYRO1_FOES.has(kind));
        expect(kinds.size).toBeGreaterThan(40);
        expect(unnamed).toEqual([]);
        /* the two that another turns into */
        /* the pin of what holds treasure and has no name: those two alone */
        const RUNNERS = [293, 294];
        const nameless = new Set(SPYRO1_PLACES.flatMap(place => {
            const { things } = spyroThings(spyro1LevelFile(read, place).things(), SPYRO_FIRST);
            return spyro1Pins(place, things, []).filter(p => p.label.startsWith('Something')).map(p => things[Number(p.id.slice(6))]?.type);
        }));
        expect([...nameless].sort()).toEqual(RUNNERS);
        const never = [...SPYRO1_FOES.keys()].filter(kind => !SPYRO1_PLACES.some(place => spyroThings(spyro1LevelFile(read, place).things(), SPYRO_FIRST).things.some(({ type }) => type === kind)));
        expect(never).toEqual([51, 54]);
    });

    it('SPYRO1-31: the first world’s boss is two: the one he meets hands over to the one marked, who isn’t drawn until then', () => {
        const read = spyro1File(opened());
        for (const place of SPYRO1_PLACES.filter(({ kind }) => kind === 'boss')) {
            const file = spyro1LevelFile(read, place).things();
            const { things } = spyroThings(file, SPYRO_FIRST);
            const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
            const marked = SPYRO1_BOSS_THINGS.get(place.id) ?? -1;
            const [begins, kind] = [SPYRO1_BOSS_BEGINS.get(place.id), SPYRO1_BOSS_KINDS.get(place.id)];
            const his = things.filter(({ type }) => type === kind).map(({ index }) => index);
            if (begins === undefined) { expect([place.id, his.length]).toEqual([place.id, 1]); continue; }
            expect([place.id, his]).toEqual([place.id, [begins, marked]]);
            /* `GuardState`: each names the other, and only the first has something to let go of as he is first hit */
            const [PARTNER, LETS_GO] = [8, 10];
            expect([begins, marked].map(i => [things[i]?.word(PARTNER), (things[i]?.word(LETS_GO) ?? -1) >= 0])).toEqual([[marked, true], [begins, false]]);
            const { bytes, drawnFrom, type } = SPYRO1_THING_RECORD;
            const section = spyroSections(file, SPYRO_FIRST.things.head, SPYRO_FIRST.things.section + 1)[SPYRO_FIRST.things.section] ?? 0;
            const record = (i: number): number => section + 8 + i * bytes;
            expect([begins, marked].map(i => [view.getInt16(record(i) + type, true), view.getUint8(record(i) + drawnFrom) > 0])).toEqual([[kind, true], [kind, false]]);
        }
    });

    it('SPYRO1-20: the thing that marks a boss as beaten is his own, or one he carries', () => {
        const read = spyro1File(opened());
        for (const [id, thing] of SPYRO1_BOSS_THINGS) {
            const level = spyro1Place(id);
            if (!level) throw new Error(id);
            const { things } = spyroThings(spyro1LevelFile(read, level).things(), SPYRO_FIRST);
            let by = things[thing];
            while (by?.type === SPYRO1_THING.rider) by = things[by.word(0)];
            expect([id, by?.type]).toEqual([id, SPYRO1_BOSS_KINDS.get(id)]);
            const marked = things[thing];
            expect([id, SPYRO1_GEMS.has(marked?.drops ?? 0)]).toEqual([id, true]);
        }
    });

    it('SPYRO1-18: what is to take lies on the ground that is drawn, but for what flies, and inside the Map', { timeout: 120_000 }, () => {
        const read = spyro1File(opened());
        const off: string[] = [];
        for (const level of SPYRO1_PLACES.filter(l => l.kind !== 'flight')) {
            const file = spyro1LevelFile(read, level);
            const { start, things } = spyroThings(file.things(), SPYRO_FIRST);
            const stands = spyro1Stands(things);
            const { reached } = spyroReach(spyroGround(file.world(), SPYRO_FIRST), [start, ...stands]);
            const isOver = ({ x, y, z }: { x: number; y: number; z: number }): boolean => [-512, 0, 512].some(dx => [-512, 0, 512].some(dy => reached(x + dx, y + dy).some(g => g <= z + 400 && z - g < 4000)));
            const lying = stands.filter(({ type }) => SPYRO1_GEMS.has(type) || LIES.some(kind => kind === type));
            const lost = lying.filter(thing => !isOver(thing));
            /* one gem of the third home is over a pit */
            if (lost.length > 1) off.push(`${level.id}: ${lost.length} of ${lying.length}`);
            const place = buildSpyro1Level(level.id, read).at(-1);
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

    it('SPYRO1-19: the faces fit the ground he is held up by: he starts on one in every level', () => {
        const read = spyro1File(opened());
        for (const level of SPYRO1_PLACES) {
            const file = spyro1LevelFile(read, level);
            const { start } = spyroThings(file.things(), SPYRO_FIRST);
            const faces = spyroFaces(file.world(), SPYRO_FIRST);
            let near = Infinity;
            for (let i = 0; i < faces.count; i++) {
                if (faces.up[i] !== 1) continue;
                const [xs, ys, zs] = [0, 1, 2].map(axis => [0, 1, 2, 3].map(k => faces.at[12 * i + 3 * k + axis] ?? 0));
                if (!xs || !ys || !zs || Math.min(...xs) > start.x || Math.max(...xs) < start.x || Math.min(...ys) > start.y || Math.max(...ys) < start.y) continue;
                near = Math.min(near, Math.abs(start.z - Math.max(...zs)));
            }
            /* a flight starts in the air */
            if (level.kind !== 'flight') expect([level.id, near / SPYRO_METRE < 2]).toEqual([level.id, true]);
        }
    });

    it('SPYRO-02: the colours read are those that lie over the pictures, not the plain ones of the far distance', { timeout: 120_000 }, () => {
        const read = spyro1File(opened());
        for (const level of SPYRO1_PLACES) {
            const file = spyro1LevelFile(read, level);
            const { colour } = spyroFaces(file.world(), SPYRO_FIRST);
            /* 128 leaves a picture as it is, so some of them light it past that; the plain ones hardly ever do */
            const strongest = colour.reduce((all, c) => all + Math.max(c & 255, (c >> 8) & 255, (c >> 16) & 255), 0) / colour.length;
            expect([level.id, strongest > 70]).toEqual([level.id, true]);
        }
    });

    it('SPYRO1-38: every enemy and boss has a picture, from its shape on the disc', { timeout: 120_000 }, () => {
        const read = spyro1File(opened());
        const held = SPYRO1_PLACES.map(level => [level, spyroThings(spyro1LevelFile(read, level).things(), SPYRO_FIRST).things] as const);
        const pictures = new Map([0, 1, 2, 3, 4, 5].flatMap(world => spyro1FigureParts(world, held, level => spyro1LevelFile(read, level))).flatMap(out => (out.kind === 'image' ? [[out.id, out.pixels] as const] : [])));
        expect([...pictures.keys()].sort()).toEqual(Object.values(spyro1FoeFacts(held)).map(({ picture }) => picture).sort());
        expect(pictures.size).toBe(SPYRO1_DRAWN.length);
        /* more than a few lines in its square of 128 */
        const thin = [...pictures].filter(([, pixels]) => pixels.filter((dot, i) => i % 4 === 3 && dot > 200).length < 1000);
        expect(thin.map(([id]) => id)).toEqual([]);
        /* every world that can be picked has somebody in it, and every card says where he is */
        const facts = Object.values(spyro1FoeFacts(held));
        for (const { id: by, choices } of spyro1Pack.catalogue.actorNotes?.reference?.filters ?? [])
            expect(choices.filter(({ id }) => !facts.some(({ filters }) => filters?.[by]?.includes(id)))).toEqual([]);
        expect(facts.filter(({ where }) => where?.length !== 1)).toEqual([]);
    });

    it('SPYRO1-38: the game has one figure for two or three kinds five times, and no more often', { timeout: 120_000 }, () => {
        const read = spyro1File(opened());
        const levels = SPYRO1_PLACES.map(level => spyro1LevelFile(read, level)).map(file => ({ file, things: spyroThings(file.things(), SPYRO_FIRST).things }));
        const coloursOf = (kind: number): string[] => {
            const home = levels.find(({ things }) => things.some(({ type }) => type === kind));
            const [shape, stands] = [home?.file.shapes().get(kind), home?.things.find(({ type }) => type === kind)];
            return home && shape && stands ? faceColours(shape, home.file.pictures(), spyroShineOf(home.file.things(), stands)) : [];
        };
        const shapes = [...SPYRO1_FOES].map(([kind, { name }]) => ({ name, faces: coloursOf(kind) })).filter(({ faces }) => faces.length > 0);
        /* the two that another turns into start in no level */
        expect(shapes).toHaveLength(SPYRO1_FOES.size - 2);
        const isOne = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.filter((face, i) => face === b[i]).length > 0.95 * a.length;
        const alike = shapes.flatMap(({ name, faces }, i) => shapes.slice(i + 1).filter(other => other.name !== name && isOne(faces, other.faces)).map(other => [name, other.name]));
        expect(alike).toEqual([
            ['Big gnorc in a dress', 'Big gnorc in red'],
            ['Green wizard who moves the ground', 'Wizard on moving ground'],
            ['Armoured gnorc with a staff', 'Gnorc in armour who gives orders'],
            ['Blue wizard', 'Blue wizard with bolts'],
            ['Blue wizard', 'Blue wizard on a ledge'],
            ['Blue wizard with bolts', 'Blue wizard on a ledge'],
            ['Big gnorc on his hands', 'Big gnorc who kicks'],
        ]);
    });

    it('SPYRO1-30: the bats, who carry nothing, have a name too, and are in Ice Cavern alone', { timeout: 120_000 }, () => {
        const read = spyro1File(opened());
        const held = SPYRO1_PLACES.map(level => [level, spyroThings(spyro1LevelFile(read, level).things(), SPYRO_FIRST).things] as const);
        expect(spyro1FoeFacts(held)['bat']).toMatchObject({ name: 'Bat', picture: 'bat', where: ['Ice Cavern'] });
        const all = held.flatMap(([, things]) => things);
        const empty = [...SPYRO1_FOES].filter(([kind]) => all.some(({ type }) => type === kind) && !all.some(({ type, drops }) => type === kind && SPYRO1_GEMS.has(drops)));
        expect(empty.map(([, { name }]) => name)).toEqual(['Bat']);
    });

    it('SPYRO1-37: no pin but a boss’s own has the picture of an enemy, and his has his', { timeout: 120_000 }, () => {
        const read = spyro1File(opened());
        const held = SPYRO1_PLACES.map(level => [level, spyroThings(spyro1LevelFile(read, level).things(), SPYRO_FIRST).things] as const);
        const actorNotes = spyro1FoeFacts(held);
        const built = { actorNotes, actors: new Set(Object.keys(actorNotes)) };
        const shown = SPYRO1_PLACES.flatMap(({ id }) => landmarksOf(buildSpyro1Level(id, read)).flatMap(pin => {
            const picture = findPinPicture(pin, built, { pinRules: [], locationId: id });
            return picture ? [[id, pin.category, picture.id]] : [];
        }));
        expect(shown).toEqual(SPYRO1_PLACES.filter(({ kind }) => kind === 'boss').map(({ id }) => [id, PIN_CATEGORIES.bosses, `boss_${id}`]));
    });

    it('SPYRO1-15: lists a part for each level from the disc itself', () => {
        expect(spyro1ExtractorFor()).toBeDefined();
        expect(opened().findFile('WAD.WAD')?.size).toBeGreaterThan(0);
    });
});

/** The colours at the corners of each face: the same however one stands and whatever its size, where two pictures differ by how each stands. */
function faceColours(shape: Uint8Array, memory: Uint8Array, shine: SpyroShine | undefined): string[] {
    const poses = Array.from({ length: 8 }, (_, moves) => ({ moves, frame: 0 }));
    /* the shine on armour is the level's own and moves with the corners, so it is left out but for one whose faces have nothing else */
    for (const pose of [...poses, ...poses.map(pose => ({ ...pose, shine }))]) {
        try {
            const faces = spyroShapeFaces(shape, memory, pose);
            if (faces.length > 0) return faces.map(({ corners, texel }) => JSON.stringify(corners.map(({ u, v, light }) => [texel(u, v), light])));
        } catch {
            /* a shape leaves some of its moves out: the next one is tried, and one with none fails the count */
        }
    }
    return [];
}

function landmarksOf(outputs: readonly AssetOutput[]): MapLandmark[] {
    const place = outputs.at(-1);
    return place?.kind === 'location' ? (place.location.map?.layers ?? []).flatMap(l => l.landmarks) : [];
}
