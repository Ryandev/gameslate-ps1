import { createEvaluationContext, namesMatcher, resolveNamedConditions, unseenNames, type ActorFacts, type GameState, type SpoilerLevel } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { SOTN_CASTLE_FLAGS_BYTES, SOTN_DRA_ENEMY_DEFS_OFF, SOTN_DRA_ENEMY_STRIDE } from './addresses.js';
import { openSotnDiscFiles, SOTN_ROM_PATH } from './disc.fixtures.js';
import { enemyListKey, rareDropHad, readSotnEnemyDefs, readSotnEnemyList, sotnActorNotes } from './enemies.js';
import { SOTN_BAG_ITEMS } from './equipment.js';
import { SOTN_KEY_GEAR, SOTN_RELICS } from './items.js';
import { SOTN_OWN_FULL_HIT_POINTS } from './live-enemies.js';
import { sotnPack } from './pack.js';
import { SOTN_EQUIP_OWNED_SET } from './shop.js';
import { castleFlagsToState, SOTN_ENEMY_LIST_SET } from './story.js';

/* SOTN-148 on the player's own disc: what each enemy's card says it drops */
const read = SOTN_ROM_PATH ? openSotnDiscFiles(SOTN_ROM_PATH) : null;

const EQUIP = 0x80;
const AXE = 0x0f;
/* `ITEMDROP_SMALL_HEART` to `ITEMDROP_GOLD_10`: hearts and money, left out of the cards */
const LAST_MONEY = 0x0b;
const CAN_DROP = 0xc00;
const TWIST = /Shaft|Inverted|Reverse|Vlad|second castle|ending|Dracula|Alucard/i;

