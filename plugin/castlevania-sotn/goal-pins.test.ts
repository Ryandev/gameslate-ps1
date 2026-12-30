import fs from 'node:fs';
import path from 'node:path';
import {
    catalogueRowPins,
    CollectibleEntrySchema,
    createEvaluationContext,
    evaluate,
    findNextStep,
    goalPinProblems,
    goalPinVisible,
    guardNotNull,
    rowPinProblems,
    type GameState,
    type MapLandmark,
} from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { consolePsx } from '../fake-psx.js';
import { SOTN_US_BUILD } from './addresses.js';
import { sotnExtractor } from './assets.js';
import { SOTN_BOSSES } from './bosses.js';
import { SOTN_ROM_PATH } from './disc.fixtures.js';
import { sotnGoals, withSotnGoalPins } from './goal-pins.js';
import { walkthrough } from './guide/walkthrough.js';
import { SOTN_RELICS } from './items.js';
import { buildSotnCastleOverview, buildSotnZoneMap, onCastleMap, type SotnPlacedThings } from './map.js';
import { SOTN_NPCS } from './npcs.js';
import { sotnPack } from './pack.js';
import { getPickupZone, pickupId, SOTN_PICKUP_STAGES } from './pickups.js';
import { isZoneOnCastleMap, SOTN_ZONES } from './places.js';
import { room } from './render.fixtures.js';
import { ROOMS_ASSET_ID, SOTN_ROOMS_KEY } from './rooms.js';
import { sotnSource } from './source.js';
import { SOTN_CELL_PX, type SotnParsedZone } from './stage.js';
import { SOTN_SWITCHES } from './switches.js';

/* SOTN-123: every step that names a pin has its one place on the whole map of its castle. */

type Goal = NonNullable<MapLandmark['goal']>;
interface Maps {
    /** each zone's own pins, and its castle's whole map's */
    readonly zones: ReadonlyMap<string, { readonly local: readonly MapLandmark[]; readonly whole: readonly MapLandmark[] }>;
}

const goals = sotnGoals(walkthrough);
/* a save room to look at, that the game's own castle map doesn't mark as one */
const COFFIN_ROOM = 'save_underground-caverns_r37';
const secondCastle = new Map(SOTN_ZONES.map(s => [s.id, s.inverted]));
const pinsFor = (pins: readonly MapLandmark[], goal: Goal) =>
    pins.filter(p => p.goal?.locationId === goal.locationId && p.goal.pinId === goal.pinId);
const squareAcross = (p: MapLandmark): number => Math.floor(p.world[0] / SOTN_CELL_PX);
/** What a player is told by a pin, but for its id, its goal and the square it's held back with. */
const toldBy = ({ id: _id, goal: _goal, cell: _cell, ...told }: MapLandmark) => told;
const squareOf = ({ world: [x, , minusY] }: MapLandmark, inverted: boolean): string =>
    `${inverted ? 'i' : 'n'}${Math.floor(x / 256)}_${Math.floor(-minusY / 256)}`;

/** Each step's pin against its own area's, on both castles' whole maps. */
function expectEveryGoalOnce({ zones }: Maps, areaOf: (square: string) => string | undefined): void {
    const known = [...zones].map(([locationId, { local }]) => ({ locationId, pinIds: local.map(p => p.id) }));
    for (const [zoneId, { whole }] of zones) expect(goalPinProblems(whole, known), zoneId).toEqual([]);
    /* SOTN-149: a Side Quests row's button opens a pin its area's map has */
    expect(rowPinProblems(catalogueRowPins(sotnPack.catalogue), known)).toEqual([]);
    const wholeOf = (inverted: boolean) => {
        const zone = zones.get(inverted ? 'reverse-entrance' : 'castle-entrance');
        guardNotNull(zone, 'no entrance');
        return zone.whole;
    };
    for (const goal of goals) {
        const at = `${goal.locationId}/${goal.pinId}`;
        const inverted = secondCastle.get(goal.locationId) ?? false;
        const [pin, ...more] = pinsFor(wholeOf(inverted), goal);
        expect(more, at).toEqual([]);
        expect(pinsFor(wholeOf(!inverted), goal), `${at} in the other castle`).toEqual([]);
        if (goal.locationId === 'prologue-bloodlines') {
            expect(pin, at).toBeUndefined();
            continue;
        }
        guardNotNull(pin, `${at} is nowhere on the whole map`);
        const own = zones.get(goal.locationId)?.local.find(p => p.id === goal.pinId);
        guardNotNull(own, `${at} is not on its own area's map`);
        expect(areaOf(squareOf(pin, inverted)), at).toBe(goal.locationId);
        expect(toldBy(pin), at).toEqual(toldBy(own));
        /* what the whole map pinned already keeps its one pin, there whatever Next is */
        expect(pin.goal?.always, at).toBe(/^(pin_boss|switch|npc|pickup)_/.test(goal.pinId) || goal.pinId === COFFIN_ROOM ? undefined : true);
    }
}

