import {
    createEvaluationContext,
    evaluate,
    namesMatcher,
    referenceFound,
    referenceNow,
    spoilerView,
    unseenNames,
    type GameState,
    type ReferenceEntry,
    type SpoilerLevel,
} from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import {
    SOTN_BODY_ITEM_COUNT,
    SOTN_DRA_EQUIP_DEFS_OFF,
    SOTN_DRA_EQUIP_STRIDE,
    SOTN_EQUIP_DEF,
    SOTN_HAND_ITEM_COUNT,
} from './addresses.js';
import { openSotnDiscFiles, SOTN_ROM_PATH } from './disc.fixtures.js';
import { sotnPack } from './pack.js';
import { SOTN_EQUIP_OWNED_SET } from './shop.js';
import {
    SOTN_MOTIONS,
    SOTN_SHIELD_PARTNERS,
    SOTN_SHIELD_SPELLS,
    SOTN_WEAPON_NOTES,
    SOTN_WEAPONS,
    SOTN_WEAPONS_SECTION_ID,
    type SotnWeaponKind,
} from './weapons.js';

const { catalogue } = sotnPack;
const SHIELD_ROD = 4;
const LEATHER_SHIELD = 5;
const SHORT_SWORD = 19;
const MABLUNG_SWORD = 124;

const section = () => {
    const s = (catalogue.reference ?? []).find(x => x.id === SOTN_WEAPONS_SECTION_ID);
    if (!s) throw new Error('no Weapons section');
    return s;
};
/** a save holding one of each of these hand items */
const holding = (...ids: number[]): GameState => ({
    phase: 'in_stage',
    provenance: { source: 'ram', asOf: 1 },
    locationId: 'castle-entrance',
    position: null,
    inventory: [],
    counters: { level: 1 },
    objectives: {},
    flags: {},
    flagSets: {
        [SOTN_EQUIP_OWNED_SET]: Array.from({ length: SOTN_HAND_ITEM_COUNT + SOTN_BODY_ITEM_COUNT }, (_, i) =>
            ids.includes(i) ? 1 : 0,
        ),
    },
});
const drawn = (s: GameState): ReferenceEntry[] =>
    referenceNow([section()], s, createEvaluationContext(catalogue, s)).flatMap(x => x.entries);
/** what a spoiler level draws of a card, as the app works it out: a name still kept back masks it */
const viewOf = (e: ReferenceEntry, s: GameState, level: SpoilerLevel) => {
    const ctx = createEvaluationContext(catalogue, s);
    const unseen = unseenNames({ catalogue, state: s, ctx, level, isRevealed: () => false, unvisitedAreas: [] });
    return spoilerView(level, {
        found: referenceFound(e, s, ctx),
        ...(e.revealWhen ? { safe: evaluate(e.revealWhen, s, ctx) } : {}),
        kind: 'title',
        namesUnseen: namesMatcher(unseen)(e.title),
    });
};
const spellRow = (e: ReferenceEntry, s: GameState) => {
    const told = (e.rows ?? []).filter(r => r.label === SOTN_MOTIONS.both && (!r.revealWhen || evaluate(r.revealWhen, s) === 'met'));
    if (told.length > 1) throw new Error(`${told.length} spells for ${e.title}`);
    return told[0]?.detail;
};
const only = (es: ReferenceEntry[], title: string): ReferenceEntry => {
    const [e, ...more] = es.filter(x => x.title === title);
    if (!e || more.length > 0) throw new Error(`${more.length + (e ? 1 : 0)} cards for ${title}`);
    return e;
};
const label = (id: number) => {
    const w = SOTN_WEAPONS.find(x => x.tableIndex === id);
    if (!w) throw new Error(`no weapon ${id}`);
    return w.label;
};

