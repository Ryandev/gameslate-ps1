import { evaluate, type Condition, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { isTakenPin } from '../treasure-pins.js';
import { CT_SCRIPT } from './addresses.js';
import { buildCtFieldLocationMap } from './map.js';
import { ctPack } from './pack.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { CT_SCRIPT_FLAGS_SET, CT_SEALED_ALONE_RULE, CT_SEALED_PAIR_RULE, ctPickupPins } from './pickups.js';
import { does, flag, roomScript, type ScriptObject } from './script.fixture.js';
import { findCtPickups } from './scripts.js';
import type { CtFieldRoomGrid } from './terrain.js';

const OWN = flag(0x120, 5);
const PARTNERS = flag(0x120, 6);
const UPGRADED = flag(0x90, 1);
const AGE = flag(0x1f0, 4);
const ITEMS = ['', 'Old Coat', 'New Coat', 'Bead', 'Bell'];
const OLD = 1;
const NEW = 2;
const BEAD = 3;
const BELL = 4;

const standsUntil = (own: number, looks: readonly number[], at: readonly number[]): number[] => [
    ...looks,
    ...at,
    ...does.ifSet(own, does.hides),
    ...does.ends,
];

/* the 600 A.D. chest: asks first; "no" lets its partner grow, "yes" empties it too */
const earlier: ScriptObject = {
    setUp: standsUntil(OWN, does.loadsSealed, does.onTile(4, 5)),
    examine: [
        ...does.ifStory(0x42, [
            ...does.ifYes([...does.sets(PARTNERS), ...does.sets(OWN), ...does.gives(OLD), 0x00]),
            ...does.sets(UPGRADED),
        ]),
        0x00,
    ],
};
const later: ScriptObject = {
    setUp: standsUntil(PARTNERS, does.loadsSealed, does.onTile(4, 5)),
    examine: [
        ...does.ifSet(UPGRADED, [...does.sets(PARTNERS), ...does.gives(NEW), 0x00]),
        ...does.sets(PARTNERS),
        ...does.gives(OLD),
        0x00,
    ],
};
const sparkle = (own: number, item = BEAD): ScriptObject => ({
    setUp: standsUntil(own, does.loadsSparkle, does.onPixel(40, 120)),
    examine: [...does.gives(item), ...does.sets(own), ...does.hides, 0x00],
});

const pinsIn = (objects: readonly ScriptObject[]) => ctPickupPins(9, findCtPickups(roomScript(objects)), ITEMS);

function layerWith(objects: readonly ScriptObject[]) {
    const room: CtFieldRoomGrid = {
        mapId: 9,
        title: 'Room',
        fullWidth: 32,
        fullHeight: 32,
        minX: 0,
        minY: 0,
        maxX: 31,
        maxY: 31,
        tiles: new Array<'floor'>(32 * 32).fill('floor'),
        chests: [{ chestIndex: 3, mapId: 9, tileX: 4, tileY: 5, contents: 'Bead' }],
        pickups: pinsIn(objects),
        exits: [],
    };
    const landmarks = buildCtFieldLocationMap({ id: 'place', name: 'Place' }, [room]).location.map?.layers[0]?.landmarks;
    if (!landmarks) throw new Error('no map');
    const all = landmarks.filter(l => l.id.startsWith('m9_sealed') || l.id.startsWith('m9_ground'));
    const [mine, taken] = [all.filter(l => !isTakenPin(l)), all.filter(isTakenPin)];
    return {
        mine,
        taken,
        /** whether each thing is on the Map, still to take or taken, never both */
        shownAt: (...set: number[]) =>
            mine.map((l, i) => {
                const pins = [l, taken[i]].filter(p => p && holds(p.hiddenWhen, ...set) !== 'met');
                expect(pins.length).toBeLessThan(2);
                return pins.length === 1;
            }),
        chest: landmarks.find(l => l.id === 'chest_3'),
    };
}

function stateWith(...set: number[]): GameState {
    const bytes = new Array<number>(0x200).fill(0);
    for (const f of set) bytes[f >>> 3] = (bytes[f >>> 3] ?? 0) | (1 << (f & 7));
    return {
        phase: 'in_stage',
        provenance: { source: 'ram', asOf: 0 },
        locationId: 'place',
        position: null,
        objectives: {},
        flags: {},
        flagSets: { [CT_SCRIPT_FLAGS_SET]: bytes },
    };
}
const holds = (c: Condition | undefined, ...set: number[]) => c && evaluate(c, stateWith(...set));

describe("CT-18: sealed chests and things on the ground, from a room's script", () => {
    it('finds each by what its script does, and says what it holds and where', () => {
        expect(pinsIn([earlier, later, sparkle(flag(0x33, 2))])).toMatchObject([
            { object: 0, look: 'sealed', flag: OWN, pixelX: 72, pixelY: 88, label: 'Sealed chest (600 A.D.)', contents: 'Old Coat' },
            { object: 1, look: 'sealed', flag: PARTNERS, label: 'Sealed chest (1000 A.D.)', contents: 'New Coat or Old Coat' },
            { object: 2, look: 'ground', flag: flag(0x33, 2), pixelX: 40, pixelY: 112, label: 'On the ground', contents: 'Bead' },
        ]);
    });

    it('leaves alone what only looks the part, or only gives', () => {
        const own = flag(0x33, 2);
        const { setUp, examine = [] } = sparkle(own);
        expect(pinsIn([{ setUp, examine }])).toHaveLength(1);
        const others: Record<string, ScriptObject> = {
            'a sparkle that holds nothing': { setUp, examine: [...does.sets(own), 0x00] },
            'one that never remembers it was taken': { setUp, examine: [...does.gives(BEAD), 0x00] },
            'one that sets a flag its set-up never asks about': {
                setUp,
                examine: [...does.gives(BEAD), ...does.sets(own + 1), 0x00],
            },
            'one that can be taken without its flag': {
                setUp,
                examine: [...does.gives(BEAD), ...does.ifYes(does.sets(own)), 0x00],
            },
            'a person who hands it over': { setUp: standsUntil(own, does.loadsPerson, does.onTile(1, 1)), examine },
            'a guard who has it': { setUp: standsUntil(own, does.loadsGuard, does.onTile(1, 1)), examine },
        };
        for (const [what, object] of Object.entries(others)) expect(pinsIn([object]), what).toEqual([]);
    });

    it('takes one that lies there with nothing drawn, and one a scene shows later', () => {
        const own = flag(0x33, 2);
        const { examine = [] } = sparkle(own);
        expect(pinsIn([{ setUp: standsUntil(own, [], does.onTile(2, 3)), examine }])).toMatchObject([
            { look: 'ground', pixelX: 40, pixelY: 56 },
        ]);
        const setUp = [...does.loadsSparkle, ...does.onTile(2, 3), ...does.hides, ...does.ifSet(own, does.hides), ...does.ends];
        expect(pinsIn([{ setUp, examine }])).toMatchObject([{ pixelX: 40, pixelY: 56, thereWhen: [] }]);
        /* and waits for the flag the scene waits for, when that's all it waits for */
        const ready = flag(0x1f3, 1);
        const scene: ScriptObject = { setUp: [0x00, ...does.ifSet(ready, does.showsObject(1)), 0xb2] };
        const { shownAt } = layerWith([scene, { setUp, examine }]);
        expect([shownAt(), shownAt(ready), shownAt(own)]).toEqual([[false], [true], [true]]);
    });

    it('gives a chest of two ages a pin for each, and shows the one of the age the player is in', () => {
        const [early, late] = [flag(0x1f1, 1), flag(0x1f2, 2)];
        const at = [...does.loadsSealed, ...does.onTile(6, 7)];
        const { mine, shownAt } = layerWith([
            {
                setUp: [
                    ...does.ifSet(AGE, [...does.ifClear(early, at), ...does.ends]),
                    ...does.ifClear(late, at),
                    ...does.ends,
                ],
                examine: [
                    ...does.ifSet(AGE, [...does.sets(early), ...does.sets(late), ...does.gives(OLD), 0x00]),
                    ...does.sets(late),
                    ...does.ifSet(UPGRADED, [...does.gives(NEW), 0x00]),
                    ...does.gives(OLD),
                    0x00,
                ],
            },
        ]);
        expect(mine.map(l => l.label)).toEqual([
            'Sealed chest (600 A.D.)',
            'Sealed chest (1000 A.D.)',
        ]);
        expect(shownAt(AGE)).toEqual([true, false]);
        expect(shownAt()).toEqual([false, true]);
        /* taken, the other age's still stays out of the way */
        expect(shownAt(AGE, early, late)).toEqual([true, false]);
        const tickedAt = (...set: number[]) => mine.map(l => holds(l.collectedBy, ...set) === 'met');
        expect(tickedAt(AGE)).toEqual([false, false]);
        expect(tickedAt(late)).toEqual([false, true]);
        expect(tickedAt(AGE, early, late)).toEqual([true, true]);
    });

    it("ticks a 1000 A.D. chest its partner's opening took away", () => {
        const gone = flag(0x34, 6);
        const own = flag(0x35, 3);
        const setUp = [...does.loadsSealed, ...does.onTile(3, 9), ...does.ifSet(gone, does.hides), ...does.ifSet(own, does.hides), ...does.ends];
        const examine = [...does.sets(own), ...does.ifSet(UPGRADED, [...does.gives(NEW), 0x00]), ...does.gives(OLD), 0x00];
        const { mine: [pin], shownAt } = layerWith([{ setUp, examine }]);
        expect([shownAt(), shownAt(gone), shownAt(own)]).toEqual([[true], [true], [true]]);
        expect([holds(pin?.collectedBy), holds(pin?.collectedBy, gone), holds(pin?.collectedBy, own)]).toEqual(['unmet', 'met', 'met']);
    });

    it("keeps a pin off the Map until its script puts the thing there, and one taken on it", () => {
        const own = flag(0x1f4, 7);
        const ready = flag(0x1f3, 1);
        const setUp = [
            ...does.ifSet(ready, does.ifClear(own, [...does.loadsSparkle, ...does.onTile(2, 3)])),
            ...does.ends,
        ];
        const examine = [...does.gives(BEAD), ...does.sets(own), 0x00];
        const { shownAt } = layerWith([{ setUp, examine }]);
        expect([shownAt(), shownAt(ready), shownAt(own)]).toEqual([[false], [true], [true]]);
    });

    it('says how a pair works from the words Ref uses, and when there is no pair', () => {
        const alone: ScriptObject = {
            setUp: standsUntil(OWN, does.loadsSealed, does.onTile(1, 1)),
            examine: [...does.sets(OWN), ...does.gives(BEAD), ...does.gives(BELL), 0x00],
        };
        const said = (objects: ScriptObject[]) => layerWith(objects).mine.map(l => l.context);
        expect(said([earlier, later])).toEqual([CT_SEALED_PAIR_RULE, CT_SEALED_PAIR_RULE]);
        expect(said([alone])).toEqual([CT_SEALED_ALONE_RULE]);
        expect(pinsIn([alone])).toMatchObject([{ label: 'Sealed chest', contents: 'Bead and Bell' }]);
        expect(said([alone, alone])).toEqual(Array(2).fill('You can open only one of the two here.'));
        expect(said([sparkle(OWN)])).toEqual(['Holds Bead.']);
        const ref = ctPack.catalogue.reference?.find(s => s.id === 'mysterious_sealed_chests');
        const text = ref?.entries.map(e => e.summary).join('\n');
        expect(text).toContain(CT_SEALED_PAIR_RULE);
        expect(text).toContain(CT_SEALED_ALONE_RULE);
    });

    it('CT-27: what Ref says of sealed chests waits until the story reaches the place that opens them', () => {
        const ref = ctPack.catalogue.reference?.find(s => s.id === 'mysterious_sealed_chests');
        const state = { ...stateWith(), counters: { chapter: 16 } };
        const zeal = { ...stateWith(), counters: { chapter: 17 } };
        expect(ref?.entries).toHaveLength(2);
        for (const e of ref?.entries ?? []) {
            if (!e.revealWhen) throw new Error(`${e.id} shows from the start`);
            expect(evaluate(e.revealWhen, state), e.id).toBe('unmet');
            expect(evaluate(e.revealWhen, zeal), e.id).toBe('met');
        }
    });

    it('is no more open about itself than a treasure chest: its own category, and nothing revealed early', () => {
        const { mine, chest } = layerWith([earlier, sparkle(flag(0x33, 2))]);
        expect(mine.map(l => l.category)).toEqual([PIN_CATEGORIES.sealed_chests, PIN_CATEGORIES.pickups]);
        for (const pin of mine) {
            expect(pin.kind).toBe(chest?.kind);
            expect(pin.collectedBy).toBeDefined();
            for (const early of ['revealWhen', 'spoilerFree'] as const) expect(pin[early]).toBe(chest?.[early]);
        }
        const icons = ctPack.catalogue.pinCategories?.filter(c => mine.some(l => l.category === c.id));
        expect(icons?.map(c => c.icon)).toEqual(['key', 'powerup']);
    });

    it('CT-19: keeps what each holds back until it is taken, with how a pair works still on the card', () => {
        const own = flag(0x33, 2);
        const { mine, taken, chest } = layerWith([earlier, sparkle(own)]);
        const [sealed, ground] = mine;
        expect(chest).toMatchObject({ label: 'Treasure chest', context: 'Holds Bead.', contextRevealWhen: chest?.collectedBy });
        expect(ground).toMatchObject({ label: 'On the ground', context: 'Holds Bead.' });
        expect([holds(ground?.contextRevealWhen), holds(ground?.contextRevealWhen, own)]).toEqual(['unmet', 'met']);
        expect(sealed).toMatchObject({ context: CT_SEALED_PAIR_RULE, links: [{ label: 'What it holds', to: taken[0]?.id }] });
        expect(sealed?.contextRevealWhen).toBeUndefined();
        expect(taken.map(l => l.label)).toEqual(['Sealed chest (600 A.D.): Old Coat', 'On the ground: Bead']);
        expect(taken.map(l => holds(l.revealWhen))).toEqual(['unmet', 'unmet']);
        expect(taken.map(l => holds(l.hiddenWhen, OWN, own))).toEqual(['unmet', 'unmet']);
    });

    it("reads nothing from the disc's stand-ins, and gives up on code that never ends", () => {
        expect(findCtPickups(Uint8Array.from([3, 0, 0]))).toEqual([]);
        expect(findCtPickups(new Uint8Array(CT_SCRIPT.maxBytes + 1).fill(1))).toEqual([]);
        const { examine = [] } = sparkle(OWN);
        /* back to itself, for good */
        const round = [...does.loadsSparkle, ...does.onTile(1, 1), ...does.ifSet(OWN, does.hides), 0x11, 0x01];
        expect(findCtPickups(roomScript([{ setUp: round, examine }]))).toEqual([]);
        /* a scene's loop of questions, asked again for ever: given up on soon, as it's read while playing */
        const asks = Array.from({ length: 8 }, () => does.ifYes([0xba])).flat();
        const scene = roomScript([{ setUp: sparkle(OWN).setUp, examine: [...asks, 0x11, asks.length + 1, ...examine] }]);
        let reads = 0;
        const counted = new Proxy(scene, {
            get(target, key): unknown {
                reads++;
                return Reflect.get(target, key, target);
            },
        });
        expect(findCtPickups(counted)).toEqual([]);
        expect(reads).toBeGreaterThan(100);
        expect(reads).toBeLessThan(10_000);
        /* thirty questions in a row: more ways through than can be followed */
        const maze = Array.from({ length: 30 }, () => does.ifYes([0xba])).flat();
        expect(findCtPickups(roomScript([{ setUp: sparkle(OWN).setUp, examine: [...maze, ...examine] }]))).toEqual([]);
        /* an instruction the game doesn't have */
        expect(findCtPickups(roomScript([{ setUp: [0x01, 0x45, ...sparkle(OWN).setUp], examine }]))).toEqual([]);
    });
});
