import type { Condition } from '@mabelguide/sdk';
import { ff8CameOutAndFell as cameOutAndFell, ff8Joined, ff8MarkOf } from './side-quests.js';

/*
 * The fights with a mark on the Map: which one it is and in which field, from when it may be told, and what says it
 * is won. Where in the field comes off the player's disc. `guide.disc.test.ts` holds each to its own field's scripts.
 */
export interface Ff8Boss {
    /** On its pin, and never changes once released. */
    readonly id: string;
    /** In plain words: no name that would tell before the fight who somebody is. */
    readonly label: string;
    readonly field: number;
    readonly fight: number;
    /** The enemies whose cards it opens, by the discs' number, the one to look at first; none where a name would tell. */
    readonly foes: readonly number[];
    /** Whoever else is in it, whose cards it doesn't open: a name that would tell, or a part of somebody. Nobody who is met by chance too. */
    readonly also?: readonly number[];
    /** The story's count from which the player is on the way to it: the end of the step before. */
    readonly since: number;
    readonly beaten?: Condition;
    /** From this count nobody is there any more, won or not. */
    readonly gone?: number;
    /** What to know, where no card can say it. */
    readonly tip?: string;
    /** The field of the other one of its colour: they have to fall one after the other. */
    readonly twin?: number;
}
const wonBy = (gte: number): Condition => ({ counter: 'story', gte });
const mark = (variable: number, bit: number): Condition => ff8MarkOf({ variable, bit });

const STORY: readonly Ff8Boss[] = [
    { id: 'ifrit', label: 'Ifrit', field: 130, fight: 94, foes: [61], since: 20, beaten: wonBy(30) },
    { id: 'anacondaur', label: 'Anacondaur', field: 322, fight: 20, foes: [14], since: 80, beaten: wonBy(95) },
    { id: 'tower', label: 'Biggs, Wedge and Elvoret', field: 314, fight: 29, foes: [74, 73, 91], since: 95, beaten: wonBy(122) },
    /* nothing in the save says whether it was beaten or left behind */
    { id: 'machine', label: 'X-ATM092', field: 308, fight: 26, foes: [92], since: 122, gone: 135 },
    { id: 'granaldo', label: 'Granaldo and Raldo', field: 219, fight: 62, foes: [95, 96], since: 155, beaten: wonBy(175) },
    { id: 'president', label: 'The president', field: 925, fight: 104, foes: [], also: [75, 34], since: 255, beaten: wonBy(265), tip: 'Two fights, one after the other. The second one is undead: a Phoenix Down or two, an X-Potion or an Elixir ends it.' },
    { id: 'iguions', label: 'Two Iguions', field: 767, fight: 147, foes: [93], since: 384, beaten: wonBy(387) },
    { id: 'parade', label: 'The guard, then the sorceress', field: 768, fight: 195, foes: [], also: [85, 88], since: 390, beaten: wonBy(392), tip: 'Squall fights the guard alone, and there is no rest in between. For the second, put Reflect on yourselves, and again when she takes it away. Keep a Guardian Force ready to take the blow.' },
    { id: 'prison_cell', label: 'Biggs and Wedge', field: 800, fight: 151, foes: [135, 134], since: 420, beaten: wonBy(430) },
    { id: 'prison_yard', label: 'Elite Soldier and two GIM52A', field: 808, fight: 161, foes: [72, 1], since: 436, beaten: wonBy(442) },
    { id: 'base_gate', label: 'BGH251F2', field: 776, fight: 164, foes: [101], since: 470, beaten: wonBy(480) },
    { id: 'oilboyles', label: 'Two Oilboyles', field: 205, fight: 79, foes: [99], since: 522, beaten: wonBy(542) },
    { id: 'master', label: 'The Garden’s master', field: 189, fight: 63, foes: [], also: [77, 68, 80, 81], since: 570, beaten: wonBy(610), tip: 'Break the shell open with plain blows, and hit an orb that has gone red, or strong magic follows. Once it is open, draw Leviathan: it is a Guardian Force. Wind hurts him.' },
    { id: 'fh_gate', label: 'BGH251F2', field: 629, fight: 194, foes: [102], since: 641, beaten: wonBy(650) },
    { id: 'balamb', label: 'The captain, then two at once', field: 109, fight: 84, foes: [], also: [120, 119], since: 750, beaten: wonBy(760), tip: 'Two fights, one after the other. Thunder heals the captain, so use none; blind him and most of his blows miss. In the second a Guardian Force can be drawn from the other one, whom wind heals.' },
    { id: 'gg_master', label: 'Seifer', field: 715, fight: 119, foes: [86], since: 892, beaten: wonBy(895) },
    { id: 'auditorium', label: 'Seifer, then Edea', field: 688, fight: 120, foes: [100, 87], since: 895, beaten: wonBy(900) },
    { id: 'film', label: 'Ruby Dragon', field: 950, fight: 812, foes: [52], since: 1200, beaten: wonBy(1225) },
    { id: 'abadon', label: 'Abadon', field: 514, fight: 216, foes: [103, 104], since: 1650, beaten: wonBy(1725) },
    { id: 'pandora_pair', label: 'Fujin and Raijin', field: 378, fight: 810, foes: [136, 137], since: 3800, beaten: wonBy(3802) },
    { id: 'pandora_machine', label: 'Mobile Type 8', field: 369, fight: 794, foes: [105], also: [106, 107], since: 3800, beaten: wonBy(3810) },
    { id: 'pandora_top', label: 'Seifer', field: 352, fight: 795, foes: [128], since: 3810, beaten: wonBy(3855) },
    { id: 'adel', label: 'Adel', field: 350, fight: 796, foes: [112], since: 3855, beaten: wonBy(4000) },
    { id: 'before_last', label: 'The sorceresses', field: 976, fight: 813, foes: [115], also: [116, 117], since: 4000, beaten: wonBy(4005) },
];