describe('SOTN-85: Ref’s Weapons', () => {
    it('is a grid of pictures of what he has, one card a piece, and nothing before he has any', () => {
        expect(section().slots).toBeDefined();
        expect(drawn(holding())).toEqual([]);
        expect(drawn(holding(SHORT_SWORD)).map(e => e.title)).toEqual(['Short sword']);
        for (const partner of [[], [SHIELD_ROD], [MABLUNG_SWORD], [SHIELD_ROD, MABLUNG_SWORD]])
            for (const w of SOTN_WEAPONS) {
                const e = only(drawn(holding(w.tableIndex, ...partner)), w.label);
                expect(e.icon).toBe(w.iconId);
                expect(e.summary).toBeTruthy();
            }
        const all = SOTN_WEAPONS.map(w => w.tableIndex);
        expect(drawn(holding(...all)).map(e => e.title)).toEqual(SOTN_WEAPONS.map(w => w.label));
    });

    it('never says how many there are, and keeps every name back until a save is read', () => {
        expect(section().badge).toBe('');
        const blank = { ...holding(), counters: {}, flagSets: {} };
        for (const e of section().entries) {
            expect(viewOf(e, blank, 'left'), e.id).toBe('masked');
            expect(viewOf(e, blank, 'found'), e.id).toBe('withheld');
        }
    });

    it('names each card he has at every spoiler level, whatever else he hasn’t found', () => {
        for (const w of SOTN_WEAPONS) {
            const s = holding(w.tableIndex);
            const e = only(drawn(s), w.label);
            for (const level of ['found', 'left', 'all'] as const) expect(viewOf(e, s, level), `${w.label} ${level}`).toBe('shown');
        }
    });

    it('says a shield’s spell once he has what wakes it, naming the one he has', () => {
        const shield = label(LEATHER_SHIELD);
        const spell = (...ids: number[]) => spellRow(only(drawn(holding(LEATHER_SHIELD, ...ids)), shield), holding(LEATHER_SHIELD, ...ids));
        expect(spell()).toBeUndefined();
        expect(spell(SHIELD_ROD)).toMatch(/^With the Shield Rod/);
        expect(spell(MABLUNG_SWORD)).toMatch(/^With the Mablung Sword/);
        expect(spell(SHIELD_ROD, MABLUNG_SWORD)).toMatch(/^With the Shield Rod/);
    });

    it('gives no number and no element: those are the disc’s to say', () => {
        for (const e of section().entries) {
            const text = [e.summary ?? '', ...(e.notes ?? []), ...(e.rows ?? []).flatMap(r => [r.label, r.detail])].join(' ');
            expect(text, e.title).not.toMatch(/\d|\b(Cut|Hit|Holy|Curse|Poison|Water|Ice|Thunder)\b/);
        }
    });
});

/* `ItemCategory` (sotn-decomp `include/game.h`), as the grid's kinds */
const CATEGORY_KIND: ReadonlyMap<number, SotnWeaponKind> = new Map([
    [0, 'light'], [1, 'sword'], [2, 'flying'], [3, 'fist'], [4, 'club'], [5, 'two_hands'], [7, 'thrown'], [8, 'thrown'], [9, 'shield'],
]);
const DEF = { attack: 0x08, backForward: 0x17, roll: 0x18, spends: 0x19, comboSub: 0x1c, comboMain: 0x20, mp: 0x24, stun: 0x26, hitType: 0x28, hitEffect: 0x2a };
const FIRST_SPELL = 0xaa;
const LAST_SPELL = 0xd9;
const COMBAT_KNIFE = 20;

