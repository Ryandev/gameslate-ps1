import { cellViewFor, createEvaluationContext, evaluate, type GameState } from '@mabelguide/sdk';
import { beforeAll, describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { fileAt } from '../resident-evil-2/discs.fixtures.js';
import { RE3_BANK } from './addresses.js';
import { buildRe3Part } from './assets.js';
import { RE3_ITEMS } from './items.js';
import { RE3_CHAPTERS } from './notes/walkthrough.js';
import type { Re3Sign, Re3Step } from './notes/shape.js';
import { re3Pack } from './pack.js';
import { RE3_AREAS, re3BeenFlag, re3HereFlag, re3ShownFlag, type Re3Area } from './places.js';
import { re3PlaceOf } from './program.js';
import { readRe3Disc, type Re3Disc } from './rooms-disc.js';
import { re3NameOf } from './rooms-on-map.js';
import { re3AreaOfRoom, re3RoomNamed } from './rooms-named.js';
import { isFirstsWeapon, isSecondsWeapon, MAIN, STEPS } from './steps.fixtures.js';
import { re3StepPin } from './steps.js';

/* The steps against what the disc's own scripts do with the marks they end on: the script is the authority, never the pack. */
const DISC = process.env.RE3_DISC;
const LATE_STAGE = 2;

/** Steps that end on a lock of another room, which takes what the step has the player find: the lock says they had it. */
const HAD_BY_THE_LOCK: Readonly<Record<string, readonly string[]>> = {
    step_stars_card: ['113'], step_tower_keys: ['307', '30B'], step_music_box: ['307'], step_sickroom_key: ['405'], step_park_office: ['400', '417'], step_graveyard_key: ['411', '415'], step_rear_key: ['40F'], step_code_card: ['502'],
};

/** With a spot in no room: the player joins it from the two halves the step names. */
const NOT_LYING_THERE: Readonly<Record<string, readonly string[]>> = { 'step_vaccine: vaccine': [] };

type Pickup = Extract<Re3Sign, { kind: 'pickups' | 'latePickups' }>;
const isPickup = (sign: Re3Sign): sign is Pickup => sign.kind === 'pickups' || sign.kind === 'latePickups';
/** Each row of marks counts from the start again. */
const isOf = (sign: Pickup, thing: { readonly mark: number; readonly isLate: boolean }): boolean => sign.mark === thing.mark && (sign.kind === 'latePickups') === thing.isLate;
/** Used up as a scene begins, after which somebody else is played: that says it (`isBack`). */
const USED_INTO_A_SCENE: readonly string[] = ['step_vaccine_base: 310', 'step_vaccine: 310'];

const signsOf = ({ done }: Re3Step): Re3Sign[] => done.flat();
/** A thing's own names: it has another once it has been looked at. */
const numbersOf = (items: readonly string[]): number[] => [...RE3_ITEMS].filter(([, id]) => items.includes(id)).map(([n]) => n);

describe.runIf(DISC)("Resident Evil 3: the walkthrough, against the disc's own scripts", { timeout: 120_000 }, () => {
    let disc: Re3Disc;
    beforeAll(() => {
        const opened = openPsxDisc(fileAt(DISC ?? ''));
        if (!opened) throw new Error('no disc');
        disc = readRe3Disc(opened);
    });
    /** A room has another file for later in the story. */
    const isOnePlace = (...names: readonly string[]): boolean => new Set(names.map(name => JSON.stringify(re3PlaceOf(disc.places, disc.rooms.find(r => re3NameOf(r) === name) ?? { stage: 9, room: 0 }, -Infinity)))).size === 1;
    const things = () => disc.rooms.flatMap(r => r.things.map(t => ({ ...t, room: re3NameOf(r), isLate: r.stage >= LATE_STAGE })));
    const locks = () => disc.rooms.flatMap(r => r.doors.flatMap(d => (d.lock ? [{ ...d.lock, room: re3NameOf(r), to: re3NameOf(d.to) }] : [])));
    const sets = () => disc.rooms.flatMap(r => r.sets.map(s => ({ ...s, room: re3NameOf(r) })));

    it('RE3-28: every room our words name is where the program’s own table has it', () => {
        const named = new Set([...STEPS.flatMap(s => [s.room, ...signsOf(s).flatMap(sign => (sign.kind === 'been' ? [sign.room] : []))]), ...RE3_CHAPTERS.flatMap(c => c.past ?? [])]);
        const wrong = [...named].filter(name => {
            const room = disc.rooms.find(r => re3NameOf(r) === name);
            if (!room) return true;
            const { sheet, place } = re3PlaceOf(disc.places, room, -Infinity);
            return JSON.stringify(re3RoomNamed(name)) !== JSON.stringify({ sheet, place });
        });
        expect(wrong).toEqual([]);
        expect(named.size).toBeGreaterThan(50);
    });

    it('RE3-28: what a step has the player take is in its room, or is made or handed over there', () => {
        const wrong = STEPS.flatMap(step => {
            const taken = signsOf(step).filter(isPickup);
            const [first] = taken;
            if (first === undefined) return [];
            const rooms = things().filter(t => taken.some(sign => isOf(sign, t))).map(t => t.room);
            return rooms.some(r => isOnePlace(r, step.room)) ? [] : [`${step.id} ${rooms.join()}`];
        });
        expect(wrong).toEqual([]);
    });

    it('RE3-28: a mark that is said to be of a thing is of that one on the disc', () => {
        const named = STEPS.flatMap(step => signsOf(step).flatMap(sign => (isPickup(sign) && sign.item !== undefined ? [[sign, sign.item] as const] : [])));
        expect(named.length).toBeGreaterThan(25);
        const wrong = named.filter(([sign, item]) => {
            const there = things().filter(t => isOf(sign, t)).map(t => t.item);
            return there.length === 0 || there.some(t => !numbersOf([item]).includes(t));
        });
        expect(wrong).toEqual([]);
    });

    it('RE3-28: what a step ends on by being had lies in its room, or is made or handed over as said here', () => {
        const wrong = STEPS.flatMap(step => signsOf(step).flatMap(sign => {
            if (sign.kind !== 'held' || isFirstsWeapon(sign) || isSecondsWeapon(sign)) return [];
            const rooms = things().filter(t => numbersOf(sign.items).includes(t.item)).map(t => t.room);
            return rooms.some(r => isOnePlace(r, step.room)) ? [] : [[`${step.id}: ${sign.items[0]}`, [...new Set(rooms)]] as const];
        }));
        expect(Object.fromEntries(wrong)).toEqual(NOT_LYING_THERE);
    });

    it('RE3-24: a step that ends by a thing had, which a room’s scripts take, has a sign that is there once it is gone', () => {
        const takenIn = (items: readonly string[]) => disc.rooms.filter(r => r.takesAway.some(item => numbersOf(items).includes(item)));
        let taken = 0;
        const open = STEPS.flatMap(step => step.done.flatMap(signs => signs.flatMap(held => (held.kind !== 'held' ? [] : takenIn(held.items).flatMap(room => {
            taken++;
            const isLeft = signs.some(sign => isPickup(sign) || (sign.kind === 'doors' && room.sets.some(s => s.bank === RE3_BANK.doors && s.mark === sign.mark && s.value === 1)));
            return isLeft ? [] : [`${step.id}: ${re3NameOf(room)}`];
        })))));
        expect(taken).toBeGreaterThan(8);
        expect([...new Set(open)]).toEqual(USED_INTO_A_SCENE);
    });

    it('RE3-28: a lock a step ends on is a door of its room, or is undone by its scripts, and nothing locks it again', () => {
        const wrong = STEPS.flatMap(step => {
            const marks = signsOf(step).flatMap(sign => (sign.kind === 'doors' ? [sign.mark] : []));
            if (marks.length === 0) return [];
            const rooms = [...locks().filter(l => marks.includes(l.mark)).map(l => l.room), ...sets().filter(s => s.bank === RE3_BANK.doors && marks.includes(s.mark) && s.value === 1).map(s => s.room)];
            return rooms.includes(step.room) ? [] : [[step.id, [...new Set(rooms)]] as const];
        });
        expect(Object.fromEntries(wrong)).toEqual(HAD_BY_THE_LOCK);
        const doors = STEPS.flatMap(s => signsOf(s).flatMap(sign => (sign.kind === 'doors' ? [sign.mark] : [])));
        expect(sets().filter(s => s.bank === RE3_BANK.doors && s.value === 0 && doors.includes(s.mark)).map(s => `${s.room} ${s.mark}`)).toEqual([]);
        expect(STEPS.filter(s => s.door !== undefined && !locks().some(l => l.room === s.room && l.mark === s.door)).map(s => s.id)).toEqual([]);
    });

    it('RE3-28: no step sends the player through a door before its key is had', () => {
        const gotAt = (key: number): number => MAIN.findIndex(step => signsOf(step).some(sign =>
            (sign.kind === 'held' && numbersOf(sign.items).includes(key)) || (sign.kind === 'pickups' && things().some(t => !t.isLate && t.room === step.room && t.mark === sign.mark && t.item === key))));
        const checked = new Set<number>();
        const early = locks().flatMap(({ key, to }) => {
            const got = gotAt(key);
            if (got < 0) return [];
            checked.add(key);
            return MAIN.filter((step, i) => step.room === to && i <= got).map(step => `${step.id} by ${key}`);
        });
        expect([...new Set(early)]).toEqual([]);
        expect(checked.size).toBeGreaterThan(6);
    });

    it('RE3-25: a chapter’s last step waits for just what a later chapter’s scripts take, and no lock or script asks for on the way there', () => {
        const main = RE3_CHAPTERS.filter(c => !c.optional);
        /* the last that goes there: the cable car is looked into in one and mended in the next */
        const chapterOf = (room: string): number => main.map(c => c.steps.some(s => s.room === room)).lastIndexOf(true);
        const waits = main.flatMap((chapter, c) => chapter.steps.slice(0, -1).filter(step => signsOf(step).some(sign => {
            if (sign.kind !== 'pickups' || sign.item === undefined) return false;
            const things = numbersOf([sign.item]);
            const takenIn = disc.rooms.filter(r => r.takesAway.some(item => things.includes(item))).map(re3NameOf);
            const isKey = locks().some(l => things.includes(l.key));
            const asksForMark = disc.rooms.filter(r => [...r.doors, ...r.things].some(x => x.when.some(w => w.tests.some(t => t?.bank === RE3_BANK.pickups && t.mark === sign.mark)))).map(re3NameOf);
            return takenIn.length > 0 && takenIn.every(room => chapterOf(room) > c) && !isKey && asksForMark.every(room => room === step.room);
        })).map(step => [chapter.steps.at(-1)?.id, step.id]));
        expect(waits.length).toBeGreaterThan(2);
        expect(main.flatMap(c => c.steps.flatMap(s => (s.waitsFor ?? []).map(w => [s.id, w])))).toEqual(waits);
    });

    it('RE3-28: every step has its mark on a page of its own area', () => {
        const strays = RE3_AREAS.flatMap(area => pinsIn(area).filter(p => p.goal && p.goal.locationId !== area).map(p => p.id));
        expect(strays).toEqual([]);
        expect(STEPS.filter(s => !pinsIn(re3AreaOfRoom(s.room)).some(p => p.id === re3StepPin(s))).map(s => s.id)).toEqual([]);
    });
    const places = new Map<Re3Area, ReturnType<typeof layersOf>>();
    const layersOf = (area: Re3Area) => buildRe3Part(area, disc).flatMap(o => (o.kind === 'location' ? (o.location.map?.layers ?? []) : []));
    const layersIn = (area: Re3Area) => {
        const known = places.get(area) ?? layersOf(area);
        places.set(area, known);
        return known;
    };
    const pinsIn = (area: Re3Area) => layersIn(area).flatMap(l => l.landmarks);

    it('RE3-27: from every room of its area, a step has one mark drawn', () => {
        const [lost, many]: [string[], string[]] = [[], []];
        let pairs = 0;
        for (const room of disc.rooms) {
            const { sheet, place } = re3PlaceOf(disc.places, room, -Infinity);
            const area = RE3_AREAS.find(a => layersIn(a).some(l => l.rooms?.includes(sheet * 0x100 + place)));
            if (!area) continue;
            const flags = Object.fromEntries(disc.rooms.flatMap(r => {
                const at = re3PlaceOf(disc.places, r, -Infinity);
                const isHere = at.sheet === sheet && at.place === place;
                return [re3ShownFlag, re3BeenFlag, re3HereFlag].map(flag => [flag(at.sheet, at.place), isHere] as const);
            }));
            const state: GameState = { phase: 'in_stage', provenance: { source: 'ram', asOf: 1 }, locationId: area, position: null, objectives: {}, flags, counters: {} };
            const context = createEvaluationContext(re3Pack.catalogue, state);
            const layers = layersIn(area).map(layer => ({ layer, view: cellViewFor(layer, state, 'found') }));
            for (const step of STEPS.filter(s => re3AreaOfRoom(s.room) === area)) {
                const up = layers.map(({ layer, view }) => layer.landmarks.filter(p => p.goal?.pinId === re3StepPin(step) && !(p.hiddenWhen && evaluate(p.hiddenWhen, state, context) === 'met')).filter(p => view(p.cell) === 'shown'));
                pairs++;
                if (up.flat().length === 0) lost.push(`${step.id} from ${re3NameOf(room)}`);
                if (up.some(marks => marks.length > 1)) many.push(`${step.id} from ${re3NameOf(room)}`);
            }
        }
        expect({ lost, many }).toEqual({ lost: [], many: [] });
        expect(pairs).toBeGreaterThan(500);
    });
});
