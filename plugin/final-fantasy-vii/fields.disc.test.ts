import { createHash } from 'node:crypto';
import { catalogueRowPins, isPinHidden, rowPinProblems } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { type PsxDisc } from '../psx-iso.js';
import { paintFf7Field } from './background.js';
import { withFf7Disc } from './player-disc.fixtures.js';
import { listFf7Fields, readFf7File, readFf7FileTable, ROW_BYTES } from './disc-files.js';
import { FF7_FIELDS, readFf7Field } from './field-file.js';
import { ff7MarkKey, ff7PersonSpots, readFf7FieldFinds } from './field-finds.js';
import { readFf7People } from './field-people.js';
import { readFf7FieldWords } from './field-script.js';
import { buildFf7Part, Ff7Discs } from './assets.js';
import { ff7NameLists, FF7_KERNEL_FILE, readFf7Kernel } from './kernel.js';
import { seenThrough } from '../painted-room.js';
import { ff7Floor } from './map.js';
import { heldBack, stateAt } from './guide.fixtures.js';
import { FF7_NAMED_AFTER, FF7_SPELLINGS, FF7_TWICE_NAMED, ff7PlaceName } from './place-names.js';
import { ff7NamedFrom, ff7ReachedWhen } from './place-story.js';
import { FF7_BOSS_FIGHTS } from './boss-fights.js';
import { ff7FightsIn, ff7LineUps } from './fights.fixtures.js';
import { FF7_BANK_BYTES, FF7_ENEMY, FF7_MARKS } from './addresses.js';
import { FF7_FIGHTS_FILE, ff7EnemyNotes, readFf7Enemies } from './enemies.js';
import { FF7_BOSSES, FF7_ELEMENTS, FF7_ENEMY_NAMES, ff7EnemyKey } from './enemy-names.js';
import { ff7WordsOf } from './item-guide.js';
import { ff7BitsAskedFor, ff7MarkOrders, type Ff7MarkOrder } from './mark-orders.fixtures.js';
import { ff7Pack } from './pack.js';
import { FF7_REGISTRY_LOCATIONS, ff7IsWorldField, ff7FieldLocation } from './places.js';
import { FF7_QUEST_SPOTS } from './quest-spots.js';
import { FF7_STEP_GOALS } from './step-goals.js';
import { FF7_STEP_PLACE, FF7_STEP_SHOWN, FF7_TRAIN_OVER } from './steps.js';
import { FF7_STORY_POINTS } from './story.js';
import { ff7Entrances, ff7ScriptedGround, readFf7MeshScripts } from './world-entrances.js';
import { ff7Marsh, ff7WorldNames } from './world-map.js';
import { FF7_WORLD_NAME_STEPS } from './world-names.fixtures.js';
import { FF7_ITEMS } from './things.js';

/*
 * Every field of a player's own disc through the readers, which were written from documents alone:
 * the first thing to run once a disc is there (README). Expectations come from the disc itself.
 */
const file = process.env.FF7_CD1_ROM;
const DISCS = [1, 2, 3].flatMap(number => {
    const path = process.env[`FF7_CD${number}_ROM`];
    return path === undefined ? [] : [{ number, path }];
});
const SWEEP_MS = 900_000;
/** A line hung over the scrapyard's slope, whose middle is above the ground its ends lie on. */
const FF7_GOALS_OFF_THE_GROUND = ['goal_step_junkyard'];
/** The rocket's code: the room it is entered in, the bits that keep how that went, and the story number its flight ends with. */
const ROCKET = { codeRoom: 566, howItWent: [4, 5, 6, 7].map(bit => ff7MarkKey({ index: FF7_BANK_BYTES + 134, bit })), over: 1318, sceneAfter: 742 };
/** The boot program the decomp rebuilds byte for byte (its `config/`): its addresses are this one's. */
const DECOMP_BOOT = { name: 'SCUS_941.63', sha1: 'a95e8b16b97071203b953bb81a33980509262f30' } as const;
/** The part of the ground's corners that must lie on the picture, over the whole disc. */
const MOST_OF_THEM = 0.8;

