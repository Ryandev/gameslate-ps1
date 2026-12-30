import { guard, type AssetOutput, type CatalogueCounter, type CollectibleEntry, type CollectibleSet } from '@mabelguide/sdk';
import { FF9_ITEM_NAMES } from './names.js';
import { ff9ThingIcon } from './icons.js';
import { readFf9Name } from './text.js';
import { ff9ThingRow } from './things-table.js';
import { FF9_GEAR_KINDS } from './things.js';

/*
 * What there is to wear, who can, and what it teaches: read off the player's discs, never committed. The boot
 * program has the table of things, and one of the menu's own programs the abilities' names.
 */
export const FF9_GEAR_ASSET = 'equipment';
const GEAR_KEY = 'gear';
export const FF9_GEAR_COUNTER = 'gearHeld';
export const FF9_GEAR_COUNTERS: readonly CatalogueCounter[] = [{ id: FF9_GEAR_COUNTER, label: 'Gear and what it teaches' }];
export const FF9_GEAR_SET: CollectibleSet = {
    id: FF9_GEAR_ASSET,
    title: 'Gear and what it teaches',
    noun: 'piece of gear',
    counter: FF9_GEAR_COUNTER,
    localSource: { file: `notes/${FF9_GEAR_ASSET}.json`, key: GEAR_KEY },
    /* what a shop sells tells nothing of the story */
    namesSafe: true,
};

/** A bit each, the first person the highest of the eight. */
const WEARERS = [['Zidane', 11], ['Vivi', 10], ['Dagger', 9], ['Steiner', 8], ['Freya', 7], ['Quina', 6], ['Eiko', 5], ['Amarant', 4]] as const;
/** The names of what is learned, one after the other: those to use, then from the next whole word on those that work by themselves. */
export const FF9_ABILITY_NAMES = { program: 101, at: 0x6a51 } as const;
const [TO_USE, BY_THEMSELVES] = [191, 64];

export function readFf9Abilities(program: Uint8Array): readonly string[] {
    const names: string[] = [];
    let at: number = FF9_ABILITY_NAMES.at;
    const take = (count: number): void => {
        for (let i = 0; i < count; i++) {
            const name = readFf9Name(program, at);
            guard(name !== null, () => `ability ${names.length + 1} has no name where they are kept`);
            names.push(name);
            at = program.indexOf(0xff, at) + 1;
        }
    };
    take(TO_USE);
    while (program[at] === 0) at++;
    take(BY_THEMSELVES);
    return names;
}

export function ff9Gear(boot: Uint8Array, abilities: readonly string[]): CollectibleEntry[] {
    return FF9_GEAR_KINDS.flatMap(({ title, from, to }) =>
        FF9_ITEM_NAMES.slice(from, to).flatMap((name, i): CollectibleEntry[] => {
            const row = ff9ThingRow(boot, from + i);
            const wearers = WEARERS.filter(([, bit]) => (row.wearers >> bit) & 1).map(([who]) => who);
            const teaches = row.teaches.map(n => abilities[n - 1] ?? `Ability ${n}`);
            const id = `item_${from + i}`;
            /* what only a guest can wear teaches nobody anything */
            if (wearers.length === 0) return [];
            return [{ id, name, icon: ff9ThingIcon(from + i), locationName: title, collectedBy: { has: id }, ...(wearers.length < WEARERS.length ? { needs: wearers.map(who => [who]) } : {}), ...(teaches.length > 0 ? { reward: `Teaches ${teaches.join(', ')}` } : {}) }];
        }),
    );
}

export const ff9GearList = (boot: Uint8Array, abilities: Uint8Array): AssetOutput[] => [{ kind: 'notes', id: FF9_GEAR_ASSET, json: JSON.stringify({ [GEAR_KEY]: ff9Gear(boot, readFf9Abilities(abilities)) }) }];
