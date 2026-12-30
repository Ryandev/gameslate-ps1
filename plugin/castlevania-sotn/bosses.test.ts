import { builtAssetProblems, evaluate, type Condition, type GameState, type MapLandmark } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { SOTN_RICHTER_ELIMINATED_EVENTS } from './addresses.js';
import { fightNamedWhen, findBossPinId, findSotnBosses, sotnBossPins, SOTN_BOSSES } from './bosses.js';
import { openSotnDisc, openSotnDiscFiles, SOTN_ROM_PATH } from './disc.fixtures.js';
import { SOTN_BOSS_OVERLAYS } from './enemy-areas.js';
import { SOTN_MILESTONES } from './items.js';
import { stageOverlay, type Entry } from './layout.fixtures.js';
import { sotnZoneOutputs } from './assets.js';
import { buildSotnZoneMap, sotnCastlePxToWorld } from './map.js';
import type { SotnDiscFile } from './npcs.js';
import { NOTHING_PLACED } from './npcs.fixtures.js';
import { sotnPack } from './pack.js';
import { SECOND_CASTLE_OPEN } from './story.js';
import { SOTN_ZONES } from './places.js';
import { room } from './render.fixtures.js';
import { markOffMapRooms, markSealedRooms } from './sealed-rooms.js';
import { parseAllSotnZones, parseSotnCastleBlueprint, type SotnParsedZone } from './stage.js';
import { SOTN_TACTICS, sotnTactic } from './tactics.js';

/*
 * A made-up disc: each stage's one room is at cells 10,20..12,21 and sets its boss up twice, 100 and
 * 500 px in; each boss overlay's room is 30,5..31,5.
 */
const ROOM: [number, number, number, number] = [10, 20, 12, 21];
const BOSS_ROOM: [number, number, number, number] = [30, 5, 31, 5];

function placedBy(kind: 'stageDir' | 'bossDir', dir: string): Entry[] {
    return SOTN_BOSSES.flatMap(({ source }) => {
        if (!('entityId' in source)) return [];
        const from = 'stageDir' in source ? (['stageDir', source.stageDir] as const) : (['bossDir', source.bossDir] as const);
        if (from[0] !== kind || from[1] !== dir) return [];
        const at = (px: number): Entry => ({ px, py: 100, entityId: source.entityId, params: 0 });
        return kind === 'stageDir' ? [at(100), at(500)] : [at(100)];
    });
}

const discOf = (overrides: Record<string, Uint8Array> = {}): SotnDiscFile => path => {
    const over = overrides[path];
    if (over) return over;
    const boss = /^BOSS\/(\w+)\//.exec(path)?.[1];
    if (boss) return stageOverlay({ room: BOSS_ROOM, emptyRoom: false, entries: placedBy('bossDir', boss) });
    const stage = /^ST\/(\w+)\//.exec(path)?.[1] ?? '';
    return stageOverlay({ room: ROOM, entries: [...placedBy('stageDir', stage), { px: 5, py: 5, entityId: 0x7f, params: 0 }] });
};

function zones(): Map<string, SotnParsedZone> {
    return new Map(
        SOTN_ZONES.map(spec => [
            spec.id,
            {
                spec,
                stageBins: new Map(),
                rooms: [
                    room({ roomIndex: 0, left: ROOM[0], top: ROOM[1], right: ROOM[2], bottom: ROOM[3] }),
                    room({ roomIndex: 1, left: BOSS_ROOM[0], top: BOSS_ROOM[1], right: BOSS_ROOM[2], bottom: BOSS_ROOM[3] }),
                ],
                exits: [],
                relics: [],
            },
        ]),
    );
}

const state = (flags: Record<string, boolean>): GameState => ({
    phase: 'in_stage',
    provenance: { source: 'ram', asOf: 0 },
    locationId: 'long-library',
    position: null,
    inventory: [],
    counters: {},
    objectives: {},
    flags,
});

const guideSteps = (sotnPack.catalogue.walkthrough?.chapters ?? []).flatMap(c => c.steps);