/** The things the whole map draws twice on one spot while Next is `next`. */
const drawnTwice = (whole: readonly MapLandmark[], next: Goal | null): string[] => {
    const drawn = whole.filter(p => goalPinVisible(p, next));
    const spots = drawn.map(p => `${p.category} ${p.world.join()}`);
    return spots.filter((s, i) => spots.indexOf(s) !== i);
};

/* A made-up castle: each zone one long room on a row of its own, its things in squares along it. */
function madeUpMaps(): Maps {
    const row = (i: number) => 1 + 2 * i;
    const px = (square: number) => square * 256 + 128;
    const placed = { npcs: [], pickups: [], bosses: [], switches: [] } satisfies SotnPlacedThings;
    const bosses = [...placed.bosses] as SotnPlacedThings['bosses'][number][];
    const switches = [...placed.switches] as SotnPlacedThings['switches'][number][];
    const npcs = [...placed.npcs] as SotnPlacedThings['npcs'][number][];
    const pickups = [...placed.pickups] as SotnPlacedThings['pickups'][number][];
    const aimedAt = new Set(goals.map(g => g.pinId));
    const zones = new Map<string, SotnParsedZone>();
    SOTN_ZONES.forEach((spec, i) => {
        const at = (k: number) => ({ castleX: px(1 + k), castleY: px(row(i)) });
        let k = 0;
        for (const b of SOTN_BOSSES) if (b.zoneId === spec.id) bosses.push({ eventIndex: b.eventIndex, ...at(k++) });
        for (const s of SOTN_SWITCHES) if (s.zoneId === spec.id) switches.push({ switchId: s.id, ...at(k++) });
        for (const n of SOTN_NPCS) if (n.zoneId === spec.id) npcs.push({ npcId: n.id, ...at(k++) });
        for (const s of SOTN_PICKUP_STAGES)
            for (const index of s.items)
                if (aimedAt.has(pickupId(s, index)) && getPickupZone(s.stageDir).id === spec.id)
                    pickups.push({ stageDir: s.stageDir, index, kind: 'item', name: `Made-up ${index}`, zoneId: spec.id, inverted: spec.inverted, places: [at(k++)] });
        const relics = SOTN_RELICS.filter(r => r.group !== 'extra' && r.locationId === spec.id).map(r => ({ relicIndex: r.relicIndex, ...at(k++) }));
        const long = room({ left: 1, right: 30, top: row(i), bottom: row(i), stageDir: spec.stageDir });
        const saves = goals.flatMap(g => (g.locationId === spec.id && g.pinId.startsWith('save_') ? [Number(g.pinId.split('_r')[1])] : []));
        const saveRooms = saves.map((roomIndex, n) =>
            room({ left: 32 - n, right: 32 - n, top: row(i), bottom: row(i), stageDir: spec.stageDir, roomIndex, isSaveRoom: true }));
        zones.set(spec.id, { spec, stageBins: new Map(), rooms: [long, ...saveRooms], exits: [], relics });
    });
    const things: SotnPlacedThings = { npcs, pickups, bosses, switches };
    const overviewOf = (inverted: boolean) => {
        const cells = SOTN_ZONES.flatMap((spec, i) =>
            spec.inverted !== inverted ? [] : Array.from({ length: 32 }, (_, x) => ({
                tileX: x + 1, tileY: row(i), kind: x === 31 && spec.id !== 'underground-caverns' ? (4 as const) : (1 as const),
                openTop: true, openBottom: true, openLeft: true, openRight: true,
            })));
        const relics = [...zones.values()].filter(v => v.spec.inverted === inverted).flatMap(v => v.relics);
        return withSotnGoalPins(buildSotnCastleOverview(cells, inverted, relics, [...zones.values()]), zones, things);
    };
    const [first, second] = [overviewOf(false), overviewOf(true)];
    return {
        zones: new Map([...zones].map(([id, zone]) => {
            const [local, whole] = buildSotnZoneMap(zone, zone.spec.inverted ? second : first, things).location.map?.layers ?? [];
            return [id, { local: local?.landmarks ?? [], whole: onCastleMap(zone) ? (whole?.landmarks ?? []) : [] }];
        })),
    };
}

/* the steps with nothing to point at, and why */
const NO_PIN: Record<string, string> = {
    all_five_relics: 'a tally',
    every_first_castle_find: 'a tally',
    every_second_castle_find: 'a tally',
};