describe.skipIf(!read)('SOTN-148: what each enemy drops, on the player’s disc', () => {
    if (!read) return;
    const dra = read('DRA.BIN');
    const view = new DataView(dra.buffer, dra.byteOffset, dra.byteLength);
    const defs = readSotnEnemyDefs(dra);
    const list = readSotnEnemyList(read('ST/LIB/LIB.BIN'));
    const { actors } = sotnActorNotes(defs, list, list.map(() => ({})));
    const row = (id: number) => {
        const at = SOTN_DRA_ENEMY_DEFS_OFF + id * SOTN_DRA_ENEMY_STRIDE;
        return { ids: [view.getUint16(at + 0x1a, true), view.getUint16(at + 0x1c, true)].filter(d => d > 0), flags: view.getUint32(at + 0x24, true) };
    };
    const entry = (name: string): ActorFacts[] => list.flatMap((_, i) => {
        const a = actors[enemyListKey(i)];
        return a?.name === name ? [a] : [];
    });
    const lines = (facts: ActorFacts | undefined) => facts?.drops?.map(d => d.item);

    /* what players know of these from the game itself, not read back from the table */
    it.each([
        ['Schmoo', [['Crissaegrim, rarely', 'Ramen']]],
        ['Skeleton', [['Monster vial 3', 'Shield potion']]],
        ['Paranthropus', [['Ring of Varda, once the game has been beaten', 'Turquoise, until then', 'Gauntlet']]],
        ['Axe Knight', [['Bronze cuirass, rarely', 'Axe (sub-weapon)'], ['AxeLord shield, rarely', 'Axe (sub-weapon)']]],
        ['Warg', [undefined]],
    ])('%s', (name, expected) => {
        expect(entry(name).map(lines)).toEqual(expected);
    });

    it('SOTN-151: gives no card the game’s mark for what can’t be hurt as a number, and the Stone Skull its tip', () => {
        const marked = Object.entries(actors).filter(([, a]) => a.stats?.some(s => s.label === 'HP' && s.value === 'Can’t be killed'));
        /* the skull's list entry and its dots' card, and a row the list leaves out */
        expect(marked.map(([key]) => key).sort()).toEqual([enemyListKey(3), 'oruburos', 'stone_skull']);
        for (const [key, a] of Object.entries(actors)) expect(a.hp ?? 0, key).toBeLessThan(0x7000);
        const [skull] = entry('Stone Skull');
        expect(skull).toBe(actors[enemyListKey(3)]);
        expect(skull?.tip).toContain('slip past');
    });

    it('SOTN-151: gives the hit points an enemy’s own code sets, not its row’s', () => {
        for (const [name, { enemyId, hitPoints }] of Object.entries(SOTN_OWN_FULL_HIT_POINTS)) {
            const def = defs.find(d => d.id === enemyId);
            expect(def, name).toBeDefined();
            expect(list, name).toContain(enemyId);
            expect(view.getInt16(SOTN_DRA_ENEMY_DEFS_OFF + enemyId * SOTN_DRA_ENEMY_STRIDE + 4, true), name).not.toBe(hitPoints);
            expect(def?.facts.hp, name).toBe(hitPoints);
            expect(actors[enemyListKey(list.indexOf(enemyId))]?.hp, name).toBe(hitPoints);
        }
        expect(entry('Vandal Sword').map(a => a.hp)).toEqual([32]);
    });

    it('knows every drop there is: a piece he can carry, the axe, or hearts and money', () => {
        const pieces = new Set(SOTN_BAG_ITEMS.map(p => p.label));
        for (const def of defs) {
            const { ids } = row(def.id);
            const kinds = ids.map(d => (d >= EQUIP ? 'piece' : d === AXE ? 'axe' : d <= LAST_MONEY ? 'money' : 'unknown'));
            expect(kinds, def.name).not.toContain('unknown');
            for (const p of def.pieces) expect(pieces.has(p), `${def.name}: ${p}`).toBe(true);
            /* a card with no Drops is an enemy with none but those */
            expect(def.facts.drops !== undefined, def.name).toBe(kinds.some(k => k !== 'money'));
        }
    });

    describe('SOTN-150: a drop names the piece it is', () => {
        const byId = new Map(SOTN_BAG_ITEMS.map(p => [p.id, p]));
        const guide = sotnPack.catalogue.itemGuide ?? [];
        /* a name the line can give: only the list's entries have one */
        const droppers = (itemId: string) => Object.values(actors).filter(a => a.name !== undefined && a.drops?.some(d => d.itemId === itemId));

        it('every one but the axe, and the piece its own words name', () => {
            let named = 0;
            for (const [key, facts] of Object.entries(actors))
                for (const { item, itemId } of facts.drops ?? []) {
                    if (item === 'Axe (sub-weapon)') {
                        expect(itemId, key).toBeUndefined();
                        continue;
                    }
                    const piece = byId.get(itemId ?? '');
                    expect(piece, `${key}: ${item}`).toBeDefined();
                    expect(sotnPack.catalogue.items.some(i => i.id === itemId), item).toBe(true);
                    expect(item.replace(/, (rarely|once the game has been beaten|until then)$/, ''), key).toBe(piece?.label);
                    named++;
                }
            expect(named).toBeGreaterThan(150);
        });

        it('and the piece’s card says enemies drop it just when one does', () => {
            const dropped = new Set(defs.flatMap(d => (d.facts.drops ?? []).flatMap(x => (x.itemId ? [x.itemId] : []))));
            for (const p of SOTN_BAG_ITEMS) {
                const entries = guide.filter(e => e.item === p.id);
                expect(entries.length, p.label).toBeGreaterThan(0);
                for (const e of entries) {
                    expect(e.droppedBy !== undefined, e.id).toBe(dropped.has(p.id));
                    /* it sends to the Manual only for one that has a name there */
                    expect(e.droppedBy?.includes('The Manual') ?? false, e.id).toBe(droppers(p.id).length > 0);
                }
            }
        });

        it('by an enemy named only once the game’s list has it, and by no word of the second castle', () => {
            const named = Object.values(actors).filter(a => a.name !== undefined && a.drops);
            expect(named.length).toBeGreaterThan(100);
            for (const a of named) {
                expect(a.seenWhen, a.name).toHaveProperty('bit.set', SOTN_ENEMY_LIST_SET);
                expect(a.name).not.toMatch(TWIST);
            }
            for (const e of guide) expect(e.droppedBy ?? '', e.id).not.toMatch(TWIST);
        });
    });

    it('gives drops only to a listed enemy the game lets drop anything', () => {
        for (const id of list) if (row(id).ids.length > 0) expect(row(id).flags & CAN_DROP, `enemy ${id}`).not.toBe(0);
    });

    it('is the same on a live enemy’s card as on its list entry, whichever of its name it is', () => {
        list.forEach((id, i) => {
            const name = defs.find(d => d.id === id)?.name ?? '';
            const live = actors[`enemy-id-${id}`] ?? actors[name.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/ +/g, '_')];
            expect(live, name).toBeDefined();
            expect(live?.drops, name).toEqual(actors[enemyListKey(i)]?.drops);
        });
        /* `g_testCollEnemyLookup`: rows outside the list whose rare drop the game records under an entry */
        for (const [id, index, hp] of [[159, 53, 20], [162, 94, 500]] as const) {
            const name = defs.find(d => d.id === id)?.name ?? '';
            const live = actors[`enemy-id-${id}`] ?? actors[name.toLowerCase().replace(/ /g, '_')];
            expect(live?.drops?.[0]?.hadWhen, name).toEqual(rareDropHad(index));
            expect(live?.hp, name).toBe(hp);
        }
        /* the list names a Corpseweed row no enemy is made from: its card has the live one's facts */
        expect(actors[enemyListKey(53)]).toMatchObject({ name: 'Corpseweed', hp: 20 });
        expect(lines(actors[enemyListKey(53)])).toEqual(['Potion', 'Antivenom']);
        for (const boss of ['enemy-id-23-boss', 'enemy-id-280-boss']) {
            expect(actors[boss]?.tip, boss).toBeDefined();
            expect(actors[boss], boss).not.toHaveProperty('drops');
        }
    });

    it('names no relic, key gear or twist, and nothing the app would hide, at any level', () => {
        const dropLines = defs.flatMap(d => lines(d.facts) ?? []);
        expect(dropLines.length).toBeGreaterThan(150);
        const told = namesMatcher([...SOTN_RELICS, ...SOTN_KEY_GEAR].map(r => r.label));
        const catalogue = resolveNamedConditions(sotnPack.catalogue);
        /* a new game: nothing held, no place seen but the entrance */
        const fresh: GameState = {
            phase: 'in_stage',
            provenance: { source: 'ram', asOf: 1 },
            locationId: 'castle-entrance',
            position: null,
            inventory: [],
            objectives: {},
            counters: { level: 1, roomsExplored: 1 },
            flags: castleFlagsToState(new Uint8Array(SOTN_CASTLE_FLAGS_BYTES)),
            flagSets: { [SOTN_EQUIP_OWNED_SET]: SOTN_BAG_ITEMS.map(() => 0) },
        };
        const levels: SpoilerLevel[] = ['found', 'left', 'all'];
        for (const line of dropLines) {
            expect(told(line), line).toBe(false);
            expect(line).not.toMatch(TWIST);
        }
        for (const level of levels) {
            const names = unseenNames({ catalogue, state: fresh, ctx: createEvaluationContext(catalogue, fresh), level, isRevealed: () => false, unvisitedAreas: [] });
            const hidden = namesMatcher(names);
            expect(dropLines.filter(hidden), level).toEqual([]);
        }
    });
});
