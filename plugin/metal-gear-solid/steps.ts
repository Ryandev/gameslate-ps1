import { guard, type Condition } from '@mabelguide/sdk';
import { mgsItemId } from './items.js';
import { MGS_GEAR_BACK, MGS_KEY, MGS_KEY_COLD, MGS_KEY_HOT, MGS_POWER_OFF, MGS_STORY } from './marks.js';
import type { MgsStep } from './notes/shape.js';
import { MGS_WALKTHROUGH } from './notes/walkthrough.js';
import type { MgsPlaceId } from './places.js';
import { mgsMark } from './world/there.js';

/*
 * When each step of the walkthrough is over. The game counts how far the story is, scene by scene, and never back, so
 * most steps end at one number of it, and every later number shows them over too. Each number is the one the disc's
 * scripts set as the step's own work ends (`guide.disc.test.ts` finds them there). What lies between two numbers goes
 * by the thing itself or by a mark of the game's.
 */
interface StepOver {
    /** From this number of the story on. */
    readonly story: number;
    /** Or already, for this. */
    readonly or?: Condition;
    /** The story goes on without it from that number, and then it was passed by, not done. */
    readonly isLeft?: true;
}

const has = (name: string): Condition => ({ has: mgsItemId(name) });
const at = (...places: readonly MgsPlaceId[]): Condition => ({ any: places.map(place => ({ at: place })) });
const story = (gte: number): Condition => ({ counter: MGS_STORY, gte });
const key = (is: number): Condition => ({ counter: MGS_KEY, gte: is, lte: is });

export const MGS_STEP_OVER = {
    step_dock: { story: 9 },
    /* without one, the room where the guards come in has another */
    step_socom: { story: 28, or: has('SOCOM'), isLeft: true },
    step_inside: { story: 19, or: at('tank_hangar', 'holding_cells', 'armory') },
    step_chief: { story: 21 },
    step_guards: { story: 31 },
    step_c4: { story: 37, or: has('C4') },
    step_wall: { story: 37 },
    step_ocelot: { story: 39 },
    step_fa_mas: { story: 58, or: has('FA-MAS'), isLeft: true },
    step_call: { story: 58 },
    step_door: { story: 64 },
    step_canyon: { story: 65 },
    step_tank: { story: 68 },
    step_nikita: { story: 70, or: { any: [has('Nikita'), mgsMark(MGS_POWER_OFF, false)] } },
    step_power: { story: 70, or: mgsMark(MGS_POWER_OFF, false) },
    step_corridor: { story: 70 },
    step_lab: { story: 76 },
    step_ninja: { story: 78 },
    step_meryl: { story: 112 },
    step_commander: { story: 120 },
    step_mantis: { story: 133 },
    step_bookcase: { story: 138 },
    step_caves: { story: 143 },
    step_mines: { story: 148 },
    step_psg1: { story: 151, or: has('PSG1') },
    step_wolf: { story: 151 },
    step_tower_door: { story: 153 },
    step_torture: { story: 158 },
    step_cell: { story: 163 },
    step_gear: { story: 170, or: mgsMark(MGS_GEAR_BACK, false) },
    step_bomb: { story: 170, or: { all: [mgsMark(MGS_GEAR_BACK, false), { not: has('Time bomb') }] } },
    step_return: { story: 170 },
    step_rope: { story: 178, or: has('Rope') },
    step_stairs: { story: 174 },
    step_dish: { story: 176 },
    step_wall_down: { story: 180, or: at('walkway') },
    step_stinger: { story: 182, or: has('Stinger') },
    step_second_roof: { story: 185 },
    step_hind: { story: 188 },
    step_lift: { story: 195 },
    step_out: { story: 197, or: at('snowfield') },
    step_wolf_again: { story: 198 },
    step_furnace_door: { story: 206, or: at('blast_furnace', 'cargo_lift') },
    step_furnace: { story: 206 },
    step_cargo: { story: 207 },
    step_second_lift: { story: 210 },
    step_raven: { story: 212 },
    step_north: { story: 221 },
    step_climb: { story: 236 },
    step_key: { story: 238 },
    step_key_plain: { story: 239 },
    step_key_chill: { story: 241, or: { all: [story(239), key(MGS_KEY_COLD)] } },
    step_key_cold: { story: 241 },
    step_key_heat: { story: 247, or: { all: [story(241), key(MGS_KEY_HOT)] } },
    step_key_hot: { story: 247 },
    step_gas: { story: 251 },
    step_follow: { story: 255 },
    step_rex: { story: 258 },
    step_liquid: { story: 278 },
    step_escape: { story: 286 },
} as const satisfies Readonly<Record<string, StepOver>>;

export type MgsStepId = keyof typeof MGS_STEP_OVER;
export const isMgsStepId = (id: string): id is MgsStepId => id in MGS_STEP_OVER;

export const MGS_STEPS: readonly MgsStep[] = MGS_WALKTHROUGH.flatMap(chapter => chapter.steps);

/*
 * While he is held in the Medical Room the game takes all he has, and at the end it takes his weapons for good, so what
 * he had then can't be told: a step that was for one of them stays as over rather than losing its tick.
 */
const STRIPPED: Condition = { any: [{ all: [{ counter: MGS_STORY, gte: MGS_STEP_OVER.step_tower_door.story, lte: MGS_STEP_OVER.step_gear.story - 1 }, { not: mgsMark(MGS_GEAR_BACK, false) }] }, story(MGS_STEP_OVER.step_rex.story)] };

/** That a step is over. On the title nothing is counted, so it is neither over nor not. */
export function mgsStepOver(id: string): Condition {
    guard(isMgsStepId(id), () => `${id} has no sign that it is over`);
    const over: StepOver = MGS_STEP_OVER[id];
    if (over.isLeft && over.or) return { any: [over.or, STRIPPED] };
    return over.or === undefined ? story(over.story) : { any: [story(over.story), over.or] };
}

/**
 * That the story has been through a place, for a device that wasn't there to see it: by the number alone, for a thing in
 * the bag can come from elsewhere. None for a place that no step is at.
 */
export function mgsReachedWhen(place: MgsPlaceId): Condition | undefined {
    const [first] = MGS_STEPS.filter(step => step.at === place).flatMap(({ id }) => (isMgsStepId(id) ? [MGS_STEP_OVER[id].story] : [])).sort((a, b) => a - b);
    return first === undefined ? undefined : story(first);
}
