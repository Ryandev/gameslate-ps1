import { CatalogueIdSchema } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { SOTN_LIB_PATH, SOTN_STAGE_OVERLAY_ADDR } from './addresses.js';
import { openSotnDiscFiles, SOTN_ROM_PATH } from './disc.fixtures.js';
import { readSotnEnemyDefs, readSotnEnemyList } from './enemies.js';
import {
    readSotnStageEnemies,
    SOTN_BOSS_IDS,
    SOTN_BOSS_OVERLAYS,
    SOTN_ENEMY_FILTERS,
    sotnBossEntries,
    sotnEnemyAreas,
    sotnEntryFilters,
} from './enemy-areas.js';
import { readSotnRoomHeaders } from './layout.js';
import { stageOverlay } from './layout.fixtures.js';
import { SOTN_ZONES } from './places.js';
import { placeReachedWhen, SECOND_CASTLE_OPEN } from './story.js';

/* Nothing here comes from the game: the objects' code is made up, a few instructions each. */

const RA = 31;
const [V0, A0, SP] = [2, 4, 29];
const NOP = 0;
const jr = (reg: number): number => (reg << 21) | 8;
const jal = (to: number): number => ((3 << 26) | ((to >>> 2) & 0x3ffffff)) >>> 0;
const addiu = (rt: number, rs: number, n: number): number => ((9 << 26) | (rs << 21) | (rt << 16) | (n & 0xffff)) >>> 0;
const lui = (rt: number, n: number): number => ((15 << 26) | (rt << 16) | (n & 0xffff)) >>> 0;
const lw = (rt: number, rs: number, n: number): number => ((35 << 26) | (rs << 21) | (rt << 16) | (n & 0xffff)) >>> 0;
/* an address is built as the game's compiler does: a high half, and a signed low one */
const high = (address: number): number => (address + 0x8000) >>> 16;

const TABLE_AT = 0x400;
const KINDS = 20;
const CODE_AT = 0x500;
const ROUTINE_BYTES = 0x40;
const at = (offset: number): number => SOTN_STAGE_OVERLAY_ADDR + offset;
const TABLE = at(TABLE_AT);
const INITS = TABLE + KINDS * 4;
const SET_UP = at(CODE_AT);
const MAKE = at(CODE_AT + ROUTINE_BYTES);

/** What an object of a kind does: sets itself up as one of `is` (rows of the enemy table), makes `makes`. */
interface MadeUpKind {
    is?: number[];
    makes?: number[];
}

function overlayOf(kinds: Record<number, MadeUpKind>, placed: { entityId: number; params?: number }[]): Uint8Array {
    const rows = [...new Set(Object.values(kinds).flatMap(k => k.is ?? []))];
    const bytes = new Uint8Array(0x1000);
    bytes.set(stageOverlay({ entries: placed.map((p, i) => ({ px: 8 * i, py: 8, entityId: p.entityId, params: p.params ?? 0 })) }));
    const view = new DataView(bytes.buffer);
    const code = (address: number, words: number[]): void =>
        words.forEach((w, i) => view.setUint32(address - SOTN_STAGE_OVERLAY_ADDR + i * 4, w, true));
    code(SET_UP, [jr(RA), NOP]);
    code(MAKE, [lui(V0, high(TABLE)), lw(V0, V0, TABLE), jr(RA), NOP]);
    rows.forEach((row, i) => view.setUint16(INITS - SOTN_STAGE_OVERLAY_ADDR + i * 12 + 8, row, true));
    /* what follows the setups is no setup */
    view.setUint16(INITS - SOTN_STAGE_OVERLAY_ADDR + rows.length * 12 + 8, 0xffff, true);
    for (let id = 1; id <= KINDS; id++) {
        const routine = at(CODE_AT + (id + 1) * ROUTINE_BYTES);
        view.setUint32(TABLE_AT + (id - 1) * 4, routine, true);
        const { is = [], makes = [] } = kinds[id] ?? {};
        code(routine, [
            addiu(SP, SP, -0x18),
            ...is.flatMap(row => {
                const init = INITS + rows.indexOf(row) * 12;
                return [lui(A0, high(init)), addiu(A0, A0, init)];
            }),
            ...(is.length > 0 ? [jal(SET_UP), NOP] : []),
            ...makes.flatMap(made => [jal(MAKE), addiu(A0, 0, made)]),
            jr(RA),
            NOP,
        ]);
    }
    return bytes;
}