describe('SOTN-123: where Next is, on the whole map', () => {
    it('every step names a pin, but for those that are not one place', () => {
        const steps = walkthrough.chapters.flatMap(c => c.steps);
        expect(steps.filter(s => !s.pinId).map(s => s.id)).toEqual(Object.keys(NO_PIN));
        /* the support record says every place Next names is marked: a step that loses its pin takes that back */
        const { features } = z.object({ features: z.record(z.object({ state: z.string() })) })
            .parse(JSON.parse(fs.readFileSync(new URL('./support.json', import.meta.url), 'utf8')));
        expect(features['map.nextMarked']?.state).toBe('yes');
    });

    /* SOTN-64: "Show on map" opens the place a step names, so the dream would show itself before its scene does */
    it('sends the player to no place the castle’s map hasn’t, but the prologue he starts in', () => {
        expect(goals.filter(g => !isZoneOnCastleMap(g.locationId)).map(g => g.locationId)).toEqual(['prologue-bloodlines']);
    });

    it.each([
        ['meet_death', 'castle-entrance', 'npc_death-entrance'],
        ['first_maria', 'marble-gallery', 'npc_maria-clock-room'],
        ['meet_librarian', 'long-library', 'npc_librarian'],
        ['maria_in_laboratory', 'alchemy-laboratory', 'npc_maria-laboratory'],
        ['break_the_bridge', 'underground-caverns', 'switch_caverns-wall-switch'],
        ['clock_room_floor', 'marble-gallery', 'switch_marble-clock-lift'],
        ['second_clock_room', 'black-marble-gallery', 'switch_black-marble-clock-statues'],
        ['holy_glasses', 'center-cube', 'npc_maria-center'],
    ])('%s is at the pin of whom or what it goes to', (id, locationId, pinId) => {
        const hit = walkthrough.chapters.flatMap(c => c.steps).find(s => s.id === id);
        expect([hit?.locationId, hit?.pinId]).toEqual([locationId, pinId]);
        /* the pack's own place for it, not only the step's */
        const things = [...SOTN_NPCS.map(n => [n.zoneId, `npc_${n.id}`]), ...SOTN_SWITCHES.map(s => [s.zoneId, `switch_${s.id}`])];
        expect(things).toContainEqual([locationId, pinId]);
    });

    it('gives each step that names a pin one pin, told as its own area tells it', () => {
        const maps = madeUpMaps();
        const areaOf = (square: string) => SOTN_ZONES[(Number(square.split('_')[1]) - 1) / 2]?.id;
        expect(goals.length).toBeGreaterThan(40);
        expectEveryGoalOnce(maps, areaOf);
        for (const { whole } of maps.zones.values())
            for (const next of [null, ...goals]) expect(drawnTwice(whole, next)).toEqual([]);
    });

    it('draws one mark more while Next is a fight, and none for no step', () => {
        const whole = madeUpMaps().zones.get('castle-entrance')?.whole ?? [];
        const drawn = (next: Goal | null) => whole.filter(p => goalPinVisible(p, next)).length;
        const fight = { locationId: 'outer-wall', pinId: 'pin_boss_doppleganger10' };
        expect(whole.some(p => p.id.startsWith('goal_') && goalPinVisible(p, null))).toBe(false);
        expect(drawn(fight)).toBe(drawn(null) + 1);
    });
});

