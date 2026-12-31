import { describe, expect, it } from 'vitest';
import { type PsxDisc } from '../psx-iso.js';
import { FF7_ITEM } from './addresses.js';
import { Ff7Discs } from './assets.js';
import { withFf7Disc } from './player-disc.fixtures.js';
import { listFf7Fields, readFf7File } from './disc-files.js';
import { FF7_FIGHTS_FILE, readFf7Enemies } from './enemies.js';
import { readFf7Field } from './field-file.js';
import { readFf7FieldFinds, type Ff7FieldFinds } from './field-finds.js';
import { ff7PeopleOf, openFf7Script } from './field-script.js';
import { FF7_WEAPON_TRAITS, ff7SourcesOf, ff7WordsOf } from './item-guide.js';
import { ff7ItemPlaceOf } from './item-places.js';
import { FF7_CARRIED, FF7_FOUND, FF7_SHOP_GOODS, FF7_SHOP_LISTS } from './item-sources.js';
import { FF7_KERNEL_FILE, readFf7Kernel } from './kernel.js';
import { FF7_ITEMS } from './things.js';

/* What the cards in Items say of a thing (FF7-35), held to the player's own disc. */

const file = process.env.FF7_CD1_ROM;
const SWEEP_MS = 900_000;
const PREFIX = { items: 'item_', materia: 'materia_', key_items: 'key_' } as const;
/** The menu a script opens for a shop, and the one of the menus that is a shop: the list's number comes after it. */
const OPEN_MENU = 0x49;
const SHOP_MENU = 8;
/** The shops' lists on the disc: a kind, how many goods, then ten goods of a "materia?" and a number, four bytes each. */
const SHOPS = { file: 'MENU/SHOPMENU.MNU', at: 0x4714, bytes: 84, first: 4, good: 8 } as const;
/** In a kernel's record of a weapon (Final Fantasy Inside wiki, "Weapon data"). */
const WEAPON = { section: 5, bytes: 44, targets: 0, growth: 6, wearers: 14, slots: 28, slotCount: 8, oneRowOnly: 0x20 } as const;
const PILE_BANGER = 173;
/** The first of each run of weapons, and the bit of whoever may hold those: in the order of the party's numbers. */
const WEARERS = [[128, 0], [144, 2], [160, 1], [176, 4], [190, 3], [201, 8], [215, 5], [229, 6], [242, 7], [255, 10]] as const;

interface Field { readonly field: number; readonly script: Uint8Array; readonly finds: Ff7FieldFinds }

const withDisc = (use: (disc: PsxDisc) => void): void => withFf7Disc(file ?? '', use);
const fieldsOf = (disc: PsxDisc): Field[] => listFf7Fields(disc).filter(({ floor }) => !floor.name.startsWith('BLACKBG')).map(({ field, floor }) => {
    const { script } = readFf7Field(readFf7File(disc, floor));
    return { field, script, finds: readFf7FieldFinds(script) };
});

/** Every shop's list a field's people open, by the person. */
function listsOpened(bytes: Uint8Array): Map<number, Set<number>> {
    const script = openFf7Script(bytes);
    const lists = new Map<number, Set<number>>();
    for (const [person, scripts] of ff7PeopleOf(script).entries()) {
        for (const at of [...scripts].flatMap(([, orders]) => orders)) {
            if (script.bytes[at] !== OPEN_MENU || script.bytes[at + 2] !== SHOP_MENU) continue;
            lists.set(person, (lists.get(person) ?? new Set()).add(script.bytes[at + 3] ?? -1));
        }
    }
    return lists;
}

