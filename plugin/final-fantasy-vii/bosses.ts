import { guardNotNull, type Condition, type MapLandmark } from '@mabelguide/sdk';
import { FF7_BOSS_FIGHTS, ff7BossPinId, type Ff7BossFight } from './boss-fights.js';
import type { FieldPoint } from './field-file.js';
import { ff7PersonSpots } from './field-finds.js';
import { ff7StepDone, ff7StepFight, ff7StepReached } from './guide.js';
import { COLLECTIONS } from './notes/collections.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { ff7SideStatus } from './side-missions.js';

/** What the guide says of a fight, from when it may be told, and when it is over. */
export interface Ff7BossTold {
    readonly tip: string;
    readonly from: Condition | undefined;
    /** None where nothing in the save shows it. */
    readonly over: Condition | undefined;
}

export function ff7BossTold({ id, step, quest, tip, over }: Ff7BossFight): Ff7BossTold {
    const [entry] = COLLECTIONS.flatMap(list => list.entries).filter(e => e.id === quest);
    const status = quest === undefined ? null : ff7SideStatus(quest);
    const how = tip ?? (step === undefined ? entry?.how : ff7StepFight(step)?.tip);
    guardNotNull(how, () => `nothing says how to win the fight ${id}`);
    const done = over === undefined ? (step === undefined ? status?.done : ff7StepDone(step)) : { counter: 'storyProgress', gte: over };
    return { tip: how, from: step === undefined ? status?.revealWhen : ff7StepReached(step), over: done };
}

/** The pins of the fights in this field: the name and how to win once the player has come to that point of the story. */
export function ff7BossPins(field: number, script: Uint8Array, placeOf: (spot: FieldPoint) => [number, number, number]): MapLandmark[] {
    const here = FF7_BOSS_FIGHTS.filter(fight => fight.field === field);
    if (here.length === 0) return [];
    const spots = ff7PersonSpots(script);
    return here.map(fight => {
        const spot = spots[fight.person]?.[fight.spot ?? 0];
        guardNotNull(spot, () => `field ${field} has nobody where the fight ${fight.id} is`);
        const { tip, from, over } = ff7BossTold(fight);
        return {
            id: ff7BossPinId(fight.id),
            label: fight.label,
            world: placeOf(spot),
            kind: 'poi',
            category: PIN_CATEGORIES.bosses,
            tint: 'red',
            context: tip,
            ...(over === undefined ? {} : { collectedBy: over }),
            ...(from === undefined ? {} : { revealWhen: from, contextRevealWhen: from }),
        };
    });
}