/** Where the way out leads that Next marks, by its step: the slots in `step-goals.ts` are only numbers. */
const FF7_WAYS_OUT_LEAD_TO: Readonly<Record<string, number>> = {
    step_station_guards: 117, step_reactor1_down: 121, step_reactor1_escape: 136, step_sector8_streets: 134, step_sector5_town: 172,
    step_leave_at_night: 191, step_market_leads: 205, step_market_extras: 202, step_train_graveyard: 145, step_pillar: 159, step_hq_63_64: 247,
    step_blood_trail: 266, step_kalm_leave: 2, step_chocobo_farm: 345, step_mythril_mine: 350, step_junon_beach: 429, step_junon_night: 428,
    step_costa_del_sol: 444, step_mt_corel: 459, step_chocobo_race: 511, step_gongaga: 519, step_shinra_mansion: 299, step_rocket_plane: 558,
    step_temple_maze: 606, step_temple_clock: 610, step_sleeping_forest: 619, step_forgotten_capital: 636, step_shell_climb: 627,
    step_valley_cave: 629, step_icicle_inn: 655, step_holzoff: 686, step_gaea_upper: 699, step_crater_path: 701, step_crater_wind: 710,
    step_junon_wake: 397, step_corel_train: 461, step_corel_thanks: 455, step_junon_reactor: 418, step_capital_return: 635, step_key_to_crystal: 635,
    step_raid_ducts: 733, step_final_split: 752,
};

/** How far off the ground a thing may lie, in a field's units: a person is some 300 tall. */
const A_STEP = 40;

/** The heights of the ground at a spot. */
function groundUnder(triangles: ReturnType<typeof readFf7Field>['triangles'], x: number, y: number): number[] {
    return triangles.flatMap(([a, b, c]) => {
        const across = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
        if (across === 0) return [];
        const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / across;
        const v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / across;
        return u >= 0 && v >= 0 && u + v <= 1 ? [u * a[2] + v * b[2] + (1 - u - v) * c[2]] : [];
    });
}

/** Names the Japanese game left behind, which this one's letters turn into accents. */
const LEFT_OVER = /êúô/;

const withDisc = (use: (disc: PsxDisc) => void, path = file ?? ''): void => withFf7Disc(path, use);