const [GHOUL, HEAD, KNIGHT, SQUIRE, PIECE, OTHER] = [10, 11, 12, 13, 14, 15];
const [BOMB_KNIGHT, ROCK_KNIGHT, THORNWEED, CORPSEWEED] = [165, 167, 157, 158];
const LISTED = new Set([GHOUL, HEAD, KNIGHT, SQUIRE, PIECE, OTHER, BOMB_KNIGHT, ROCK_KNIGHT, THORNWEED, CORPSEWEED]);
const KINDS_OF: Record<number, MadeUpKind> = {
    1: { is: [GHOUL] },
    2: { makes: [3] },
    3: { is: [HEAD] },
    4: { is: [KNIGHT], makes: [5, 6] },
    5: { is: [PIECE, OTHER] },
    6: { is: [SQUIRE] },
    7: { is: [BOMB_KNIGHT, ROCK_KNIGHT] },
    8: { is: [THORNWEED] },
    /* at least one more, so the setup is what most kinds hand an address to */
    9: { is: [OTHER] },
};
const met = (...placed: { entityId: number; params?: number }[]): number[] =>
    [...readSotnStageEnemies(overlayOf(KINDS_OF, placed), 'made up', LISTED)].sort((a, b) => a - b);

describe('SOTN-73: which areas each enemy is met in', () => {
    it('counts what a room places, and nothing the stage only has the code of', () => {
        expect(met({ entityId: 1 })).toEqual([GHOUL]);
    });

    it('counts what a spawner that is no enemy itself makes', () => {
        expect(met({ entityId: 2 })).toEqual([HEAD]);
    });

    it('counts an enemy another makes, but not one its parts only share code with', () => {
        expect(met({ entityId: 4 })).toEqual([KNIGHT, SQUIRE]);
    });

    it('tells apart the two enemies one code makes, by what the room hands it', () => {
        expect(met({ entityId: 7, params: 0 })).toEqual([BOMB_KNIGHT]);
        expect(met({ entityId: 7, params: 1 })).toEqual([ROCK_KNIGHT]);
        expect(met({ entityId: 8, params: 0 })).toEqual([THORNWEED]);
        expect(met({ entityId: 8, params: 1 })).toEqual([THORNWEED, CORPSEWEED]);
    });

    it('leaves out an enemy the list doesn’t have', () => {
        expect([...readSotnStageEnemies(overlayOf(KINDS_OF, [{ entityId: 1 }]), 'made up', new Set([HEAD]))]).toEqual([]);
    });

    it('passes over an object of no kind, and refuses one past the table', () => {
        expect(met({ entityId: 0 }, { entityId: 1 })).toEqual([GHOUL]);
        expect(() => met({ entityId: KINDS + 1 })).toThrow(/places object 21, past its 20 kinds/);
    });

    it('refuses an overlay without a table of its objects', () => {
        expect(() => readSotnStageEnemies(stageOverlay(), 'made up', LISTED)).toThrow(/no table/);
    });

    it('names each entry’s zones, and refuses an entry met nowhere', () => {
        const [first, second] = SOTN_ZONES.map(z => z.stageDir);
        const read = (path: string): Uint8Array => {
            const entityId = path.includes(`/${first}/`) ? 1 : path.includes(`/${second}/`) ? 2 : 9;
            return overlayOf(KINDS_OF, [{ entityId }]);
        };
        const areas = sotnEnemyAreas(read, [GHOUL, HEAD], []);
        expect(areas[0]).toContain(SOTN_ZONES[0]?.id);
        expect(areas[0]).not.toContain(SOTN_ZONES[1]?.id);
        expect(areas[1]).toContain(SOTN_ZONES[1]?.id);
        expect(areas[1]).not.toContain(SOTN_ZONES[0]?.id);
        expect(() => sotnEnemyAreas(read, [GHOUL, 399], [{ id: 399, name: 'Nobody', facts: {}, pieces: [] }])).toThrow(
            /entry 1 \(Nobody\) is in no area/,
        );
    });
});

const read = SOTN_ROM_PATH ? openSotnDiscFiles(SOTN_ROM_PATH) : null;