describe('SOTN-94: a boss is pinned where the disc has its fight', () => {
    const placed = findSotnBosses(discOf(), zones());
    const at = (eventIndex: number) => placed.find(b => b.eventIndex === eventIndex);
    const event = (label: string): number => {
        const boss = SOTN_BOSSES.find(b => b.label === label);
        if (!boss) throw new Error(`no boss ${label}`);
        return boss.eventIndex;
    };
    const pinsOf = (zoneId: string): MapLandmark[] => sotnBossPins(placed, zoneId, sotnCastlePxToWorld, () => 'a-cell');
    const pin = (label: string): MapLandmark => {
        const found = SOTN_ZONES.flatMap(z => pinsOf(z.id)).find(p => p.label === label);
        if (!found) throw new Error(`no pin ${label}`);
        return found;
    };

    it('covers every boss the game records a win of, once each', () => {
        expect(SOTN_BOSSES.map(b => b.eventIndex).sort((a, b) => a - b)).toEqual(
            SOTN_MILESTONES.filter(m => m.id.startsWith('boss_')).map(m => m.eventIndex).sort((a, b) => a - b),
        );
        for (const b of SOTN_BOSSES)
            expect(SOTN_MILESTONES.find(m => m.eventIndex === b.eventIndex)?.locationId, b.label).toBe(b.zoneId);
    });

    it("takes an overlay's room, and the middle of what a stage sets the fight up with", () => {
        expect(at(event('Hippogryph'))).toEqual({ eventIndex: 7, castleX: 31 * 256, castleY: 5 * 256 + 128 });
        expect(at(event('Scylla'))).toMatchObject({ castleX: 31 * 256, castleY: 5 * 256 + 128 });
        expect(at(event('Lesser Demon'))).toMatchObject({ castleX: 10 * 256 + 300, castleY: 20 * 256 + 100 });
        expect(at(event('The final battle'))).toMatchObject({ castleX: 10 * 256 + 300, castleY: 20 * 256 + 100 });
    });

    it('fails a fight the disc has nowhere, in several rooms, or outside its zone', () => {
        const lib = 'ST/LIB/LIB.BIN';
        const none = stageOverlay({ room: ROOM });
        expect(() => findSotnBosses(discOf({ [lib]: none }), zones())).toThrow('Lesser Demon: the disc sets the fight up in 0 rooms');
        const elsewhere = stageOverlay({ room: [40, 40, 42, 40], entries: placedBy('stageDir', 'LIB') });
        expect(() => findSotnBosses(discOf({ [lib]: elsewhere }), zones())).toThrow("outside long-library's rooms");
        /* an overlay with a second room: which one the fight is in isn't known */
        const twoRooms = stageOverlay({ room: BOSS_ROOM });
        expect(() => findSotnBosses(discOf({ 'BOSS/BO5/BO5.BIN': twoRooms }), zones())).toThrow("Hippogryph's room: the disc has 2");
        const noScylla = stageOverlay({ room: BOSS_ROOM, emptyRoom: false });
        expect(() => findSotnBosses(discOf({ 'BOSS/BO3/BO3.BIN': noScylla }), zones())).toThrow('Scylla: not on the disc');
    });

    it("is every fight's guide step's pin, in the step's zone, its quest named with it", () => {
        for (const boss of SOTN_BOSSES) {
            const pinId = findBossPinId(boss.eventIndex);
            /* the Succubus's step is the coffin room's: her own place would tell the dream (SOTN-64) */
            const masked = boss.unmaskedBy !== undefined;
            const steps = guideSteps.filter(s => (masked ? s.id === 'gold_ring' : s.pinId === pinId));
            expect(steps.map(s => [s.locationId, s.pinId]), boss.label)
                .toEqual([masked ? ['underground-caverns', 'save_underground-caverns_r37'] : [boss.zoneId, pinId]]);
            expect(pin(boss.label)).toMatchObject({ id: pinId, area: boss.zoneId });
            const named = pin(boss.label).revealWhen;
            /* a step of the second castle waits to be done (SOTN-03, `guide.test.ts`) */
            const waits = named !== undefined && JSON.stringify(named) === JSON.stringify(SECOND_CASTLE_OPEN);
            expect(steps[0]?.revealWhen, boss.label).toEqual(waits ? steps[0]?.done : named);
            const quest = sotnPack.catalogue.missions?.find(m => `pin_${m.id}` === pinId);
            expect(quest?.revealWhen, `${boss.label}'s quest`).toEqual(named);
        }
        expect(findBossPinId(23)).toBeUndefined();
    });

    it('SOTN-03: names the Succubus in no Ref entry or Where line, but one that waits', () => {
        const { reference = [], itemGuide = [], items } = sotnPack.catalogue;
        /* a Ref row waits by itself, so each is looked at as a thing of its own */
        const entries = reference.flatMap(r => r.entries);
        const rows = entries.flatMap(e => (e.revealWhen ? [] : (e.rows ?? []).filter(r => r.revealWhen).map(r => ({ ...r, id: `${e.id}/${r.label}` }))));
        const withoutThose = entries.map(e => (e.revealWhen ? e : { ...e, rows: (e.rows ?? []).filter(r => !r.revealWhen) }));
        const naming = [...withoutThose, ...rows, ...itemGuide, ...items].filter(e => /succubus/i.test(JSON.stringify(e)));
        expect(naming.length).toBeGreaterThan(0);
        /* the scene playing, before it shows her: the latest she is still a secret */
        const before = state({ seen_nightmare: true, ta_9: false, ta_9_met: false });
        const isHeld = (e: (typeof naming)[number]) =>
            ['revealWhen', 'when'].some(k => {
                const c = k in e ? (e as { [key: string]: unknown })[k] : undefined;
                return c !== undefined && evaluate(c as Condition, before) === 'unmet';
            });
        expect(naming.filter(e => !isHeld(e)).map(e => e.id)).toEqual([]);
    });

    it('SOTN-108: names an optional boss of the second castle only once the fight has begun or is won', () => {
        const side = SOTN_BOSSES.filter(b => ['boss_beelzebub', 'boss_fake_trio', 'boss_doppleganger40', 'boss_galamoth'].includes(findBossPinId(b.eventIndex)?.replace('pin_', '') ?? ''));
        expect(side).toHaveLength(4);
        for (const b of side) {
            const when = pin(b.label).revealWhen;
            if (!when) throw new Error('nothing holds it back');
            const none = { invertedCastleUnlocked: true, [`ta_${b.eventIndex}`]: false, [`ta_${b.eventIndex}_met`]: false };
            expect(evaluate(when, state(none)), b.label).toBe('unmet');
            expect(evaluate(when, state({ ...none, [`ta_${b.eventIndex}_met`]: true })), b.label).toBe('met');
            expect(evaluate(when, state({ ...none, [`ta_${b.eventIndex}`]: true })), b.label).toBe('met');
            /* begun in another file since the console's power-on, this save's second castle still shut */
            expect(evaluate(when, state({ ...none, invertedCastleUnlocked: false, [`ta_${b.eventIndex}_met`]: true })), b.label).toBe('unmet');
        }
    });

    it('SOTN-108: no relic, guide step or Ref entry names an optional boss of the second castle, but behind that fight', () => {
        const cat = sotnPack.catalogue;
        const side = SOTN_BOSSES.filter(b => [8, 11, 18, 21].includes(b.eventIndex));
        const names = side.flatMap(b => (b.eventIndex === 18 ? ['second Doppleganger'] : b.fought.map(f => f.name)).map(name => [name, fightNamedWhen(b.eventIndex)] as const));
        expect(names.map(([n]) => n)).toEqual(expect.arrayContaining(['Beelzebub', 'Trevor', 'Grant', 'Sypha', 'second Doppleganger', 'Galamoth']));
        const rows = [
            ...(cat.itemGuide ?? []),
            ...cat.items,
            ...(cat.collectibles ?? []).flatMap(c => c.entries ?? []),
            ...(cat.reference ?? []).flatMap(r => r.entries),
        ];
        const steps = (cat.walkthrough?.chapters ?? []).flatMap(c => c.steps);
        expect(rows.length).toBeGreaterThan(100);
        const told = names.flatMap(([name, when]) => {
            const names_ = (x: object) => new RegExp(`\\b${name}\\b`).test(JSON.stringify(x));
            return [
                ...rows.filter(r => names_(r) && !JSON.stringify(r.revealWhen ?? null).includes(JSON.stringify(when))).map(r => `${r.id}: ${name}`),
                /* Next says a step's title and its hint whether or not its reveal is met */
                ...steps.filter(s => names_({ title: s.title, text: s.text })).map(s => `step ${s.id}: ${name}`),
            ];
        });
        expect(told).toEqual([]);
    });

    it('SOTN-64: keeps the Succubus unnamed while she is still Lisa, her card too', () => {
        const { revealWhen, contextRevealWhen } = pin('Succubus');
        for (const when of [revealWhen, contextRevealWhen]) {
            if (!when) throw new Error('nothing holds her back');
            const scene = { seen_nightmare: true, ta_9: false, ta_9_met: false };
            expect(evaluate(when, state(scene))).toBe('unmet');
            expect(evaluate(when, state({ ...scene, ta_9_met: true }))).toBe('met');
            /* beaten, on a save loaded after the console was off */
            expect(evaluate(when, state({ ...scene, ta_9: true }))).toBe('met');
        }
    });

    /* a boss as we call it, where the game's table spells or numbers it another way */
    const CALLED: Record<string, string> = {
        Doppleganger10: 'The Doppleganger',
        Doppleganger40: 'The second Doppleganger',
        Minotaurus: 'Minotaur',
        'Scylla wyrm': 'The wyrm, first',
        Cerberos: 'Cerberus',
        Beezelbub: 'Beelzebub',
        'Fake Trevor': 'Trevor',
        'Fake Grant': 'Grant',
        'Fake Sypha': 'Sypha',
    };
    it('names each fighter as its own row of the enemy table does, and its overlay by its zone', () => {
        for (const { enemyId, name } of SOTN_BOSSES.flatMap(b => b.fought)) {
            const row = SOTN_TACTICS.find(t => t.enemyId === enemyId)?.name ?? '';
            expect(CALLED[row] ?? row).toBe(name);
        }
        for (const b of SOTN_BOSSES) if ('bossDir' in b.source) expect(SOTN_BOSS_OVERLAYS[b.source.bossDir], b.label).toBe(b.zoneId);
    });

    it("is ticked by the game's record of the win, not another's", () => {
        for (const boss of SOTN_BOSSES) {
            const { collectedBy } = pin(boss.label);
            if (!collectedBy) throw new Error(`${boss.label} is never ticked`);
            const all = Object.fromEntries(SOTN_BOSSES.map(b => [`ta_${b.eventIndex}`, true]));
            expect(evaluate(collectedBy, state({ [`ta_${boss.eventIndex}`]: true, invertedCastleUnlocked: true }))).toBe('met');
            expect(evaluate(collectedBy, state({ ...all, [`ta_${boss.eventIndex}`]: false }))).toBe('unmet');
        }
    });

    it("isn't on Richter's map where his game has no such fight", () => {
        const hidden = SOTN_BOSSES.filter(b => {
            const when = pin(b.label).hiddenWhen;
            return when !== undefined && evaluate(when, state({ richterGame: true })) === 'met';
        });
        expect(hidden.map(b => b.eventIndex).sort((a, b) => a - b)).toEqual(
            /* 26 is Maria's first meeting, no fight */
            SOTN_RICHTER_ELIMINATED_EVENTS.filter(e => e !== 26),
        );
        for (const b of hidden) {
            const when = pin(b.label).hiddenWhen;
            expect(when && evaluate(when, state({ richterGame: false }))).toBe('unmet');
        }
    });

    it('SOTN-98: calls the throne room beaten only once the second castle opens, which tells whose fight it was', () => {
        const { collectedBy } = pin('The Keep’s throne room');
        if (!collectedBy) throw new Error('never ticked');
        expect(evaluate(collectedBy, state({ ta_14: true, invertedCastleUnlocked: false }))).toBe('unmet');
        expect(evaluate(collectedBy, state({ ta_14: true, invertedCastleUnlocked: true }))).toBe('met');
    });

    it('says how to fight each, by name where there are several, and nothing of the throne room (SOTN-05)', () => {
        expect(pin('Olrox').context).toBe(sotnTactic(50));
        const pair = pin('Slogra and Gaibon').context;
        expect(pair).toContain(`Slogra: ${sotnTactic(243)}`);
        expect(pair).toContain(`Gaibon: ${sotnTactic(254)}`);
        for (const b of SOTN_BOSSES) expect(pin(b.label).context === undefined, b.label).toBe(b.zoneId === 'castle-keep');
        /* shown with the name, before the fight: the zone reached and nothing beaten */
        const { contextRevealWhen } = pin('Olrox');
        expect(contextRevealWhen && evaluate(contextRevealWhen, state({ 'seen_olroxs-quarters': true, ta_1: false }))).toBe('met');
        expect(contextRevealWhen && evaluate(contextRevealWhen, state({ 'seen_olroxs-quarters': false }))).toBe('unmet');
        expect(JSON.stringify(pin('The Keep’s throne room'))).not.toMatch(/Richter Belmont|controlled|Shaft/);
    });

    it('goes with its room where only what has been found is drawn', () => {
        const zone = zones().get('long-library');
        if (!zone) throw new Error('no library');
        const layer = buildSotnZoneMap(zone, undefined, { ...NOTHING_PLACED, bosses: placed }).location.map?.layers[0];
        const demon = layer?.landmarks.find(p => p.label === 'Lesser Demon');
        expect(demon?.cell).toMatch(/^long-library-.*r0$/);
        expect(Object.keys(layer?.exploredWhen ?? {})).toContain(demon?.cell);
        expect(layer?.landmarks.filter(p => p.category === 'bosses')).toHaveLength(1);
        /* the last fights too: Shaft's room is one the game records */
        const last = zones().get('reverse-center');
        if (!last) throw new Error('no last zone');
        const end = buildSotnZoneMap(last, undefined, { ...NOTHING_PLACED, bosses: placed }).location.map?.layers[0];
        expect(Object.keys(end?.exploredWhen ?? {})).toContain(end?.landmarks.find(p => p.category === 'bosses')?.cell);
    });

    it("makes a map the core takes for every boss's zone", () => {
        const built = [...zones().values()].map(zone => {
            const map = buildSotnZoneMap(zone, undefined, { ...NOTHING_PLACED, bosses: placed });
            return { id: zone.spec.id, outputs: sotnZoneOutputs(zone, map) };
        });
        expect(builtAssetProblems(built)).toEqual([]);
    });

    it.skipIf(!SOTN_ROM_PATH)("finds each in its zone on the player's disc, never in a save room or a passage", () => {
        const read = openSotnDiscFiles(SOTN_ROM_PATH ?? '');
        const map = read('F_MAP.BIN');
        const real = markOffMapRooms(markSealedRooms(parseAllSotnZones(openSotnDisc(SOTN_ROM_PATH ?? ''), read('DRA.BIN'))), {
            normal: parseSotnCastleBlueprint(map, false),
            inverted: parseSotnCastleBlueprint(map, true),
        });
        const found = findSotnBosses(read, real);
        expect(found).toHaveLength(SOTN_BOSSES.length);
        for (const { eventIndex, castleX, castleY } of found) {
            const boss = SOTN_BOSSES.find(b => b.eventIndex === eventIndex);
            const inRoom = real
                .get(boss?.zoneId ?? '')
                ?.rooms.filter(r => castleX >= r.left * 256 && castleX < (r.right + 1) * 256 && castleY >= r.top * 256 && castleY < (r.bottom + 1) * 256);
            expect(inRoom?.length, boss?.label).toBeGreaterThan(0);
            for (const r of inRoom ?? []) expect(r.isSaveRoom || r.isWarpRoom || r.isTransitionRoom || r.isSealed, boss?.label).toBe(false);
        }
    }, 60_000);
});

describe('SOTN-96: a boss is called what a player calls it', () => {
    it('has no number from the game’s table in a quest, a step or a pin', () => {
        const names = [
            ...SOTN_MILESTONES.map(m => m.title),
            ...guideSteps.map(s => s.title),
            ...SOTN_BOSSES.flatMap(b => [b.label, ...b.fought.map(f => f.name)]),
        ];
        expect(names.filter(n => /\d/.test(n))).toEqual([]);
        expect(SOTN_MILESTONES.find(m => m.eventIndex === 2)?.title).toBe('Defeat the Doppleganger');
        expect(SOTN_MILESTONES.find(m => m.eventIndex === 18)?.title).toBe('Defeat the second Doppleganger');
    });
});
