import type { Condition } from '@mabelguide/sdk';

/*
 * From which story number a place may be named. The app holds back every text with the name of a place
 * not visited, and many of the game's places share a name: standing in one of three Wall Markets, the
 * other two would hide every line about it. Read off the walkthrough (`FF7_STEP_SHOWN`): the number at
 * which its step comes next. A plain word ("House", "Lift") tells nothing, and has 1. Places of one name
 * share the lowest. `fields.disc.test.ts` holds all of it to the disc.
 */
const NAMED_FROM: readonly (readonly [first: number, last: number, story: number])[] = [
    [66, 66, 1025], [67, 67, 1], [68, 70, 1025], [71, 71, 1], [72, 76, 1025], [78, 78, 387], [79, 79, 566],
    [81, 81, 1025], [88, 89, 1], [90, 91, 1250], [101, 103, 1], [116, 143, 1], [144, 157, 48], [158, 160, 215],
    [161, 169, 105], [170, 173, 140], [174, 175, 1], [176, 177, 140], [178, 181, 1], [182, 190, 140], [191, 194, 167],
    [195, 195, 176], [196, 196, 1], [197, 197, 176], [198, 204, 1], [205, 205, 176], [206, 211, 191], [212, 213, 1],
    [214, 222, 176], [223, 225, 236], [226, 226, 320], [227, 231, 257], [232, 232, 1], [233, 269, 257], [270, 276, 335],
    [277, 278, 1], [279, 327, 335], [328, 334, 1], [335, 335, 335], [336, 339, 1], [340, 340, 335], [341, 342, 1],
    [343, 352, 385], [353, 358, 387], [359, 363, 400], [364, 369, 1], [370, 372, 400], [373, 375, 1], [376, 378, 400],
    [379, 381, 1], [382, 383, 400], [384, 385, 1], [386, 386, 400], [387, 389, 1], [390, 390, 400], [391, 391, 1],
    [392, 394, 400], [395, 395, 1], [396, 397, 400], [398, 399, 1], [400, 404, 400], [405, 409, 1120], [411, 416, 1010],
    [417, 427, 1120], [428, 431, 388], [432, 432, 1], [433, 435, 388], [436, 440, 409], [441, 444, 415], [445, 445, 1],
    [446, 446, 415], [447, 447, 1], [448, 449, 415], [450, 456, 422], [457, 457, 1], [458, 470, 422], [471, 471, 446],
    [472, 472, 1], [473, 476, 446], [477, 477, 1], [478, 482, 446], [483, 483, 422], [484, 486, 436], [487, 487, 1],
    [488, 493, 436], [494, 494, 1], [495, 495, 436], [496, 496, 1], [497, 510, 436], [511, 515, 1], [516, 518, 469],
    [519, 523, 1], [524, 534, 469], [535, 535, 1], [536, 538, 469], [539, 539, 1], [540, 545, 469], [546, 550, 502],
    [551, 552, 535], [553, 554, 1], [555, 557, 535], [558, 560, 1], [561, 562, 535], [563, 563, 1], [564, 566, 1308],
    [567, 568, 1], [569, 569, 1308], [570, 574, 1], [575, 575, 566], [576, 576, 1], [577, 582, 566], [583, 585, 1],
    [586, 590, 566], [591, 591, 1], [592, 599, 566], [600, 616, 604], [617, 619, 641], [620, 624, 566], [625, 649, 652],
    [650, 650, 1], [651, 665, 677], [666, 666, 1], [667, 677, 677], [678, 678, 1], [679, 681, 677], [682, 682, 1],
    [683, 683, 677], [684, 684, 1], [686, 711, 677], [712, 722, 1033], [723, 727, 1120], [728, 730, 1110], [731, 735, 1600],
    [736, 737, 105], [738, 739, 1600], [740, 741, 1603], [742, 742, 1], [744, 746, 1604], [747, 762, 677], [763, 768, 1604],
    [772, 772, 641], [773, 773, 1010], [774, 774, 535], [775, 775, 604], [777, 777, 1604], [778, 778, 105], [779, 779, 1600],
    [780, 780, 335], [781, 781, 48], [783, 786, 335],
];

/** The number a plain word has: it says nothing of where it is. */
export const TELLS_NOTHING = 1;

/**
 * Mystery House and the four materia caves: nothing in the story sends anyone there, so no number names them,
 * only this device having seen the player there (FF7-32).
 */
export const FF7_NAMED_ONCE_SEEN: ReadonlySet<number> = new Set([80, 82, 83, 84, 85]);

/** The World Map, on leaving Midgar. */
export const FF7_WORLD_NAMED: Condition = { counter: 'storyProgress', gte: 335 };

/** The story number a field may be named from; none for the makers' test rooms and scenes, and for `FF7_NAMED_ONCE_SEEN`. */
export const ff7NamedFrom = (field: number): number | undefined => NAMED_FROM.find(([first, last]) => first <= field && field <= last)?.[2];

/** For a field's location: the app takes it as reached once this holds. */
export function ff7ReachedWhen(field: number): { reachedWhen?: Condition } {
    const story = ff7NamedFrom(field);
    return story === undefined ? {} : { reachedWhen: { counter: 'storyProgress', gte: story } };
}
