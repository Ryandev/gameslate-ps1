/*
 * What the game draws over play, for Ref's On screen page (SOTN-82), in our own words. The code
 * that draws each, in sotn-decomp: `DrawHud` and `DrawHudSubweapon` (`dra/5F60C.c`),
 * `BottomCornerText` (`st/popup.h`), the enemy's name and the hit's number and what switches them on
 * (`st/collision.h`), and Alucard's own numbers, words and level up (`EntityNumberMovesToHpMeter`,
 * `EntityGuardText`, `EntityLevelUpAnimation`, `dra`). No relic is named: the page is always shown.
 */

/** The game's screen, in its own pixels: the picture's too (`on-screen.ts`). */
export const SOTN_SCREEN = { width: 256, height: 240 } as const;

export interface SotnOnScreen {
    readonly id: string;
    /** 40 characters at most (mabelguide#564) */
    readonly label: string;
    readonly text: string;
    /** where its number goes, in the game's pixels: beside the thing, never over its words or digits;
     * none when the picture doesn't show it */
    readonly px?: readonly [number, number];
}

export const SOTN_ON_SCREEN: readonly SotnOnScreen[] = [
    { id: 'life', label: 'Life', px: [6, 22], text: 'The big number in the ring. At nothing you die. It counts up or down to its new value, and changes colour when it’s full and again when a quarter or less is left.' },
    { id: 'magic', label: 'Magic', px: [82, 23], text: 'The blue bar, glowing when it’s full. It creeps back up by itself. A weapon’s own move, a spell or another shape takes some of it.' },
    { id: 'hearts', label: 'Hearts', px: [48, 47], text: 'What your sub-weapon costs to throw, not your life. The number flickers green while you have enough for a throw. Candles and enemies drop more.' },
    { id: 'sub_weapon', label: 'Sub-weapon', px: [109, 25], text: 'The one you hold: D-pad up and an attack button throws it. The circle is empty until you pick one up.' },
    { id: 'item_name', label: 'What you picked up', px: [7, 207], text: 'The name of an item, or how much gold, in a blue box at the lower left. It stays about five seconds, or until another name takes its place.' },
    { id: 'enemy_name', label: 'The enemy’s name', px: [246, 207], text: 'In a green box at the lower right, the first time you hit each one. It takes a relic: until you’ve found it, no name shows.' },
    { id: 'hit_number', label: 'Your hit', px: [198, 116], text: 'How much a hit took, over the enemy. Another relic shows it. Playing as Alucard, nothing on the screen says how much life an enemy or a boss has left.' },
    { id: 'own_number', label: 'What happened to you', text: 'A number flies from Alucard to the ring: red for life lost, blue for a hit that did nothing, green for life won back. Words under him name what else a hit did, such as poison or a curse.' },
    { id: 'level_up', label: 'Level up', text: 'Appears over Alucard when he gains a level, or more hearts or life to hold. The menu has the numbers.' },
    { id: 'area_name', label: 'Where you are', text: 'An area’s name crosses the screen the first time you walk in.' },
    { id: 'whose', label: 'Whose display this is', text: 'What the game draws over play once you’re Alucard. In the first fight Richter has bars instead: his life at the left, Dracula’s at the right.' },
];

/** The page's callouts: each with its place on the picture from 0 to 1, or none, and then listed below it. */
export const SOTN_CALLOUTS = SOTN_ON_SCREEN.map(({ label, text, px }): { label: string; text: string; at?: [number, number] } =>
    px ? { label, text, at: [px[0] / SOTN_SCREEN.width, px[1] / SOTN_SCREEN.height] } : { label, text },
);