/** The red ship's eight, two by two. The bit is set as one falls, and taken away when the one after it isn't its twin. */
const propagator = (field: number, fight: number, enemy: number, bit: number, twin: number): Ff8Boss =>
    ({ id: `propagator_${field}`, label: 'Propagator', field, fight, foes: [enemy], since: 2562, beaten: mark(446, bit), twin });
const RED_SHIP: readonly Ff8Boss[] = [
    propagator(823, 819, 98, 0x01, 832), propagator(832, 816, 98, 0x80, 823), propagator(840, 815, 97, 0x02, 838), propagator(838, 815, 97, 0x20, 840),
    propagator(842, 85, 111, 0x04, 844), propagator(844, 85, 111, 0x08, 842), propagator(836, 814, 89, 0x10, 829), propagator(829, 817, 89, 0x40, 836),
];

const [HALL, INSIDE] = [4020, 4050];
const CASTLE: readonly Ff8Boss[] = [
    { id: 'sphinxaur', label: 'Sphinxaur', field: 570, fight: 363, foes: [11], since: HALL, beaten: mark(372, 0x01) },
    { id: 'krysta', label: 'Krysta', field: 586, fight: 372, foes: [38], since: INSIDE, beaten: mark(372, 0x02) },
    { id: 'catoblepas', label: 'Catoblepas', field: 587, fight: 410, foes: [133], since: INSIDE, beaten: mark(372, 0x04) },
    { id: 'tri_point', label: 'Tri-Point', field: 592, fight: 377, foes: [30], since: INSIDE, beaten: mark(372, 0x08) },
    { id: 'trauma', label: 'Trauma', field: 557, fight: 431, foes: [109], since: INSIDE, beaten: cameOutAndFell(mark(375, 0x08), mark(372, 0x10)) },
    { id: 'gargantua', label: 'Vysage, then Gargantua', field: 560, fight: 436, foes: [94, 54], since: INSIDE, beaten: mark(372, 0x20) },
    { id: 'red_giant', label: 'Red Giant', field: 572, fight: 441, foes: [130], since: INSIDE, beaten: cameOutAndFell(mark(373, 0x08), mark(372, 0x40)) },
    { id: 'tiamat', label: 'Tiamat', field: 564, fight: 483, foes: [132], since: INSIDE, beaten: mark(372, 0x80) },
    { id: 'omega_weapon', label: 'Omega Weapon', field: 593, fight: 462, foes: [114], since: INSIDE, beaten: mark(374, 0x80) },
    /* nothing comes after it */
    { id: 'ultimecia', label: 'Ultimecia', field: 573, fight: 511, foes: [121], also: [124, 125, 126], since: INSIDE },
];

const [TOMB_OPEN, SAILING, FLYING] = [351, 750, 3167];
const OPTIONAL: readonly Ff8Boss[] = [
    { id: 'sacred', label: 'Sacred', field: 788, fight: 189, foes: [63], since: TOMB_OPEN, beaten: ff8Joined('Brothers') },
    { id: 'brothers', label: 'Minotaur and Sacred', field: 791, fight: 190, foes: [62, 63], since: TOMB_OPEN, beaten: ff8Joined('Brothers') },
    { id: 'odin', label: 'Odin', field: 277, fight: 317, foes: [70], since: SAILING, beaten: mark(358, 0x20) },
    { id: 'cerberus', label: 'Cerberus', field: 685, fight: 118, foes: [65], since: 892, beaten: ff8Joined('Cerberus') },
    { id: 'bahamut', label: 'Two Ruby Dragons, then Bahamut', field: 846, fight: 326, foes: [67, 52], since: FLYING, beaten: ff8Joined('Bahamut') },
    { id: 'ultima_weapon', label: 'Ultima Weapon', field: 299, fight: 354, foes: [90], since: FLYING, beaten: mark(605, 0x20) },
];

export const FF8_BOSSES: readonly Ff8Boss[] = [...STORY, ...RED_SHIP, ...CASTLE, ...OPTIONAL];
/** Everybody one of those fights is with, by the discs' number. */
export const ff8In = ({ foes, also = [] }: Ff8Boss): readonly number[] => [...foes, ...also];
export const FF8_BOSS_FOES: ReadonlySet<number> = new Set(FF8_BOSSES.flatMap(ff8In));
