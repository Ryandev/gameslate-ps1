import fs from 'node:fs';
import { CatalogueSchema, GameStateSchema, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { readsThatDontAbort } from '../fake-psx.js';
import plugin from '../live.js';
import { MGS_BUILDS, MGS_GAME_ID, MGS_KEPT, MGS_ON_RADAR, MGS_PLAYER, MGS_RAM, MGS_STATUS, MGS_STOPS } from './addresses.js';
import { LIFE, MARKED, OTHERS, PART_RECORD, RECORD, STORY, seedMgsConsole, writeKept, writeStage, type Console } from './console.fixtures.js';
import { MGS_FLAG_SETS, MGS_MARK_BYTES } from './marks.js';
import { mgsPack } from './pack.js';
import { MGS_ELSEWHERE_ID, MGS_MENUS_ID, MGS_TOWER, mgsRoomOf } from './places.js';
import { readMgsRaw } from './raw.js';
import { mgsSource, mgsState } from './source.js';

const read = (memory: Console['memory']): GameState | null => {
    const raw = readMgsRaw(memory);
    return raw && mgsState(raw, 1);
};
function stateOf({ memory }: Pick<Console, 'memory'>): GameState {
    const state = read(memory);
    if (!state) throw new Error('no state');
    return GameStateSchema.parse(state);
}
const seeded = (change: (psx: Console) => void, stage?: string): GameState => {
    const psx = seedMgsConsole(stage);
    change(psx);
    return stateOf(psx);
};

describe('Metal Gear Solid: in the plugin', () => {
    const readme = fs.readFileSync(new URL('README.md', import.meta.url), 'utf8');
    const part = (from: string, to: string): string => readme.slice(readme.indexOf(from), readme.indexOf(to));

    it('MGS-09: is listed, with both discs', () => {
        expect([plugin.sources.some(s => s.gameId === MGS_GAME_ID), plugin.packs.some(p => p.id === MGS_GAME_ID)]).toEqual([true, true]);
        expect([...mgsSource.supportedBuildIds.keys()]).toEqual(MGS_BUILDS.map(b => b.id));
    });

    it('MGS-09: says at the top of its page that no whole story was played beside it, and lists what nobody has seen', () => {
        expect(part('<!-- mabel:game-support:end -->', '## Builds')).toMatch(/\*\*No whole story has been played beside it/);
        const notSeen = readme.slice(readme.indexOf('### Not seen')).split('\n- ').slice(1);
        expect(notSeen[0]).toMatch(/^the rest of disc 2/);
        for (const thing of ['stairs', 'search', 'radar', 'duct', 'ordinary guard']) expect(notSeen.some(line => line.includes(thing)), thing).toBe(true);
        const support = z.object({ builds: z.array(z.object({ label: z.string(), verification: z.string() })) }).parse(JSON.parse(fs.readFileSync(new URL('support.json', import.meta.url), 'utf8')));
        expect(support.builds.map(build => build.verification)).toEqual(['shared_save', 'shared_save']);
    });
});

describe('Metal Gear Solid: a whole sample or none', () => {
    it('MGS-10: gives no state when any read fails', () => {
        const { reads, survivors } = readsThatDontAbort(seedMgsConsole().memory, read);
        expect(survivors).toEqual([]);
        expect(reads).toEqual(expect.arrayContaining([...Object.values(MGS_RAM), RECORD, PART_RECORD]));
    });

    it('MGS-10: gives no state when the game moved on meanwhile', () => {
        const psx = seedMgsConsole();
        let frame = 0;
        const moving: Console['memory'] = { ...psx.memory, read: (address, n) => {
            if (Number(address) === MGS_RAM.frames) psx.writeU32(MGS_RAM.frames, frame++);
            return psx.memory.read(address, n);
        } };
        expect(read(moving)).toBeNull();
        expect(read(psx.memory)).not.toBeNull();
    });
});

describe('Metal Gear Solid: where he is', () => {
    it('MGS-11: is in metres on the floor under him, whether he stands or crawls', () => {
        const at = { x: -2.5, y: 0.5, z: 3.25, headingDeg: 90, roomId: mgsRoomOf('s02a') };
        expect(seeded(() => undefined)).toMatchObject({ phase: 'in_stage', locationId: 'tank_hangar', position: at });
        expect(seeded(psx => psx.write(RECORD + 2, 2, 900)).position).toEqual(at);
    });

    it('MGS-07: counts a tower’s heights from the foot of the whole shaft, by the part he is in', () => {
        const inPart = (part: number, stage: string): number | undefined => seeded(psx => psx.writeU32(PART_RECORD, 1 << part), stage).position?.y;
        expect([0, 1, 2].map(part => inPart(part, 's11a'))).toEqual([0, 1, 2].map(part => 0.5 + (part * MGS_TOWER.partMm) / 1000));
        expect(inPart(2, 's02a')).toBe(0.5);
    });

    it('MGS-07: says which flight of a tower’s stairs he is on, and none anywhere else', () => {
        const flightIn = (part: number, stage: string): number | undefined => seeded(psx => psx.writeU32(PART_RECORD, 1 << part), stage).counters?.flight;
        expect([0, 1, 2].map(part => flightIn(part, 's11a'))).toEqual([108, 116, 124]);
        expect([flightIn(0, 's11c'), flightIn(2, 's02a')]).toEqual([208, 0]);
    });

    it('MGS-11: has no place on the Map while another loads, or while the game has no player', () => {
        const loading = seeded(psx => psx.writeU32(MGS_RAM.loading, 1));
        expect([loading.phase, loading.position, loading.counters?.life]).toEqual(['loading', null, LIFE.now]);
        const nobody = seeded(psx => psx.writeU32(MGS_RAM.player, 0));
        expect([nobody.phase, nobody.position]).toEqual(['loading', null]);
    });

    it('MGS-11: has nobody on the Map until the game has found a floor under them', () => {
        const none = onRadar(psx => {
            for (const record of [RECORD, OTHERS]) psx.write(record + MGS_PLAYER.floor, 2, MGS_PLAYER.noFloor);
        });
        expect([none.phase, none.position, none.enemies?.map(one => one.label)]).toEqual(['in_stage', null, ['On the radar']]);
    });

    it('MGS-11: a part of the base without a map is no place that has one', () => {
        expect(seeded(() => undefined, 's18a')).toMatchObject({ phase: 'in_stage', locationId: MGS_ELSEWHERE_ID, position: null });
    });
});

/** With no alert, and both of the others in the part the radar shows. */
const onRadar = (change: (psx: Console) => void = () => undefined, stage?: string): GameState =>
    seeded(psx => {
        psx.writeU32(MGS_RAM.alert, 0);
        psx.writeU32(MGS_RAM.partsDrawn, 1);
        change(psx);
    }, stage);

describe('Metal Gear Solid: who else is there', () => {
    const at = { y: 4, z: -2, headingDeg: 180, roomId: mgsRoomOf('s02a') };

    it('MGS-29: is whoever the game’s radar draws, and no camera or noise', () => {
        expect(onRadar().enemies).toEqual([
            { id: 'other-801c0000', label: 'Guard', x: 1, ...at },
            { id: 'other-801c007c', label: 'On the radar', x: 2, ...at },
        ]);
    });

    it('MGS-29: draws one the radar has only in the parts it shows, in those', () => {
        const only = (partsDrawn: number): number | undefined => onRadar(psx => psx.writeU32(MGS_RAM.partsDrawn, partsDrawn)).enemies?.length;
        expect([only(1), only(2)]).toEqual([2, 1]);
    });

    it.each<[string, (psx: Console) => void]>([
        ['is switched off by the script', psx => psx.writeU32(MGS_RAM.status, 0x00400000)],
        ['gives way to a camera’s picture', psx => psx.writeU32(MGS_RAM.status, 0x800)],
        ['is jammed by a chaff grenade', psx => psx.writeU32(MGS_RAM.status, 0x1)],
        ['is jammed by the place', psx => psx.writeU32(MGS_RAM.status, 0x00800000)],
        ['shows an alert', psx => psx.writeU32(MGS_RAM.alert, 3)],
        ['shows that they still search', psx => psx.writeU32(MGS_RAM.alert, 2)],
        ['is off in a duct', psx => psx.writeU32(MGS_RAM.doing, 0x2)],
        ['isn’t given on this difficulty', psx => writeKept(psx, MGS_KEPT.settings, 0x800)],
        ['has its corner taken by something else', psx => psx.writeU32(MGS_RAM.cornerTaken, 0x80100000)],
    ])('MGS-29: is nobody while the radar %s', (_, change) => {
        const state = onRadar(change);
        expect([state.phase, state.enemies]).toEqual(['in_stage', []]);
    });

    it('MGS-29: goes by the radar’s own bits and no other', () => {
        const others = onRadar(psx => {
            psx.writeU32(MGS_RAM.doing, 0x1);
            writeKept(psx, MGS_KEPT.settings, 0x500);
            /* more than the alert's highest is none, to the radar */
            psx.writeU32(MGS_RAM.alert, 4);
        });
        expect(others.enemies).toHaveLength(2);
    });

    it('MGS-29: is nobody while a scene runs, a place loads, or he isn’t there', () => {
        const none = [onRadar(psx => psx.writeU32(MGS_RAM.status, MGS_STATUS.scene)), onRadar(psx => psx.writeU32(MGS_RAM.loading, 1)), onRadar(psx => psx.writeU32(MGS_RAM.player, 0)), onRadar(psx => psx.writeU32(MGS_RAM.everyoneCount, 1)), onRadar(() => undefined, 's18a')];
        expect(none.map(state => state.enemies)).toEqual(none.map(() => []));
        expect(onRadar(psx => psx.writeU32(MGS_RAM.stops, MGS_STOPS.paused)).enemies).toHaveLength(2);
    });

    it('MGS-29: gives no state for a list longer than the game has room for', () => {
        const psx = seedMgsConsole();
        psx.writeU32(MGS_RAM.everyoneCount, MGS_ON_RADAR.most + 1);
        expect(readMgsRaw(psx.memory)).toBeNull();
    });
});

describe('Metal Gear Solid: the tiles under Now', () => {
    const now = mgsPack.catalogue.inventoryLayouts.find(layout => layout.id === 'now');
    const tilesOf = ({ counters }: GameState): string[] => (now?.kind === 'counters' ? now.counters.filter(id => counters?.[id] !== undefined) : []);

    it('MGS-31: leave out what he has none of, and the card until there is one', () => {
        const bare = seeded(psx => {
            for (const index of [MGS_KEPT.weaponInHand, MGS_KEPT.itemInHand, MGS_KEPT.items + 17]) writeKept(psx, index, -1);
            psx.writeU32(MGS_RAM.alert, 0);
        });
        expect(now).toMatchObject({ hideMissing: true });
        expect(tilesOf(bare)).toEqual(['playtimeMs']);
        /* the pins still ask what the card opens */
        expect(bare.counters?.card).toBe(0);
        const full = seeded(psx => {
            writeKept(psx, MGS_KEPT.itemInHand, 13);
            writeKept(psx, MGS_KEPT.items + 16, 1);
            writeKept(psx, MGS_KEPT.palKey, 0);
        });
        expect(tilesOf(full)).toEqual(['cardLevel', 'weapon', 'item', 'alert', 'pal', 'playtimeMs']);
    });

    it('MGS-31: say that the radar is jammed, unless there is an alert', () => {
        const jammed = (alert: number): number | undefined => seeded(psx => {
            psx.writeU32(MGS_RAM.alert, alert);
            psx.writeU32(MGS_RAM.status, 0x1);
        }).counters?.alert;
        expect([jammed(0), jammed(3)]).toEqual([1, 3]);
    });
});

describe('Metal Gear Solid: what the game is doing', () => {
    it('MGS-12: tells a scene, a pause and a Game Over from play', () => {
        const status = (bits: number): GameState => seeded(psx => psx.writeU32(MGS_RAM.status, bits));
        expect([status(MGS_STATUS.scene).phase, status(MGS_STATUS.selfPlayed).phase, status(1).phase]).toEqual(['cutscene', 'cutscene', 'in_stage']);
        expect([status(MGS_STATUS.gameOver).flags.gameOver, status(0).flags.gameOver]).toEqual([true, false]);
        for (const bits of Object.values(MGS_STOPS)) expect(seeded(psx => psx.writeU32(MGS_RAM.stops, bits)).phase).toBe('paused');
    });

    it('MGS-12: gives nothing of the last game on the title and in the training rooms', () => {
        for (const stage of ['title', 'vr01', 'init', 'rank', '']) {
            const psx = seedMgsConsole();
            writeStage(psx, stage);
            const state = stateOf(psx);
            expect([state.phase, state.locationId, state.position, state.counters]).toEqual(['title', MGS_MENUS_ID, null, { flight: 0, room: -1 }]);
            expect(state).not.toHaveProperty('flagSets');
            expect(state).not.toHaveProperty('inventory');
        }
    });
});

describe('Metal Gear Solid: what he has', () => {
    it('MGS-13: is what he has found, an empty gun too, and no medicine once it is used up', () => {
        expect(stateOf(seedMgsConsole()).inventory).toEqual(['socom', 'chaff_grenade', 'cigarettes', 'ration', 'id_card']);
        expect(seeded(psx => writeKept(psx, MGS_KEPT.items + 14, 1)).inventory).toContain('medicine');
    });

    it('MGS-34: is still his with it in his hand, to the last of it', () => {
        const inHand = seeded(psx => {
            writeKept(psx, MGS_KEPT.weaponInHand, 8);
            writeKept(psx, MGS_KEPT.itemInHand, 23);
            writeKept(psx, MGS_KEPT.items + 23, 0);
        });
        expect(inHand.counters).toMatchObject({ weapon: 8, item: 23, chaff_grenade: 0 });
        expect(inHand.inventory).toEqual(expect.arrayContaining(['chaff_grenade', 'suppressor']));
    });

    it('MGS-34: has his Life as each hit leaves it, down to none', () => {
        const psx = seedMgsConsole();
        const life = [150, 1, 0, -8].map(now => {
            writeKept(psx, MGS_KEPT.life, now);
            return stateOf(psx).counters?.life;
        });
        expect(life).toEqual([150, 1, 0, 0]);
    });

    it('MGS-13: comes with its numbers, each from its own place', () => {
        const state = stateOf(seedMgsConsole());
        expect(state.counters).toEqual({
            socom: 12, socomMax: 97, chaff_grenade: 0, chaff_grenadeMax: 6, ration: 2, rationMax: 4, medicine: 0, medicineMax: 5, diazepam: 0, diazepamMax: 6,
            life: LIFE.now, lifeMax: LIFE.most, card: 3, cardLevel: 3, weapon: 0, alert: 2, playtimeMs: 3_661_000, flight: 0, room: mgsRoomOf('s02a'), story: STORY,
        });
        expect(state.difficulty).toBe('hard');
        expect(seeded(psx => writeKept(psx, MGS_KEPT.items + 17, -1)).counters?.card).toBe(0);
    });

    it('MGS-13: has a name on the page for every one of them', () => {
        const { items, counters } = CatalogueSchema.parse(mgsPack.catalogue);
        const state = stateOf(seedMgsConsole());
        expect(Object.keys(state.counters ?? {}).filter(id => !counters.some(c => c.id === id))).toEqual([]);
        expect((state.inventory ?? []).filter(id => !items.some(i => i.id === id))).toEqual([]);
        expect(mgsPack.ui?.statusStrip?.(state)).toMatchObject({ label: 'Tank Hangar', detail: `Life ${LIFE.now} of ${LIFE.most}` });
        expect(mgsPack.describeState?.(state)).toEqual(['at Tank Hangar, on hard', `life ${LIFE.now} of ${LIFE.most}`, 'ID card level 3', expect.stringMatching(/^the guards search for him\. /)]);
    });
});

describe('Metal Gear Solid: the story', () => {
    it('MGS-16: is read with every mark of it, and what was taken for now apart', () => {
        const { flagSets = {} } = stateOf(seedMgsConsole());
        expect(flagSets[MGS_FLAG_SETS.marks]).toHaveLength(MGS_MARK_BYTES);
        expect(flagSets[MGS_FLAG_SETS.marks]?.[MARKED.at]).toBe(MARKED.count);
        const bit = (set: string): boolean => ((flagSets[set]?.[MARKED.at >> 3] ?? 0) & (1 << (MARKED.at & 7))) !== 0;
        /* taken four times ago: back on Easy, not on Hard */
        expect([bit(MGS_FLAG_SETS.gone), bit(MGS_FLAG_SETS.goneThree)]).toEqual([true, false]);
        expect(Object.keys(flagSets).sort()).toEqual([...CatalogueSchema.parse(mgsPack.catalogue).flagSets].sort());
    });
});

describe('Metal Gear Solid: his record', () => {
    it('MGS-10: is read whole, up to the last thing in it', () => {
        expect(MGS_PLAYER.bytes).toBeGreaterThanOrEqual(MGS_PLAYER.floor + 2);
    });
});
