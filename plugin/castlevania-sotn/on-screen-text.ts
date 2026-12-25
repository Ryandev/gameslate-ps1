/*
 * What the game draws over play, for Ref's On Screen section (SOTN-82), in our own words. The code
 * that draws each, in sotn-decomp: `DrawHud` and `DrawHudSubweapon` (`dra/5F60C.c`),
 * `BottomCornerText` (`st/popup.h`), the enemy's name and the hit's number and what switches them on
 * (`st/collision.h`), and Alucard's own numbers, words and level up (`EntityNumberMovesToHpMeter`,
 * `EntityGuardText`, `EntityLevelUpAnimation`, `dra`). No relic is named: the section is always shown.
 */

/** The game's screen, in its own pixels: the picture's too (`on-screen.ts`). */
export const SOTN_SCREEN = { width: 256, height: 240 } as const;

export interface SotnOnScreen {
    readonly id: string;
    /** 40 characters at most (gameslate#564) */
    readonly label: string;
    readonly text: string;
    /** where it is on the screen, in the game's pixels; none when the picture doesn't show it */
    readonly px?: readonly [number, number];
}

export const SOTN_ON_SCREEN: readonly SotnOnScreen[] = [
    { id: 'life', label: 'Life', px: [18, 36], text: 'The big number in the ring. At nothing you die. It counts up or down to its new value, and changes colour when it’s full and again when a quarter or less is left.' },
    { id: 'magic', label: 'Magic', px: [76, 30], text: 'The blue bar, glowing when it’s full. It creeps back up by itself. A weapon’s own move, a spell or another shape takes some of it.' },
    { id: 'hearts', label: 'Hearts', px: [50, 38], text: 'What your sub-weapon costs to throw, not your life. The number flickers green while you have enough for a throw. Candles and enemies drop more.' },
    { id: 'sub_weapon', label: 'Sub-weapon', px: [98, 33], text: 'The one you hold: D-pad up and an attack button throws it. The circle is empty until you pick one up.' },
    { id: 'item_name', label: 'What you picked up', px: [48, 215], text: 'The name of an item, or how much gold, in a blue box at the lower left. It stays about five seconds, or until another name takes its place.' },
    { id: 'enemy_name', label: 'The enemy’s name', px: [206, 215], text: 'In a green box at the lower right, the first time you hit each one. It takes a relic: until you’ve found it, no name shows.' },
    { id: 'hit_number', label: 'Your hit', px: [182, 116], text: 'How much a hit took, over the enemy. Another relic shows it. Playing as Alucard, nothing on the screen says how much life an enemy or a boss has left.' },
    { id: 'own_number', label: 'What happened to you', text: 'A number flies from Alucard to the ring: red for life lost, blue for a hit that did nothing, green for life won back. Words under him name what else a hit did, such as poison or a curse.' },
    { id: 'level_up', label: 'Level up', text: 'Appears over Alucard when he gains a level, or more hearts or life to hold. The menu has the numbers.' },
    { id: 'area_name', label: 'Where you are', text: 'An area’s name crosses the screen the first time you walk in.' },
];

/** The picture's callouts, each with its place from 0 to 1, for the manual's `onScreen` part. */
export const SOTN_CALLOUTS = SOTN_ON_SCREEN.flatMap(s =>
    s.px ? [{ label: s.label, text: s.text, at: [s.px[0] / SOTN_SCREEN.width, s.px[1] / SOTN_SCREEN.height] as const }] : [],
);