describe.skipIf(!read)('SOTN-73, SOTN-74: on the player’s disc', () => {
    const disc = (): NonNullable<typeof read> => {
        if (!read) throw new Error('no disc');
        return read;
    };

    it('every entry of the Enemy List is met in an area', () => {
        const list = readSotnEnemyList(disc()(SOTN_LIB_PATH));
        const areas = sotnEnemyAreas(disc(), list, readSotnEnemyDefs(disc()('DRA.BIN')));
        expect(areas).toHaveLength(list.length);
        for (const zones of areas) expect(zones.length).toBeGreaterThan(0);
        /* a boss is met in the zone of its fight */
        const met = new Set(areas.flat());
        for (const zoneId of Object.values(SOTN_BOSS_OVERLAYS)) expect(met).toContain(zoneId);
    });

    it('the filters offer every area an entry is met in, and no other', () => {
        const list = readSotnEnemyList(disc()(SOTN_LIB_PATH));
        const entries = sotnEntryFilters(disc(), list, readSotnEnemyDefs(disc()('DRA.BIN')));
        for (const { id, choices } of SOTN_ENEMY_FILTERS)
            expect(new Set(entries.flatMap(e => e[id] ?? [])), id).toEqual(new Set(choices.map(c => c.id)));
        /* the sdk's limit for one entry */
        for (const e of entries) for (const chosen of Object.values(e)) expect(chosen.length).toBeLessThanOrEqual(20);
    });

    it('a boss’s overlay is inside a room of the zone it’s put down to', () => {
        for (const [dir, zoneId] of Object.entries(SOTN_BOSS_OVERLAYS)) {
            const zone = SOTN_ZONES.find(z => z.id === zoneId);
            if (!zone) throw new Error(`no zone ${zoneId}`);
            const stage = readSotnRoomHeaders(disc()(`ST/${zone.stageDir}/${zone.stageDir}.BIN`), zone.stageDir);
            const [arena] = readSotnRoomHeaders(disc()(`BOSS/${dir}/${dir}.BIN`), dir);
            if (!arena) throw new Error(`${dir} has no room`);
            /* Richter's is a part of the Keep's big hall; the others are the whole of theirs */
            const around = stage.filter(
                r => r.left <= arena.left && r.right >= arena.right && r.top <= arena.top && r.bottom >= arena.bottom,
            );
            expect(around, `${dir} in ${zoneId}`).toHaveLength(1);
        }
    });

    it('every enemy of a boss’s own overlay is a boss, and every boss is in the list', () => {
        const list = readSotnEnemyList(disc()(SOTN_LIB_PATH));
        const listed = new Set(list);
        for (const dir of Object.keys(SOTN_BOSS_OVERLAYS)) {
            const enemies = [...readSotnStageEnemies(disc()(`BOSS/${dir}/${dir}.BIN`), dir, listed)];
            expect(enemies.length, dir).toBeGreaterThan(0);
            for (const id of enemies) expect(SOTN_BOSS_IDS.has(id), `${dir}: ${id}`).toBe(true);
        }
        expect(sotnBossEntries(list).filter(Boolean)).toHaveLength(SOTN_BOSS_IDS.size);
    });
});

describe('SOTN-74: which entries of the Enemy List are bosses', () => {
    it('marks the bosses in the list’s own order', () => {
        const [boss = 0] = SOTN_BOSS_IDS;
        expect(sotnBossEntries([GHOUL, boss, HEAD])).toEqual([false, true, false]);
    });
});

describe('SOTN-73, SOTN-74: the filters in the shape the sdk takes', () => {
    it('are within its limits: ids, labels and choices', () => {
        for (const f of SOTN_ENEMY_FILTERS) {
            expect(f.choices.length).toBeLessThanOrEqual(80);
            expect(new Set(f.choices.map(c => c.id)).size).toBe(f.choices.length);
            for (const { id, label } of [f, ...f.choices]) {
                expect(CatalogueIdSchema.safeParse(id).success, id).toBe(true);
                expect(label.length, label).toBeLessThanOrEqual(40);
            }
        }
    });

    it('name no area before it’s reached: the second castle’s wait for it to open', () => {
        const areas = SOTN_ENEMY_FILTERS.find(f => f.id === 'area')?.choices ?? [];
        for (const c of areas) expect(c.revealWhen, c.id).toEqual(placeReachedWhen(c.id));
        const inverted = new Set(SOTN_ZONES.filter(z => z.inverted).map(z => z.id));
        const second = areas.filter(c => inverted.has(c.id));
        expect(second.length).toBeGreaterThan(10);
        for (const c of second) expect(c.revealWhen, c.id).toEqual(SECOND_CASTLE_OPEN);
        /* only the prologue, where every game starts, is offered from the first */
        expect(areas.filter(c => !c.revealWhen).map(c => c.id)).toEqual(['prologue-bloodlines']);
    });
});