describe.runIf(SOTN_ROM_PATH)('SOTN-123, on the player’s disc', () => {
    const discMaps = (): { maps: Maps; areaOf: (square: string) => string | undefined } => {
        const fd = fs.openSync(SOTN_ROM_PATH ?? '', 'r');
        try {
            const input = {
                name: path.basename(SOTN_ROM_PATH ?? ''),
                size: fs.fstatSync(fd).size,
                read(offset: number, length: number): Uint8Array {
                    const buf = Buffer.alloc(length);
                    return new Uint8Array(buf.buffer, buf.byteOffset, fs.readSync(fd, buf, 0, length, offset));
                },
            };
            const extractor = sotnExtractor();
            const outputs = (id: string) => extractor.buildAsset(id, [input]);
            const zones = new Map<string, { local: readonly MapLandmark[]; whole: readonly MapLandmark[] }>();
            for (const { id } of SOTN_ZONES)
                for (const out of outputs(`plan-${id}`)) {
                    if (out.kind !== 'location') continue;
                    const layers = out.location.map?.layers ?? [];
                    const whole = layers.find(l => l.id.startsWith('sotn-'))?.landmarks ?? [];
                    zones.set(id, { local: layers.find(l => !l.id.startsWith('sotn-'))?.landmarks ?? [], whole });
                }
            /* the rooms list, made apart from the pins: which area each square of the castles is in */
            const { assets } = extractor.listAssets([input], 'folder');
            const listId = assets.map(a => a.id).find(id => id.includes('rooms')) ?? ROOMS_ASSET_ID;
            const rooms = outputs(listId).flatMap(o => o.kind === 'notes' && o.id === ROOMS_ASSET_ID
                ? (z.record(z.string(), z.array(CollectibleEntrySchema)).parse(JSON.parse(o.json))[SOTN_ROOMS_KEY] ?? [])
                : []);
            const areas = new Map(rooms.map(r => [r.id, r.locationId]));
            return { maps: { zones }, areaOf: square => areas.get(square) };
        } finally {
            fs.closeSync(fd);
        }
    };

    it('puts every step in its own area’s square of its own castle', () => {
        const { maps, areaOf } = discMaps();
        expectEveryGoalOnce(maps, areaOf);
        /* the two steps for an item that lies in a room are at the item the disc puts there */
        for (const [id, label] of [['spike_breaker', 'Spike Breaker'], ['claim_silver_ring', 'Silver Ring']]) {
            const s = walkthrough.chapters.flatMap(c => c.steps).find(st => st.id === id);
            expect(maps.zones.get(s?.locationId ?? '')?.local.find(p => p.id === s?.pinId)?.label, id).toBe(label);
        }
        /* the second Clock Room's is where its text says to stand: the clock room, not the save room above it */
        const black = maps.zones.get('black-marble-gallery')?.local ?? [];
        const [statues, lift, saveAbove] = ['switch_black-marble-clock-statues', 'switch_black-marble-clock-lift', 'save_black-marble-gallery_r31'].map(id => black.find(p => p.id === id));
        guardNotNull(statues, 'no clock statues');
        guardNotNull(lift, 'no lift');
        guardNotNull(saveAbove, 'no save room by the lift');
        /* under the lift its ceiling opens on, within the same square across, and a floor below the save room */
        expect(squareAcross(statues)).toBe(squareAcross(lift));
        expect(squareAcross(saveAbove)).not.toBe(squareAcross(statues));
        expect(statues.world[2]).toBeLessThan(saveAbove.world[2] - SOTN_CELL_PX / 2);
        /* the Gold Ring's is the save room its coffin seems to be: the one beside the way into the dream */
        const caverns = maps.zones.get('underground-caverns');
        const coffinRoom = caverns?.whole.find(p => p.goal?.pinId === COFFIN_ROOM);
        guardNotNull(coffinRoom, 'no coffin room');
        expect(coffinRoom.label).toBe('Save Room');
        const waysToDream = (caverns?.local ?? []).filter(p => p.area === 'nightmare');
        expect(waysToDream).toHaveLength(1);
        for (const { world: [x, , minusY] } of waysToDream) {
            expect(Math.floor(minusY / 256)).toBe(Math.floor(coffinRoom.world[2] / 256));
            expect(Math.abs(Math.floor(x / 256) - Math.floor(coffinRoom.world[0] / 256))).toBe(1);
        }
        /* any step may be Next in a save that skipped about, not only those a recorded run has */
        for (const { whole } of maps.zones.values())
            for (const next of [null, ...goals]) expect(drawnTwice(whole, next)).toEqual([]);
    }, 120_000);

    const runsRoot = process.env.SOTN_SNAPSHOTS ? path.dirname(path.resolve(process.env.SOTN_SNAPSHOTS)) : undefined;
    it.runIf(runsRoot)('marks one pin at most in every snapshot of every recorded run', () => {
        const { maps } = discMaps();
        const { catalogue } = sotnPack;
        const marked = new Set<string>();
        for (const run of fs.readdirSync(runsRoot ?? ''))
            for (const frame of fs.readdirSync(path.join(runsRoot ?? '', run)).filter(f => /^\d+$/.test(f))) {
                const psx = consolePsx(SOTN_US_BUILD);
                psx.ram.set(fs.readFileSync(path.join(runsRoot ?? '', run, frame, 'ram.bin')));
                const state: GameState | null | undefined = sotnSource.createSession(psx.memory)?.poll();
                const zone = maps.zones.get(state?.locationId ?? '');
                if (!state || !zone) continue;
                const found = findNextStep(walkthrough, state, createEvaluationContext(catalogue, state));
                const [locationId, pinId] = [found?.step.locationId ?? found?.chapter.locationId, found?.step.pinId];
                const next = locationId !== undefined && pinId !== undefined && state.flags?.richterGame !== true ? { locationId, pinId } : null;
                expect(drawnTwice(zone.whole, next), `${run} ${frame}`).toEqual([]);
                const marks = next ? pinsFor(zone.whole, next) : [];
                expect(zone.whole.filter(p => p.goal && !p.goal.always && goalPinVisible(p, next)), `${run} ${frame}`)
                    .toEqual(marks.filter(p => !p.goal?.always));
                for (const pin of marks) {
                    marked.add(pin.id);
                    /* a mark no player could see is none: its own rule never hides it while it's Next */
                    expect(pin.hiddenWhen && evaluate(pin.hiddenWhen, state), `${run} ${frame}`).not.toBe('met');
                }
            }
        expect(marked.size).toBeGreaterThan(5);
    }, 600_000);
});
