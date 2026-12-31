import { RE3_DETOURS } from './detours.js';
import { been, held, undone, type Re3Chapter, type Re3Sign } from './shape.js';
import { RE3_DOWNTOWN } from './walkthrough-downtown.js';
import { RE3_END } from './walkthrough-end.js';
import { RE3_TOWER } from './walkthrough-tower.js';
import { RE3_UPTOWN } from './walkthrough-uptown.js';

export const RE3_CHAPTERS: readonly Re3Chapter[] = [...RE3_UPTOWN, ...RE3_DOWNTOWN, ...RE3_TOWER, ...RE3_END, ...RE3_DETOURS];

/** What is picked up and used on the way, with no step of its own: a sign that comes only after it. */
export const RE3_USED_ON_THE_WAY: readonly (readonly [item: string, signs: readonly Re3Sign[]])[] = [
    ['medium-base', [been('401')]],
    ['vaccine-medium', [been('401')]],
    ['iron-pipe', [been('414')]],
    ['water-sample', [undone(35)]],
    /* the control room can be come to without it, so that room says nothing of it */
    ['facility-key', [held('coded-facility-key'), undone(34)]],
    ['lighter', [undone(3)]],
    ['mixed-oil', [been('300'), been('303'), been('304'), been('305')]],
    ['boutique-key', [undone(36)]],
    ['chronos-key', [undone(24)]],
    ['chronos-gear', [been('400')]],
    ...['amber-ball', 'obsidian-ball', 'crystal-ball'].map((ball): readonly [string, readonly Re3Sign[]] => [ball, [held('gold-gear', 'chronos-gear'), been('400')]]),
];
