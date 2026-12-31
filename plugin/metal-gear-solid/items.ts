/*
 * What can be carried, by the game's own numbers for it (`$1100…` in the scripts, the save's list): facts read out of a
 * decompilation of the Japanese *Integral* and checked against the names the US disc's own scripts give (`pins.disc.test.ts`).
 */
export const MGS_WEAPONS = ['SOCOM', 'FA-MAS', 'Grenade', 'Nikita', 'Stinger', 'Claymore', 'C4', 'Stun grenade', 'Chaff grenade', 'PSG1'] as const;
export const MGS_ITEMS = [
    'Cigarettes', 'Scope', 'Cardboard box A', 'Cardboard box B', 'Cardboard box C', 'Night vision goggles', 'Thermal goggles', 'Gas mask',
    'Body armor', 'Ketchup', 'Stealth', 'Bandana', 'Camera', 'Ration', 'Medicine', 'Diazepam', 'PAL key', 'ID card', 'Time bomb', 'Mine detector',
    'MO disc', 'Rope', 'Handkerchief', 'Suppressor',
] as const;

/** Used up one by one, and still on the game's list at 0. In the order it keeps how many he can hold. */
export const MGS_USED_UP: readonly string[] = ['Ration', 'Medicine', 'Diazepam'];

/** What a box on the floor holds, by the game's number for the kind of box. */
const BOX = { weapon: 0, item: 1, bullets: 2, missiles: 3, ration: 4, medicine: 5, key: 6, small: 8 } as const;

export type MgsItemKind = 'weapons' | 'items' | 'ammo' | 'healing';
export interface MgsBoxed {
    readonly name: string;
    readonly kind: MgsItemKind;
}

/** Not known: a number the game has no name for here. */
export function mgsBoxed(box: number, id: number): MgsBoxed | undefined {
    const [weapon, item] = [MGS_WEAPONS[id], MGS_ITEMS[id]];
    switch (box) {
        case BOX.weapon: return weapon && { name: weapon, kind: 'weapons' };
        case BOX.bullets:
        case BOX.missiles: return weapon && { name: `${weapon} ammo`, kind: 'ammo' };
        case BOX.item:
        case BOX.key:
        case BOX.small: return item && { name: item, kind: 'items' };
        /* one file has another number in it, and says a ration all the same */
        case BOX.ration: return { name: 'Ration', kind: 'healing' };
        case BOX.medicine: return item && { name: item, kind: 'healing' };
        default: return undefined;
    }
}

/** `night_vision_goggles`: an item's id in the state and in the pack. */
export const mgsItemId = (name: string): string => name.toLowerCase().replaceAll(/[^a-z0-9]+/g, '_');