describe.runIf(file !== undefined)('Final Fantasy VII: a real disc', () => {
    it('FF7-01: boots the very program the addresses come from', () => {
        withDisc(disc => {
            const boot = disc.findFile(DECOMP_BOOT.name);
            if (!boot) throw new Error(`no ${DECOMP_BOOT.name} on this disc`);
            expect(createHash('sha1').update(disc.readRange(boot.lba, boot.size)).digest('hex')).toBe(DECOMP_BOOT.sha1);
        });
    });

    it('FF7-04: reads every field, and its camera puts the floor on its picture', { timeout: SWEEP_MS }, () => {
        withDisc(disc => {
            const discs = new Ff7Discs([disc]);
            const failed: string[] = [];
            let [corners, onPicture, drawn, shaded] = [0, 0, 0, 0];
            for (const { field, floor, pixels } of listFf7Fields(disc)) {
                try {
                    const read = readFf7Field(readFf7File(disc, floor));
                    const { layer, drawing } = ff7Floor(field, read, paintFf7Field(read.tiles, readFf7File(disc, pixels)), discs);
                    drawn++;
                    if (drawing.heights) shaded++;
                    for (const [x, y, z] of read.triangles.flat()) {
                        const spot = layer.camera && seenThrough(layer.camera, [x, z, y]);
                        corners++;
                        if (spot && layer.viewBox && spot.every((n, i) => n >= 0 && n <= (layer.viewBox?.[i] ?? 0))) onPicture++;
                    }
                } catch (e) {
                    /* collected, so one run names every field that doesn't fit; the list must be empty */
                    failed.push(`${field} ${floor.name}: ${String(e)}`);
                }
            }
            expect(failed).toEqual([]);
            expect(onPicture / corners).toBeGreaterThan(MOST_OF_THEM);
            /* the outline is shaded by how high the ground lies */
            expect(shaded / drawn).toBeGreaterThan(MOST_OF_THEM);
        });
    });

    it('FF7-30: fields 1 to 64 are the World Map’s, and no way out names the place it is in', { timeout: SWEEP_MS }, () => {
        withDisc(disc => {
            const table = readFf7FileTable(disc);
            const nameAt = new Map(disc.listDir('FIELD').map(f => [f.lba, f.name]));
            const namedWorld = Array.from({ length: FF7_FIELDS }, (_, field) => field).filter(field => /^WM\d+\.DAT$/.test(nameAt.get(table.getUint32(field * ROW_BYTES, true)) ?? ''));
            expect(namedWorld).toEqual(Array.from({ length: 64 }, (_, i) => i + 1));
            expect(namedWorld.filter(field => !ff7IsWorldField(field))).toEqual([]);
            expect([0, 65].filter(ff7IsWorldField)).toEqual([]);

            const discs = new Ff7Discs([disc]);
            const labels = [...discs.fields.keys()].flatMap(field =>
                buildFf7Part(ff7FieldLocation(field), discs).flatMap(o =>
                    o.kind === 'location' ? (o.location.map?.layers[0]?.landmarks ?? []).filter(p => p.kind === 'exit').map(p => ({ here: o.location.name, ...p })) : [],
                ),
            );
            expect(labels.length).toBeGreaterThan(0);
            expect(labels.filter(p => p.label === `To ${p.here}`)).toEqual([]);
            expect(labels.filter(p => /^To Field \d+$/.test(p.label) && namedWorld.includes(Number(p.label.slice('To Field '.length))))).toEqual([]);
            /* each kind is there, and a way out to the World Map opens on it */
            expect(labels.some(p => p.label.startsWith('Another part of '))).toBe(true);
            expect(new Set(labels.filter(p => p.label === 'To World Map').map(p => p.area))).toEqual(new Set(['world-map']));
        });
    });

    it('FF7-45: nine in ten of the places one walks between have a way out marked, and no two lie on one spot', { timeout: SWEEP_MS }, () => {
        withDisc(disc => {
            const discs = new Ff7Discs([disc]);
            const exits = new Map([...discs.fields.keys()].map(field => [
                field,
                buildFf7Part(ff7FieldLocation(field), discs).flatMap(o => (o.kind === 'location' ? (o.location.map?.layers[0]?.landmarks ?? []) : [])).filter(p => p.kind === 'exit'),
            ]));
            const leadTo = [...exits.values()].flat().flatMap(p => Number(/^field-(\d+)$/.exec(p.area ?? '')?.[1] ?? []));
            const walked = new Set([...[...exits].filter(([, pins]) => pins.length > 0).map(([field]) => field), ...leadTo]);
            const without = [...walked].filter(field => (exits.get(field) ?? []).length === 0);
            expect(walked.size).toBeGreaterThan(500);
            expect(without.length / walked.size).toBeLessThan(0.1);
            /* the ones the scripts make lie apart from every other */
            const stacked = [...exits].flatMap(([field, pins]) =>
                pins.filter((p, i) => p.id.startsWith('way_') && pins.some((q, j) => i !== j && Math.hypot(p.world[0] - q.world[0], p.world[2] - q.world[2]) < 20)).map(p => `${field}: ${p.id}`),
            );
            expect(stacked).toEqual([]);
            /* the town that is gone has its way back to the world, and no door */
            expect([...new Set(exits.get(714)?.map(p => p.area))]).toEqual(['world-map']);
            expect(exits.get(712)?.map(p => p.area)).toContain('field-717');
        });
    });

    it('FF7-07: reads every field’s script to its end, and most say where they are', { timeout: SWEEP_MS }, () => {
        withDisc(disc => {
            const fields = listFf7Fields(disc);
            const failed: string[] = [];
            const named = fields.filter(({ field, floor }) => {
                try {
                    return readFf7FieldWords(readFf7Field(readFf7File(disc, floor)).script).names.length > 0;
                } catch (e) {
                    /* collected, as above */
                    failed.push(`${field} ${floor.name}: ${String(e)}`);
                    return false;
                }
            });
            expect(failed).toEqual([]);
            expect(named.length / fields.length).toBeGreaterThan(0.5);
            /* one with a name of its own needs none lent, and one that lends has one */
            const has = new Set(named.map(f => f.field));
            expect(FF7_NAMED_AFTER.filter(([field, beside]) => has.has(field) || !has.has(beside))).toEqual([]);
        });
    });

    it('FF7-24: spells no place as the disc misspells it, and mends no name the disc hasn’t got', { timeout: SWEEP_MS }, () => {
        withDisc(disc => {
            const words = new Map(listFf7Fields(disc).map(({ field, floor }) => [field, readFf7FieldWords(readFf7Field(readFf7File(disc, floor)).script).names]));
            const onDisc = new Set([...words.values()].flat());
            expect([...FF7_SPELLINGS.keys()].filter(name => !onDisc.has(name))).toEqual([]);
            const shown = [...new Set([...words.keys()].map(field => ff7PlaceName(field, f => words.get(f) ?? [])))];
            /* a small first letter, and a comma or a "Bldg." with no space after it */
            expect(shown.filter(name => /^[a-z]|,\S|Bldg\.\S|[a-z]\(|Nothern|Canon/.test(name))).toEqual([]);
        });
    });

    it('FF7-09: sets the very story numbers we know in its fields’ scripts, and has every field a step looks for', { timeout: SWEEP_MS }, () => {
        withDisc(disc => {
            const fields = listFf7Fields(disc);
            /* the makers' own test rooms set every number, so they show nothing */
            const played = fields.filter(f => !f.floor.name.startsWith('BLACKBG'));
            const set = new Set(played.flatMap(({ floor }) => readFf7FieldWords(readFf7Field(readFf7File(disc, floor)).script).story));
            expect([...set].sort((a, b) => a - b)).toEqual([...FF7_STORY_POINTS]);
            const shown = Object.values(FF7_STEP_SHOWN);
            const there = new Set(fields.map(f => f.field));
            const ends = shown.flatMap(s => s.at ?? []).flatMap(at => (typeof at === 'string' ? [] : at));
            expect(ends.filter(field => !there.has(field))).toEqual([]);
        });
    });

    it('FF7-16: names every place of one name from the same story number, and holds back nothing of Next', { timeout: SWEEP_MS }, () => {
        withDisc(disc => {
            const words = new Map(listFf7Fields(disc).map(({ field, floor }) => [field, readFf7FieldWords(readFf7Field(readFf7File(disc, floor)).script).names]));
            const twice = [...words].filter(([, names]) => names.length > 1).map(([field]) => field);
            expect(twice.filter(field => !FF7_TWICE_NAMED.includes(field) && ff7NamedFrom(field) !== undefined)).toEqual([]);
            const called = [...words.keys()].map(field => ({ field, name: ff7PlaceName(field, f => words.get(f) ?? []), from: ff7NamedFrom(field) }));
            /* the makers' test rooms and scenes have no story number, and names nobody reads */
            const played = called.filter(p => p.from !== undefined);
            expect(played.length).toBeGreaterThan(600);
            const first = new Map(played.map(p => [p.name, p.from]));
            expect(played.filter(p => first.get(p.name) !== p.from)).toEqual([]);
            expect(heldBack(Object.fromEntries(called.map(({ field, name }) => [ff7FieldLocation(field), { name, ...ff7ReachedWhen(field) }])))).toEqual([]);
        });
    });

    it('FF7-09, FF7-33, FF7-34: leaves its marks in the save from the fields we say, and none is ever taken back', { timeout: SWEEP_MS }, () => {
        withDisc(disc => {
            const marks = new Map(Object.entries({ ...FF7_MARKS, trainOver: FF7_TRAIN_OVER }).map(([name, mark]) => [ff7MarkKey(mark), name]));
            const writers = new Set<string>();
            /* the makers' own test rooms set everything, and nobody plays them */
            for (const { field, floor } of listFf7Fields(disc).filter(f => !f.floor.name.startsWith('BLACKBG'))) {
                for (const { mark, change } of ff7MarkOrders(field, readFf7Field(readFf7File(disc, floor)).script)) {
                    if (marks.has(mark)) writers.add(`${marks.get(mark)}: ${change} in ${field}`);
                }
            }
            expect([...writers].sort()).toEqual(['captainHeard: set in 564', 'nibelGuardBeaten: set in 317', 'paradeOver: set in 361', 'planeGone: set in 384', 'trainOver: set in 728', 'trainOver: set in 729', 'trainOver: set in 730']);
        });
    });

    it('FF7-38, FF7-35: whoever is fought once leaves a mark that their own field sets and no other field touches', { timeout: SWEEP_MS }, () => {
        const fought = new Map([
            ...FF7_BOSS_FIGHTS.flatMap(f => (f.mark ? [[ff7MarkKey(f.mark), f.field] as const] : [])),
            ...FF7_ITEMS.flatMap(i => ff7WordsOf(i.id)?.later ?? []).flatMap(l => (l.gone ? [[ff7MarkKey(l.gone), l.field] as const] : [])),
        ]);
        expect(fought.size).toBe(5);
        withDisc(disc => {
            const changes = listFf7Fields(disc).filter(f => !f.floor.name.startsWith('BLACKBG'))
                .flatMap(({ field, floor }) => ff7MarkOrders(field, readFf7Field(readFf7File(disc, floor)).script)).filter(o => fought.has(o.mark));
            expect([...new Set(changes.map(o => `${o.mark}: ${o.change} in ${o.field}`))].sort()).toEqual([...fought].map(([mark, field]) => `${mark}: set in ${field}`).sort());
        });
    });

    it('FF7-34: goes on from the rocket whether its code was right or not', { timeout: SWEEP_MS }, () => {
        withDisc(disc => {
            const [askers, enders] = [new Set<number>(), new Set<number>()];
            for (const { field, floor } of listFf7Fields(disc).filter(f => !f.floor.name.startsWith('BLACKBG'))) {
                const { script } = readFf7Field(readFf7File(disc, floor));
                if (readFf7FieldWords(script).story.includes(ROCKET.over)) enders.add(field);
                if (ff7BitsAskedFor(script).some(bit => ROCKET.howItWent.includes(bit))) askers.add(field);
            }
            /* no field but the code's own asks how it went, and the story moves on in the scene after the pod */
            expect([...askers]).toEqual([ROCKET.codeRoom]);
            expect([...enders]).toEqual([ROCKET.sceneAfter]);
            expect(FF7_STEP_SHOWN.step_rocket_launch?.story).toBe(ROCKET.over);
        });
    });

    it('FF7-17: marks each thing with a bit no other thing has, and puts it on the ground', { timeout: SWEEP_MS }, () => {
        withDisc(disc => {
            const givers = new Map<string, Set<string>>();
            const inTheAir: string[] = [];
            let marked = 0;
            for (const { field, floor } of listFf7Fields(disc)) {
                if (floor.name.startsWith('BLACKBG')) continue;
                const read = readFf7Field(readFf7File(disc, floor));
                const { finds } = readFf7FieldFinds(read.script);
                for (const { mark, thing, kind, spot, person } of finds) {
                    const [x, y, height] = spot;
                    /* a line on a wall or a counter has no ground right under it */
                    const under = groundUnder(read.triangles, x, y);
                    if (under.length > 0 && Math.min(...under.map(z => Math.abs(z - height))) > A_STEP) inTheAir.push(`${field}: ${person}`);
                    if (mark === null) continue;
                    marked++;
                    const key = ff7MarkKey(mark);
                    givers.set(key, (givers.get(key) ?? new Set()).add(`${kind} ${thing?.id}`));
                }
            }
            expect(marked).toBeGreaterThan(250);
            expect(inTheAir).toEqual([]);
            /* one thing reached from two fields has one mark; two things never do */
            expect([...givers].filter(([, things]) => things.size > 1)).toEqual([]);
        });
    });

    it('FF7-29: shows each side quest’s own thing where that field’s script gives it', { timeout: SWEEP_MS }, () => {
        withDisc(disc => {
            const rows = catalogueRowPins(ff7Pack.catalogue);
            const wanted = new Set(rows.flatMap(row => row.pins.map(pin => pin.locationId)));
            const discs = new Ff7Discs([disc]);
            const places = [...wanted].flatMap(locationId => buildFf7Part(locationId, discs).flatMap(output =>
                output.kind === 'location' ? [{ locationId, pinIds: output.location.map?.layers.flatMap(l => l.landmarks.map(p => p.id)) ?? [] }] : [],
            ));
            expect(rows.length).toBeGreaterThan(8);
            expect(rowPinProblems(rows, places)).toEqual([]);
        });
    });

    it('FF7-37: has what each step goes to, on the ground, and its mark says no more than Next does', { timeout: SWEEP_MS }, () => {
        withDisc(disc => {
            const discs = new Ff7Discs([disc]);
            const steps = ff7Pack.catalogue.walkthrough?.chapters.flatMap(c => c.steps).filter(s => s.pinId !== undefined) ?? [];
            const inTheAir: string[] = [];
            const drawn = [...new Set(steps.map(s => s.locationId ?? ''))].flatMap(place => {
                const field = discs.fields.get(Number(place.replace('field-', '')));
                const triangles = field ? readFf7Field(readFf7File(disc, field.floor)).triangles : [];
                /* a field without what its step goes to stops here, with the step's name */
                const pins = buildFf7Part(place, discs).flatMap(o => (o.kind === 'location' ? (o.location.map?.layers[0]?.landmarks ?? []) : [])).filter(p => p.goal);
                for (const { id, world: [x, height, y] } of field ? pins : []) {
                    const under = groundUnder(triangles, x, y);
                    if (under.length > 0 && Math.min(...under.map(z => Math.abs(z - height))) > A_STEP) inTheAir.push(id);
                }
                expect(pins.filter(p => !p.goal?.always).map(p => p.label).filter(label => !steps.some(s => s.title === label))).toEqual([]);
                return pins.map(p => `${p.goal?.locationId} ${p.id}`);
            });
            expect(steps.length).toBeGreaterThan(110);
            /* two steps may go to one door */
            expect(drawn.sort()).toEqual([...new Set(steps.map(s => `${s.locationId} ${s.pinId}`))].sort());
            expect(inTheAir).toEqual(FF7_GOALS_OFF_THE_GROUND);
        });
    });

    it('FF7-37: the way out Next marks leads where the step goes', () => {
        withDisc(disc => {
            const discs = new Ff7Discs([disc]);
            const leads = Object.entries(FF7_STEP_GOALS).flatMap(([step, goal]) => {
                if (!('exit' in goal)) return [];
                const field = discs.fields.get(Number(FF7_STEP_PLACE[step]));
                const way = field && readFf7Field(readFf7File(disc, field.floor)).exits.find(e => e.slot === goal.exit);
                return [[step, way?.toField]];
            });
            expect(Object.fromEntries(leads)).toEqual(FF7_WAYS_OUT_LEAD_TO);
        });
    });

    it('FF7-38: the first of the five masters is weak to wind, as his tip says, and the others to nothing', () => {
        withDisc(disc => {
            const { actors } = ff7EnemyNotes(readFf7Enemies(new Ff7Discs([disc]).file(FF7_FIGHTS_FILE)));
            const masters = ['Gorkii', 'Shake', 'Chekhov', 'Staniv', 'Godo'].map(name => Object.entries(actors).filter(([, card]) => card.name === name).map(([, card]) => card.weakTo ?? []));
            expect(masters).toEqual([[['Wind']], [[]], [[]], [[]], [[]]]);
        });
    });

    it('FF7-38: has each great fight in the script of the field its pin is in, and no other but those without one', { timeout: SWEEP_MS }, () => {
        withDisc(disc => {
            const discs = new Ff7Discs([disc]);
            const lineUps = ff7LineUps(discs.file(FF7_FIGHTS_FILE));
            const isGreat = (fight: number): boolean => (lineUps.get(fight) ?? []).some(name => FF7_BOSSES.has(name));
            const inScripts = new Set<string>();
            /* the makers' own test rooms, and the second reactor's copy of the first one's scene, which nobody comes to */
            for (const { field, floor } of discs.fields.values()) {
                if (floor.name.startsWith('BLACKBG') || field === 132) continue;
                for (const fight of ff7FightsIn(readFf7Field(readFf7File(disc, floor)).script)) if (isGreat(fight)) inScripts.add(`${field}: ${fight}`);
            }
            const pinned = FF7_BOSS_FIGHTS.flatMap(({ field, fights }) => fights.map(fight => `${field}: ${fight}`));
            expect(pinned.filter(fight => !inScripts.has(fight))).toEqual([]);
            const without = [...inScripts].filter(fight => !pinned.includes(fight));
            /* two that come out of the sea and the sky, and the last duel, which can't be lost */
            expect(without.sort()).toEqual(['347: 980', '715: 280', '763: 925']);
        });
    });

    it('FF7-44: has whom each side quest turns on in its field, and one marsh in the whole world', { timeout: SWEEP_MS }, () => {
        withDisc(disc => {
            const discs = new Ff7Discs([disc]);
            const spots = Object.entries(FF7_QUEST_SPOTS).flatMap(([id, { later, ...first }]) => [{ id, spot: 0, ...first }, ...(later ? [{ id, spot: 0, ...later }] : [])]);
            for (const { id, field, person, spot } of spots) {
                const file = discs.fields.get(field);
                if (!file) throw new Error(`no field ${field}`);
                expect(ff7PersonSpots(readFf7Field(readFf7File(disc, file.floor)).script)[person]?.[spot], id).toBeDefined();
            }
            const marsh = ff7Marsh(discs.file('WM0.MAP'));
            /* between the Chocobo Farm and the Mythril Mine */
            expect(marsh?.x).toBeCloseTo(224_800, -4);
            expect(marsh?.z).toBeCloseTo(145_800, -4);
        });
    });

    it('FF7-39: stands four in five of the people with a name, and every save point that isn’t the player’s own', { timeout: SWEEP_MS }, () => {
        withDisc(disc => {
            const discs = new Ff7Discs([disc]);
            const all = [...discs.fields.values()].filter(({ floor }) => !floor.name.startsWith('BLACKBG')).map(({ field, floor }) => ({ field, ...readFf7People(readFf7Field(readFf7File(disc, floor)).script) }));
            const named = all.flatMap(({ field, named }) => named.map(p => ({ ...p, at: `${field} ${p.name}` })));
            const without = named.filter(p => p.stands.length === 0).map(p => p.at);
            expect(1 - without.length / named.length).toBeGreaterThanOrEqual(0.8);
            /* the last cave's are made by the player, and one waits on a scene; one keeper in a temple walks a maze */
            const LAST_CAVE = 747;
            expect(all.flatMap(({ field, saves }) => (field < LAST_CAVE && saves.some(s => s.stands.length === 0) ? [field] : []))).toEqual([610, 736]);
            expect(all.flatMap(({ field, rests }) => (rests.length > 0 ? [field] : []))).toEqual([65, 73, 331, 344, 376, 436, 444, 456, 522, 532, 555, 605, 606, 610, 714, 720]);
        });
    });

    it('FF7-39: whoever a step goes to stands there while Next is that step', { timeout: SWEEP_MS }, () => {
        withDisc(disc => {
            const discs = new Ff7Discs([disc]);
            const [steps, chapters] = [Object.entries(FF7_STEP_GOALS).filter(([, goal]) => 'standing' in goal).map(([step]) => step), ff7Pack.catalogue.walkthrough?.chapters ?? []];
            expect(steps.length).toBe(4);
            /* the scene of getting on moves the story on before anyone can be spoken to */
            const from: Readonly<Record<string, number>> = { step_train_home: 51 };
            let story = 1;
            for (const { id, locationId = '', pinId } of chapters.flatMap(c => c.steps)) {
                if (steps.includes(id)) {
                    const pin = buildFf7Part(locationId, discs).flatMap(o => (o.kind === 'location' ? (o.location.map?.layers[0]?.landmarks ?? []) : [])).find(p => p.id === pinId);
                    expect(pin && isPinHidden(pin, [], stateAt(from[id] ?? story)), `${id} at ${story}`).toBe(false);
                }
                story = Math.max(story, FF7_STEP_SHOWN[id]?.story ?? 0);
            }
        });
    });

    it('FF7-06: calls every item, materia and key item what the disc does', () => {
        withDisc(disc => {
            const lists = ff7NameLists(readFf7Kernel(new Ff7Discs([disc]).file(FF7_KERNEL_FILE)));
            const ours = FF7_ITEMS.filter(i => !i.id.startsWith('char_')).map(({ id, label }) => ({ id, name: label }));
            expect(lists.items.length).toBeGreaterThan(200);
            expect(ours).toEqual([...lists.items, ...lists.materia, ...lists.key_items]);
        });
    });

    it('FF7-20: calls every enemy of the disc’s fights what the disc does, and has words for all their weaknesses', () => {
        withDisc(disc => {
            const kinds = readFf7Enemies(new Ff7Discs([disc]).file(FF7_FIGHTS_FILE));
            const names = new Set(kinds.map(k => k.name).filter(name => name !== '' && !LEFT_OVER.test(name)));
            expect([...names].sort()).toEqual([...FF7_ENEMY_NAMES]);
            expect([...FF7_BOSSES].filter(name => !names.has(name))).toEqual([]);
            /* the card a live enemy asks for is one the disc gives */
            const { actors } = ff7EnemyNotes(kinds);
            expect(kinds.filter(k => !LEFT_OVER.test(k.name) && !(ff7EnemyKey(k.name, k.level) in actors))).toEqual([]);
            expect(Object.values(actors).filter(facts => facts.weakTo).length).toBeGreaterThan(50);
            const shown = ff7Pack.catalogue.counters.find(c => c.id === 'enemy1Weak')?.display ?? {};
            const masks = kinds.map(k => FF7_ELEMENTS.reduce((mask, _, i) => (k.affinities.some(a => a.what === i && a.how === FF7_ENEMY.weak) ? mask | (1 << i) : mask), 0)).filter(mask => mask !== 0);
            expect(masks.length).toBeGreaterThan(100);
            expect(Object.keys(shown).map(Number)).toEqual([...new Set(masks)].sort((a, b) => a - b));
        });
    });

    it('FF7-10: draws the World Map with no hole in it', { timeout: SWEEP_MS }, () => {
        withDisc(disc => {
            const discs = new Ff7Discs([disc]);
            const [picture] = buildFf7Part('picture-world-map', discs);
            if (picture?.kind !== 'image') throw new Error('no picture');
            const clear = picture.pixels.filter((n, i) => i % 4 === 3 && n === 0).length;
            expect(clear / (picture.width * picture.height)).toBeLessThan(0.01);
        });
    });

    it('FF7-31: each of the World Map’s mesh scripts has its ground, and each place it names is a place here', { timeout: SWEEP_MS }, () => {
        withDisc(disc => {
            const discs = new Ff7Discs([disc]);
            const scripts = readFf7MeshScripts(discs.file('WM0.EV'));
            const ground = ff7ScriptedGround(discs.file('WM0.MAP'));
            expect(scripts.length).toBeGreaterThan(0);
            expect(scripts.filter(({ mesh, script }) => !ground.has(`${mesh}.${script}`))).toEqual([]);
            /* and next to no ground with a script's number is without one, which a wrong reading of either would give */
            const known = new Set(scripts.map(({ mesh, script }) => `${mesh}.${script}`));
            expect([...ground.keys()].filter(key => !known.has(key)).length).toBeLessThan(known.size / 10);

            const [, place] = buildFf7Part('world-map', discs);
            const names = place?.kind === 'location' ? (place.location.map?.layers[0]?.placeNames ?? []) : [];
            expect(names.length).toBeGreaterThan(0);
            const places = new Set([...Object.keys(FF7_REGISTRY_LOCATIONS), ...[...discs.fields.keys()].map(ff7FieldLocation)]);
            expect(names.filter(({ area }) => area === undefined || !places.has(area))).toEqual([]);
            /* FF7-32: the list that says which step sends the player to each has them all */
            const named = ff7Entrances(discs.file('WM0.MAP'), discs.file('WM0.EV'), discs.file('FIELD.TBL')).filter(e => ff7WorldNames([e], discs.nameOf).length > 0);
            expect([...new Set(named.map(e => e.field))].sort((a, b) => a - b)).toEqual(Object.keys(FF7_WORLD_NAME_STEPS).map(Number));
        });
    });

    it('FF7-31: the game keeps no mark for a town seen: one can walk into Kalm and nothing is set', { timeout: SWEEP_MS }, () => {
        withDisc(disc => {
            const kalm = listFf7Fields(disc).find(f => f.field === 335);
            if (!kalm) throw new Error('no Kalm');
            const orders = ff7MarkOrders(335, readFf7Field(readFf7File(disc, kalm.floor)).script);
            /* script 0 of each person runs by itself; the others wait to be spoken to or called */
            expect(orders.length).toBeGreaterThan(0);
            expect(orders.filter(o => o.script.endsWith('/0') && o.change === 'set')).toEqual([]);
        });
    });
});

/** Orders that look wrong and tell the truth, each by its mark, field and script, with why. */
const RIGHT_ALL_THE_SAME: Readonly<Record<string, string>> = {
    '168.5 in 195 0/0': 'clears a new game’s marks before the story has come to anything they mark',
    '424.1 in 238 9/11': 'called by the two scripts that give the key card, and by no other',
    '447.7 in 544 22/4': 'calls the script that gives the weapon just before',
    '1171.6 in 763 7/1': 'gives it by the same choice that picks the mark, further from it than the other one',
    '1171.7 in 763 7/1': 'gives it by the same choice that picks the mark, further from it than the other one',
};
const SEVERAL = 'several';
const isOneBit = (mask: number): boolean => (mask & (mask - 1)) === 0;

/** The marks that tick a side quest, each with the thing it stands for; the stables are counts and records, not marks. */
const SIDE_MARKS = ff7Pack.catalogue.missions.filter(m => !m.id.startsWith('breed_')).flatMap(({ id, done }) => {
    const either = 'any' in done ? done.any : 'all' in done ? done.all : [done];
    const held = either.flatMap(c => ('has' in c ? [c.has] : [])).find(thing => thing.startsWith('item_'));
    return either.flatMap(c => ('bit' in c && isOneBit(c.bit.mask) ? [{ id, mark: ff7MarkKey({ index: c.bit.index, bit: Math.log2(c.bit.mask) }), thing: held?.replace('_', 's ') }] : []));
});

describe.each(DISCS)('Final Fantasy VII: the marks against every order of disc $number', ({ path }) => {
    const readDisc = () => {
        const things = new Map<string, string>();
        const orders: Ff7MarkOrder[] = [];
        withDisc(disc => {
            /* the makers' own test rooms set and clear everything, and nobody plays them */
            for (const { field, floor } of listFf7Fields(disc).filter(f => !f.floor.name.startsWith('BLACKBG'))) {
                const { script } = readFf7Field(readFf7File(disc, floor));
                for (const { mark, kind, thing } of readFf7FieldFinds(script).finds) if (mark) things.set(ff7MarkKey(mark), thing ? `${kind} ${thing.id}` : SEVERAL);
                orders.push(...ff7MarkOrders(field, script));
            }
        }, path);
        return { things, orders };
    };
    const nameOf = (o: Ff7MarkOrder): string => `${o.mark} in ${o.field} ${o.script}`;
    /** Each order that takes the mark of one of `things` back, or sets it without giving that thing. */
    const liesAbout = (things: ReadonlyMap<string, string | undefined>, orders: readonly Ff7MarkOrder[]): string[] => {
        const lies = orders.filter(o => {
            if (!things.has(o.mark) || nameOf(o) in RIGHT_ALL_THE_SAME) return false;
            const thing = things.get(o.mark);
            return o.change !== 'set' || (thing === SEVERAL ? o.gives === null : thing !== undefined && o.gives !== thing);
        });
        return [...new Set(lies.map(o => `${nameOf(o)}: ${o.change}, giving ${o.gives}, for ${things.get(o.mark)}`))];
    };

    it('FF7-17: no order takes a thing’s mark back, and each that sets it gives that thing', { timeout: SWEEP_MS }, () => {
        const { things, orders } = readDisc();
        expect(things.size).toBeGreaterThan(250);
        expect(liesAbout(things, orders)).toEqual([]);
        /* no exception outlives what it is for */
        const there = new Set(orders.map(nameOf));
        expect(Object.keys(RIGHT_ALL_THE_SAME).filter(name => !there.has(name))).toEqual([]);
    });

    it('FF7-27: no order takes a side quest’s mark back, and each that sets a weapon’s gives that weapon', { timeout: SWEEP_MS }, () => {
        const { orders } = readDisc();
        expect(SIDE_MARKS.length).toBeGreaterThan(12);
        expect(liesAbout(new Map(SIDE_MARKS.map(m => [m.mark, m.thing])), orders)).toEqual([]);
        /* the great enemies' fights are met on the World Map: no field sets their bits (README) */
        const set = new Set(orders.map(o => o.mark));
        expect(SIDE_MARKS.filter(m => !set.has(m.mark)).map(m => m.id)).toEqual(['boss_ultimate_weapon', 'boss_ruby', 'boss_emerald', 'weapon_cloud']);
    });
});
