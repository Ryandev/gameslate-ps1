import { guard, type Condition } from '@mabelguide/sdk';
import { bof4MarkSet } from './marks.js';
import { BOF4_PLACES } from './places.js';
import { BOF4_STEPS } from './story.js';

/*
 * When a map can first be entered, as a turn among the story's steps: what is told of an enemy names the first of its places,
 * for a later one may be a secret. By the map and not by the place: the story comes back to some places, and only then opens the rest of them.
 */

/** Places no step sends the player to, passed on the way to a step's own, in the order they come in: the World Map's own marks
 * hold them (turns.disc.test.ts). A place's turn is when its maps can be entered, not when its mark shows. The hills near Mt. Yogy
 * aren't here: they can be passed by, and nothing tells when. */
export const BOF4_ON_THE_WAY: Readonly<Record<string, readonly string[]>> = {
    sluice: ['kurok'], jars: ['near-wharf'], search_fort: ['astana-first'], chief_wanted: ['near-shyde'], king: ['ahm-fen'], ice_peak: ['ice-peak'],
    night_plains: ['near-chek'], wagons: ['mt-giga'], sailors: ['near-shikk'], pabpab: ['near-lyp', 'jungle'], flats: ['near-pabpab'],
    fu: ['shan-river'], rare_thing: ['en-jhou'], chickens: ['river'], highway: ['near-hut', 'mukto'], emperors_tomb: ['near-tomb'], ruined_town: ['astana-later'],
};
/** Maps of a place that open at another step than the first which sends the player there: passed on the way sooner, or shut until the story is back. */
export const BOF4_OPEN_AT: Readonly<Record<string, string>> = {
    D064: 'chief_wanted', D131: 'chief_wanted', E035: 'camp', D147: 'mountain_god', D106: 'fort_again', D058: 'fort_again', M050: 'chedo', M051: 'chedo', D135: 'chedo',
};

const stepAt = (id: string): number => {
    const turn = BOF4_STEPS.findIndex(s => s.id === `step_${id}`);
    guard(turn >= 0, () => `no step ${id}`);
    return turn;
};
function turnsByMap(): Map<string, number> {
    const onTheWay = new Map(Object.entries(BOF4_ON_THE_WAY).flatMap(([step, places]) => places.map((place, nth) => [place, stepAt(step) - 1 + (nth + 1) / (places.length + 1)] as const)));
    const turns = new Map<string, number>();
    for (const { id, files } of BOF4_PLACES) {
        const own = BOF4_STEPS.findIndex(s => s.at === id);
        const turn = onTheWay.get(id) ?? (own < 0 || id === BOF4_ROAD ? undefined : own);
        for (const file of files) if (turn !== undefined) turns.set(file, turn);
    }
    for (const [file, step] of Object.entries(BOF4_OPEN_AT)) turns.set(file, stepAt(step));
    return turns;
}
/** The clearings beside the road lie in every part of the world: they say nothing of when one is there. */
export const BOF4_ROAD = 'road';
let turns: Map<string, number> | undefined;
/** The turn a map can first be entered at, or undefined when the disc doesn't tell. */
export const bof4TurnOf = (file: string): number | undefined => (turns ??= turnsByMap()).get(file);
/** That the story has been on a map: the step it is first entered in, or passed before the end of, is over. Undefined when the disc doesn't tell. */
export function bof4BeenOn(file: string): Condition | undefined {
    const turn = bof4TurnOf(file);
    const step = turn === undefined ? undefined : BOF4_STEPS[Math.ceil(turn)];
    return step && bof4MarkSet(step.mark);
}