describe.skipIf(!file)('Final Fantasy VII: where things are from, on the disc', () => {
    it('FF7-35: each thing lies where its card says, and each shop opens the lists it is said to', { timeout: SWEEP_MS }, () => {
        withDisc(disc => {
            const fields = fieldsOf(disc);
            const found: Record<string, string[]> = {};
            for (const { field, finds } of fields) for (const { kind, thing, mark, person } of finds.finds) {
                if (thing) (found[`${PREFIX[kind]}${thing.id}`] ??= []).push(mark ? `find_f${field}_${mark.index}_${mark.bit}` : `find_f${field}_p${person}`);
            }
            expect(Object.keys(found).length).toBeGreaterThan(140);
            expect(FF7_FOUND).toEqual(found);
            const empty = fields.filter(({ field, finds }) => finds.finds.some(f => f.thing) && !ff7ItemPlaceOf(field)).map(f => f.field);
            expect(empty).toEqual([]);

            const shops = new Map<string, Set<number>>(fields.flatMap(({ field, script, finds }) => {
                const opened = new Set([...listsOpened(script).values()].flatMap(lists => [...lists]));
                return finds.shops.map(({ person }) => [`shop_f${field}_${person}`, opened] as const);
            }));
            expect(Object.keys(FF7_SHOP_LISTS).sort()).toEqual([...shops.keys()].sort());
            expect(Object.entries(FF7_SHOP_LISTS).filter(([pin, lists]) => lists.length === 0 || lists.some(list => !shops.get(pin)?.has(list)))).toEqual([]);
        });
    });

    it('FF7-35: each shop’s list has the goods the disc gives it', () => {
        withDisc(disc => {
            const entry = disc.findFile(SHOPS.file);
            if (!entry) throw new Error('no file of shops');
            const bytes = disc.readRange(entry.lba, entry.size);
            const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
            const goodsOf = (list: number): string[] => {
                const at = SHOPS.at + SHOPS.bytes * list;
                return Array.from({ length: view.getUint8(at + 2) }, (_, i) => {
                    const good = at + SHOPS.first + SHOPS.good * i;
                    return `${view.getUint32(good, true) === 1 ? 'materia_' : 'item_'}${view.getUint32(good + 4, true)}`;
                });
            };
            const lists = Object.keys(FF7_SHOP_GOODS).map(Number);
            expect(lists.length).toBeGreaterThan(50);
            expect(FF7_SHOP_GOODS).toEqual(Object.fromEntries(lists.map(list => [list, goodsOf(list)])));
        });
    });

    it('FF7-35: a thing that an enemy may give before its first place says so, and no other does', () => {
        withDisc(disc => {
            const kinds = readFf7Enemies(new Ff7Discs([disc]).file(FF7_FIGHTS_FILE));
            const carried = new Set(kinds.flatMap(k => [...k.drops, ...k.steals, ...k.morphs]).map(thing => `item_${thing}`));
            const known = new Set(FF7_ITEMS.map(i => i.id));
            expect(carried.size).toBeGreaterThan(100);
            expect([...carried].filter(id => !known.has(id))).toEqual([]);
            expect([...FF7_CARRIED].filter(id => !carried.has(id))).toEqual([]);
            const AFTER_MIDGAR = 385;
            const silent = FF7_ITEMS.map(i => i.id).filter(id => {
                const [first] = ff7SourcesOf(id);
                const words = ff7WordsOf(id);
                return carried.has(id) && first && first.from >= AFTER_MIDGAR && !words?.where && !words?.foe && !FF7_CARRIED.has(id);
            });
            /* sold in nearly every town: its card names no place */
            const everywhere = silent.filter(id => new Set(ff7SourcesOf(id).filter(s => s.how === 'sold').map(s => s.place)).size > 5);
            expect(silent).toEqual(everywhere);
            /* and what only an enemy has is had from one */
            const fromFoe = (id: string): boolean => {
                const words = ff7WordsOf(id);
                return words?.where === undefined ? words?.foe !== undefined : /to steal|^Morph/.test(words.where);
            };
            const onlyFoe = FF7_ITEMS.map(i => i.id).filter(id => id.startsWith('item_') && ff7SourcesOf(id).length === 0 && fromFoe(id));
            expect(onlyFoe.length).toBeGreaterThan(30);
            expect(onlyFoe.filter(id => !carried.has(id))).toEqual([]);
        });
    });

    it('FF7-35: a weapon is for whom, reaches as far and grows materia as its card says', () => {
        withDisc(disc => {
            const weapons = readFf7Kernel(new Ff7Discs([disc]).file(FF7_KERNEL_FILE))[WEAPON.section] ?? new Uint8Array();
            const view = new DataView(weapons.buffer, weapons.byteOffset, weapons.byteLength);
            const numbers = Array.from({ length: FF7_ITEM.armour - FF7_ITEM.weapons }, (_, i) => FF7_ITEM.weapons + i);
            const at = (number: number): number => WEAPON.bytes * (number - FF7_ITEM.weapons);
            const those = (test: (at: number) => boolean): number[] => numbers.filter(number => test(at(number)));
            const hasSlots = (a: number): boolean => Array.from({ length: WEAPON.slotCount }, (_, i) => view.getUint8(a + WEAPON.slots + i)).some(slot => slot !== 0);
            const growth = (a: number): number => view.getUint8(a + WEAPON.growth);
            const reach = those(a => (view.getUint8(a + WEAPON.targets) & WEAPON.oneRowOnly) === 0);
            /* the record has one more, whose own words in the game don't say it: its card claims nothing */
            expect(reach.filter(number => !FF7_WEAPON_TRAITS.far.some(n => n === number))).toEqual([PILE_BANGER]);
            expect(FF7_WEAPON_TRAITS.far.filter(number => !reach.includes(number))).toEqual([]);
            expect([...FF7_WEAPON_TRAITS.growsTwice]).toEqual(those(a => hasSlots(a) && growth(a) === 2));
            expect([...FF7_WEAPON_TRAITS.growsThrice]).toEqual(those(a => hasSlots(a) && growth(a) === 3));
            expect([...FF7_WEAPON_TRAITS.noMateria]).toEqual(those(a => !hasSlots(a)));
            expect([...FF7_WEAPON_TRAITS.noGrowth]).toEqual(those(a => hasSlots(a) && growth(a) === 0));
            const wrong = numbers.filter(number => {
                const wearer = WEARERS.filter(([first]) => first <= number).at(-1)?.[1] ?? 99;
                return (view.getUint16(at(number) + WEAPON.wearers, true) & (1 << wearer)) === 0;
            });
            expect(wrong).toEqual([]);
        });
    });
});
