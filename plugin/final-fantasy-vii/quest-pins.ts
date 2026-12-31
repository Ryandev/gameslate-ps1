import { guardNotNull, type Condition, type MapLandmark } from '@mabelguide/sdk';
import type { FieldPoint } from './field-file.js';
import { ff7PersonSpots } from './field-finds.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { FF7_QUEST_SPOTS, ff7QuestPinId } from './quest-spots.js';
import { atQuestPlace, FF7_SIDE_MISSIONS } from './side-missions.js';

/** The side quests that turn on someone in this field (FF7-44), each told when Missions tells it and gone once it can't be done. */
export function ff7QuestPins(field: number, script: Uint8Array, placeOf: (spot: FieldPoint) => [number, number, number]): MapLandmark[] {
    const here = Object.entries(FF7_QUEST_SPOTS)
        .flatMap(([id, { later, ...first }]) => [{ id, ...first, until: later?.from }, ...(later === undefined ? [] : [{ id, spot: 0, ...later }])])
        .filter(quest => quest.field === field);
    if (here.length === 0) return [];
    const spots = ff7PersonSpots(script);
    return here.map(({ id, person, spot = 0, ...times }) => {
        const at = spots[person]?.[spot];
        guardNotNull(at, () => `field ${field} has nobody where the side quest ${id} is`);
        const mission = FF7_SIDE_MISSIONS.missions.find(m => m.id === id.replaceAll('-', '_'));
        guardNotNull(mission, () => `Missions has no side quest ${id}`);
        const { title, detail, done, failed, revealWhen } = mission;
        /* until it may be told it isn't there at all: a mark with a question for a name says that something is, and nothing of use */
        const isHere = atQuestPlace(times);
        const away: Condition[] = [...(isHere === undefined ? [] : [{ not: isHere }]), ...(failed === undefined ? [] : [failed]), ...(revealWhen === undefined ? [] : [{ not: revealWhen }])];
        return {
            id: ff7QuestPinId(id),
            label: title,
            world: placeOf(at),
            kind: 'poi',
            category: PIN_CATEGORIES.side_quests,
            tint: 'orange',
            ...(detail === undefined ? {} : { context: detail }),
            collectedBy: done,
            ...(away.length === 0 ? {} : { hiddenWhen: { any: away } }),
            ...(revealWhen === undefined ? {} : { revealWhen, contextRevealWhen: revealWhen }),
        };
    });
}