describe.skipIf(!SOTN_ROM_PATH)('SOTN-86: what a weapon can do, on the player’s disc', () => {
    if (!SOTN_ROM_PATH) return;
    const dra = openSotnDiscFiles(SOTN_ROM_PATH)('DRA.BIN');
    const view = new DataView(dra.buffer, dra.byteOffset, dra.byteLength);
    const at = (id: number, field: number) => SOTN_DRA_EQUIP_DEFS_OFF + id * SOTN_DRA_EQUIP_STRIDE + field;
    const u8 = (id: number, field: number) => view.getUint8(at(id, field));
    const u16 = (id: number, field: number) => view.getUint16(at(id, field), true);
    const u32 = (id: number, field: number) => view.getUint32(at(id, field), true);
    const s16 = (id: number, field: number) => view.getInt16(at(id, field), true);
    const moves = (id: number) => SOTN_WEAPON_NOTES.get(id)?.moves ?? [];

    it('files each piece by its own category, and lists every one that isn’t food or medicine', () => {
        for (const w of SOTN_WEAPONS) {
            expect(w.kind, w.label).toBe(CATEGORY_KIND.get(u8(w.tableIndex, SOTN_EQUIP_DEF.itemCategory)));
            expect(u8(w.tableIndex, DEF.spends) !== 0, w.label).toBe(w.kind === 'thrown');
        }
        const want = Array.from({ length: SOTN_HAND_ITEM_COUNT }, (_, i) => i).filter(
            i => i !== 0 && CATEGORY_KIND.has(u8(i, SOTN_EQUIP_DEF.itemCategory)),
        );
        expect(SOTN_WEAPONS.map(w => w.tableIndex).sort((a, b) => a - b)).toEqual(want);
    });

    it('gives a motion to each weapon whose def names a move, and to no other', () => {
        for (const w of SOTN_WEAPONS) {
            const said = (how: string) => moves(w.tableIndex).filter(m => m.how === how).length;
            /* its two fields name one move, which a second press gives */
            const knife = w.tableIndex === COMBAT_KNIFE;
            const both = u8(w.tableIndex, DEF.roll) !== 0 && u8(w.tableIndex, DEF.roll) === u8(w.tableIndex, DEF.backForward);
            expect(both, w.label).toBe(knife);
            if (knife) continue;
            expect(said(SOTN_MOTIONS.roll), w.label).toBe(u8(w.tableIndex, DEF.roll) ? 1 : 0);
            expect(said(SOTN_MOTIONS.backForward), w.label).toBe(u8(w.tableIndex, DEF.backForward) ? 1 : 0);
        }
    });

    it('says a move costs MP when it does, and is harder than the plain cut only when it is', () => {
        for (const w of SOTN_WEAPONS)
            for (const m of moves(w.tableIndex)) {
                const field = m.how === SOTN_MOTIONS.roll ? DEF.roll : m.how === SOTN_MOTIONS.backForward ? DEF.backForward : undefined;
                if (field === undefined) continue;
                const move = u8(w.tableIndex, field);
                expect(u16(move, DEF.mp) > 0, `${w.label} ${m.how}`).toBe(m.costsMp === true);
                if (/harder/.test(m.does)) expect(s16(move, DEF.attack), w.label).toBeGreaterThan(s16(w.tableIndex, DEF.attack));
            }
    });

    it('pairs with a shield just what the disc pairs, each shield with a spell of its own that costs MP', () => {
        const shields = SOTN_WEAPONS.filter(w => w.kind === 'shield');
        const shieldBits = shields.reduce((bits, w) => bits | u32(w.tableIndex, DEF.comboSub), 0);
        const wakes = SOTN_WEAPONS.filter(w => (u32(w.tableIndex, DEF.comboMain) & shieldBits) !== 0);
        expect(wakes.map(w => [w.tableIndex, w.label]).sort()).toEqual(SOTN_SHIELD_PARTNERS.map(p => [p.tableIndex, p.label]).sort());
        expect([...SOTN_SHIELD_SPELLS.keys()].sort()).toEqual(shields.map(w => w.tableIndex).sort());
        const rows = Array.from({ length: LAST_SPELL - FIRST_SPELL }, (_, i) => FIRST_SPELL + i);
        const spells = shields.map(w => rows.find(i => (u32(i, DEF.comboSub) & u32(w.tableIndex, DEF.comboSub)) !== 0));
        expect(new Set(spells).size).toBe(shields.length);
        for (const s of spells) expect(s === undefined ? 0 : u16(s, DEF.mp)).toBeGreaterThan(0);
        /* the rest: a weapon that pairs with its own kind */
        const alone = SOTN_WEAPONS.filter(w => w.kind !== 'shield' && u32(w.tableIndex, DEF.comboSub) !== 0);
        expect(alone.map(w => w.label)).toEqual(['Heaven sword']);
        for (const w of alone) {
            const pair = rows.find(i => (u32(i, DEF.comboSub) & u32(w.tableIndex, DEF.comboSub)) !== 0);
            expect(pair === undefined ? 0 : u16(pair, DEF.mp)).toBeGreaterThan(0);
            expect(moves(w.tableIndex).find(m => m.how === SOTN_MOTIONS.both)?.costsMp, w.label).toBe(true);
        }
    });

    it('says which reach the whole screen, hold still, draw souls or leave gems, as the defs do', () => {
        const saying = (re: RegExp) => SOTN_WEAPONS.filter(w => re.test(SOTN_WEAPON_NOTES.get(w.tableIndex)?.note ?? '')).map(w => w.label);
        const having = (is: (id: number) => boolean) => SOTN_WEAPONS.filter(w => is(w.tableIndex)).map(w => w.label);
        expect(saying(/every enemy on the screen/)).toEqual(having(i => (u16(i, DEF.hitType) & 0x80) !== 0));
        /* the hitbox's hurting bit: a shield without it only blocks */
        const shieldThatHurts = (i: number) => SOTN_SHIELD_SPELLS.has(i) && (u16(i, DEF.hitType) & 2) !== 0;
        expect(saying(/Raised, it hurts/)).toEqual(having(shieldThatHurts));
        /* `stunFrames`, 60 a second */
        expect(saying(/stand still/)).toEqual(having(i => u16(i, DEF.stun) >= 60));
        expect(saying(/draws out a soul/)).toEqual(having(i => (u16(i, DEF.hitEffect) & 0x7f) === 2));
        expect(saying(/it’s a gem/)).toEqual(having(i => (u16(i, DEF.hitEffect) & 0x7f) === 5));
    });
});
