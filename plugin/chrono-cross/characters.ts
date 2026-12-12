/*
 * All 45 playable characters in Chrono Cross (`SLUS_010.41` String Table 1 at `0x8005783C`).
 * Slots 0..43 map 1-to-1 to `g_char_stats[0..43]` (`0x8006EBC8`) and bits 0..43 of
 * `g_recruited_mask` (`0x800719A0`). Lynx (#45) occupies Slot 0 during the body-swap arc with
 * `StatRec[0].model_id === 49`.
 */

export const LYNX_MODEL_ID = 49;
export const EMPTY_PARTY_SLOT = 0xff;

export interface CcCharacterSpec {
    readonly slot: number;
    readonly id: string;
    readonly name: string;
    readonly short: string;
    readonly innate: 'White' | 'Black' | 'Red' | 'Blue' | 'Yellow' | 'Green';
}

export const CC_CHARACTERS: readonly CcCharacterSpec[] = [
    { slot: 0, id: 'char_serge', name: 'Serge', short: 'Srg', innate: 'White' },
    { slot: 1, id: 'char_kid', name: 'Kid', short: 'Kid', innate: 'Red' },
    { slot: 2, id: 'char_guile', name: 'Guile', short: 'Gui', innate: 'Black' },
    { slot: 3, id: 'char_norris', name: 'Norris', short: 'Nor', innate: 'Yellow' },
    { slot: 4, id: 'char_nikki', name: 'Nikki', short: 'Nik', innate: 'Blue' },
    { slot: 5, id: 'char_viper', name: 'Viper', short: 'Vip', innate: 'Yellow' },
    { slot: 6, id: 'char_riddel', name: 'Riddel', short: 'Rid', innate: 'White' },
    { slot: 7, id: 'char_karsh', name: 'Karsh', short: 'Kar', innate: 'Green' },
    { slot: 8, id: 'char_zoah', name: 'Zoah', short: 'Zoa', innate: 'Yellow' },
    { slot: 9, id: 'char_marcy', name: 'Marcy', short: 'Mrc', innate: 'Blue' },
    { slot: 10, id: 'char_korcha', name: 'Korcha', short: 'Kor', innate: 'Blue' },
    { slot: 11, id: 'char_luccia', name: 'Luccia', short: 'Luc', innate: 'Black' },
    { slot: 12, id: 'char_poshul', name: 'Poshul', short: 'Pos', innate: 'Yellow' },
    { slot: 13, id: 'char_razzly', name: 'Razzly', short: 'Raz', innate: 'Green' },
    { slot: 14, id: 'char_zappa', name: 'Zappa', short: 'Zap', innate: 'Red' },
    { slot: 15, id: 'char_orcha', name: 'Orcha', short: 'Orc', innate: 'Red' },
    { slot: 16, id: 'char_radius', name: 'Radius', short: 'Rad', innate: 'Green' },
    { slot: 17, id: 'char_fargo', name: 'Fargo', short: 'Far', innate: 'Blue' },
    { slot: 18, id: 'char_macha', name: 'Macha', short: 'Mch', innate: 'Red' },
    { slot: 19, id: 'char_glenn', name: 'Glenn', short: 'Gln', innate: 'Green' },
    { slot: 20, id: 'char_leena', name: 'Leena', short: 'Lee', innate: 'Blue' },
    { slot: 21, id: 'char_miki', name: 'Miki', short: 'Mik', innate: 'Red' },
    { slot: 22, id: 'char_harle', name: 'Harle', short: 'Hrl', innate: 'Black' },
    { slot: 23, id: 'char_janice', name: 'Janice', short: 'Jan', innate: 'Red' },
    { slot: 24, id: 'char_draggy', name: 'Draggy', short: 'Drg', innate: 'Red' },
    { slot: 25, id: 'char_starky', name: 'Starky', short: 'Stk', innate: 'White' },
    { slot: 26, id: 'char_sprigg', name: 'Sprigg', short: 'Spr', innate: 'Green' },
    { slot: 27, id: 'char_mojo', name: 'Mojo', short: 'Moj', innate: 'Black' },
    { slot: 28, id: 'char_turnip', name: 'Turnip', short: 'Trn', innate: 'Green' },
    { slot: 29, id: 'char_neofio', name: 'NeoFio', short: 'Neo', innate: 'Green' },
    { slot: 30, id: 'char_greco', name: 'Greco', short: 'Grc', innate: 'Red' },
    { slot: 31, id: 'char_skelly', name: 'Skelly', short: 'Skl', innate: 'Black' },
    { slot: 32, id: 'char_funguy', name: 'Funguy', short: 'Fun', innate: 'Yellow' },
    { slot: 33, id: 'char_irenes', name: 'Irenes', short: 'Irn', innate: 'Blue' },
    { slot: 34, id: 'char_mel', name: 'Mel', short: 'Mel', innate: 'Yellow' },
    { slot: 35, id: 'char_leah', name: 'Leah', short: 'Lea', innate: 'Yellow' },
    { slot: 36, id: 'char_van', name: 'Van', short: 'Van', innate: 'Green' },
    { slot: 37, id: 'char_sneff', name: 'Sneff', short: 'Snf', innate: 'Yellow' },
    { slot: 38, id: 'char_steena', name: 'Steena', short: 'Stn', innate: 'White' },
    { slot: 39, id: 'char_doc', name: 'Doc', short: 'Doc', innate: 'White' },
    { slot: 40, id: 'char_grobyc', name: 'Grobyc', short: 'Grb', innate: 'Black' },
    { slot: 41, id: 'char_pierre', name: 'Pierre', short: 'Pie', innate: 'Blue' },
    { slot: 42, id: 'char_orlha', name: 'Orlha', short: 'Orl', innate: 'Blue' },
    { slot: 43, id: 'char_pip', name: 'Pip', short: 'Pip', innate: 'White' },
];

export const LYNX_SPEC = {
    id: 'char_lynx',
    name: 'Lynx',
    short: 'Lnx',
    innate: 'Black',
} as const;

export const INNATE_COLOR_BY_BIT: Readonly<Record<number, string>> = {
    0x04: 'Green',
    0x08: 'White',
    0x10: 'Black',
    0x20: 'Red',
    0x40: 'Yellow',
    0x80: 'Blue',
};

export function characterNameForSlot(slot: number, slot0ModelId: number): string {
    if (slot === 0 && slot0ModelId === LYNX_MODEL_ID) return LYNX_SPEC.name;
    return CC_CHARACTERS[slot]?.name ?? `Member ${slot}`;
}
