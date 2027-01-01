import { guardNotNull, type Condition, type MapLandmark } from '@mabelguide/sdk';
import { FF7_BOSS_FIGHTS, FF7_MARSH_FIGHT, ff7BossPinId, type Ff7BossFight } from './boss-fights.js';
import { ff7Marked } from './find-pins.js';
import type { FieldPoint } from './field-file.js';
import { ff7PersonSpots } from './field-finds.js';
import { ff7StepDone, ff7StepFight, ff7StepMayBeReached, ff7StepReached } from './guide.js';
import { COLLECTIONS } from './notes/collections.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { ff7FieldLocation } from './places.js';
import { ff7SideLost, ff7SideStatus } from './side-missions.js';
import { fromStory } from './story.js';

/** What the guide says of a fight, from when it may be told, and when it is over. */
export interface Ff7BossTold {
    readonly tip: string;
    readonly from: Condition | undefined;
    /** From when it has a mark at all: as `from`, but it stays when the player walks away. */
    readonly markedFrom: Condition | undefined;
    /** None where nothing in the save shows it. */
    readonly over: Condition | undefined;
    /** When it is gone for somebody who never had it. */
    readonly missed: Condition | undefined;
}

type Told = Pick<Ff7BossFight, 'id' | 'label' | 'step' | 'quest' | 'tip' | 'over' | 'next' | 'mark' | 'gone'>;

/** Past it, and never fought: one that was won stays, as beaten. */
function missedOf({ mark, gone }: Pick<Ff7BossFight, 'mark' | 'gone'>): Condition | undefined {
    if (gone === undefined) return undefined;
    const past = typeof gone === 'number' ? fromStory(gone) : ff7Marked(gone);
    return mark === undefined ? past : { all: [past, { not: ff7Marked(mark) }] };
}

function overOf({ step, over, next, mark, gone }: Pick<Ff7BossFight, 'step' | 'over' | 'next' | 'mark' | 'gone'>): Condition | undefined {
    if (mark !== undefined) return ff7Marked(mark);
    if (over !== undefined) return fromStory(over);
    if (next !== undefined) return { at: ff7FieldLocation(next) };
    return step === undefined || gone !== undefined ? undefined : ff7StepDone(step);
}

export function ff7BossTold({ id, step, quest, tip, ...ends }: Omit<Told, 'label'>): Ff7BossTold {
    const [entry] = COLLECTIONS.flatMap(list => list.entries).filter(e => e.id === quest);
    const status = quest === undefined ? null : ff7SideStatus(quest);
    const how = tip ?? (step === undefined ? entry?.how : ff7StepFight(step)?.tip);
    guardNotNull(how, () => `nothing says how to win the fight ${id}`);
    return { tip: how, from: step === undefined ? status?.revealWhen : ff7StepReached(step), markedFrom: step === undefined ? status?.revealWhen : ff7StepMayBeReached(step), over: overOf({ step, ...ends }) ?? status?.done, missed: missedOf(ends) ?? (quest === undefined ? undefined : ff7SideLost(quest)) };
}

function pinOf(fight: Told, world: MapLandmark['world']): MapLandmark {
    const { tip, from, markedFrom, over, missed } = ff7BossTold(fight);
    /* a mark with no name would still tell that a boss waits there, so there is none until it may be told */
    const notYet: Condition[] = markedFrom === undefined ? [] : [{ not: over === undefined ? markedFrom : { any: [markedFrom, over] } }];
    const away = [...notYet, ...(missed === undefined ? [] : [missed])];
    const [only] = away;
    return {
        id: ff7BossPinId(fight.id),
        label: fight.label,
        world,
        kind: 'poi',
        category: PIN_CATEGORIES.bosses,
        tint: 'red',
        context: tip,
        ...(over === undefined ? {} : { collectedBy: over }),
        ...(only === undefined ? {} : { hiddenWhen: away.length === 1 ? only : { any: away } }),
        ...(from === undefined ? {} : { revealWhen: from, contextRevealWhen: from }),
    };
}

/** The World Map's one fight with a ground of its own. None where the map has no marsh. */
export const ff7MarshPins = (marsh: { readonly x: number; readonly z: number } | null): MapLandmark[] => (marsh === null ? [] : [pinOf(FF7_MARSH_FIGHT, [Math.round(marsh.x), 0, 0 - Math.round(marsh.z)])]);

/** The pins of the fights in this field: the name and how to win once the player has come to that point of the story. */
export function ff7BossPins(field: number, script: Uint8Array, placeOf: (spot: FieldPoint) => [number, number, number]): MapLandmark[] {
    const here = FF7_BOSS_FIGHTS.filter(fight => fight.field === field);
    if (here.length === 0) return [];
    const spots = ff7PersonSpots(script);
    return here.map(fight => {
        const spot = spots[fight.person]?.[fight.spot ?? 0];
        guardNotNull(spot, () => `field ${field} has nobody where the fight ${fight.id} is`);
        return pinOf(fight, placeOf(spot));
    });
}
