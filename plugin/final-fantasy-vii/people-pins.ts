import type { Condition, MapLandmark } from '@mabelguide/sdk';
import type { FieldPoint } from './field-file.js';
import type { Ff7FieldPeople, Ff7When } from './field-people.js';
import { FF7_REST, ff7Marked, ff7ShopPin } from './find-pins.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { ff7FieldLocation } from './places.js';

/*
 * The people of a field with a name of their own, its save points and who lets the party rest, each where its script
 * stands them and only while it does (FF7-39).
 */
const RESTS = 'Gives everyone their HP and MP back.';
const SAVES = 'Saves the game for you.';

/** Whose window starts with words of a sentence where a name would be. */
const NO_NAME: ReadonlySet<string> = new Set(['580.11']);

export const ff7StandingPin = (field: number, person: number, at: number): string => `who_f${field}_${person}_${at}`;

function thereWhen({ from, to, not, bits }: Ff7When): Condition[] {
    const story = { ...(from === 0 ? {} : { gte: from }), ...(to === 0xffff ? {} : { lte: to }) };
    return [
        ...(Object.keys(story).length === 0 ? [] : [{ counter: 'storyProgress', ...story }]),
        ...not.map((n): Condition => ({ not: { counter: 'storyProgress', gte: n, lte: n } })),
        ...[...bits].map(([key, isSet]): Condition => {
            const [index = 0, bit = 0] = key.split('.').map(Number);
            const marked = ff7Marked({ index, bit });
            return isSet ? marked : { not: marked };
        }),
    ];
}

/** Hidden while none of the ways that put them here holds; nothing to ask where they always are. */
function hiddenUnless(when: readonly Ff7When[]): Pick<MapLandmark, 'hiddenWhen'> {
    const ways = when.map(thereWhen);
    return ways.some(way => way.length === 0) ? {} : { hiddenWhen: { not: { any: ways.map((all): Condition => ({ all })) } } };
}

/**
 * Someone's pin beside the others on their spot, for two there take each other's tap. A fight's pin stands for whoever it is with, whose own
 * name may tell the story; a side quest's does while it is there, and before and after it they have their own.
 */
function besides(pin: MapLandmark, onSpot: readonly MapLandmark[]): MapLandmark[] {
    if (onSpot.some(p => p.category === PIN_CATEGORIES.bosses)) return [];
    const quests = onSpot.filter(p => p.category === PIN_CATEGORIES.side_quests);
    if (quests.length === 0) return [pin];
    const gone = quests.flatMap(({ hiddenWhen }) => (hiddenWhen === undefined ? [] : [hiddenWhen]));
    /* one that is always there leaves them no time of their own */
    if (gone.length < quests.length) return [];
    return [{ ...pin, hiddenWhen: { any: [...(pin.hiddenWhen === undefined ? [] : [pin.hiddenWhen]), { not: { all: gone } }] } }];
}

/** A field's pins with its people's. A shop's keeper has a pin already, and what else is known of them goes on its card. */
export function withFf7People(field: number, pins: readonly MapLandmark[], people: Ff7FieldPeople, placeOf: (spot: FieldPoint) => [number, number, number]): MapLandmark[] {
    const { saves, rests } = people;
    const named = people.named.filter(({ person }) => !NO_NAME.has(`${field}.${person}`));
    const names = new Map(named.map(({ person, name }) => [person, name]));
    const [savers, healers] = [new Set(saves.map(p => p.person)), new Set(rests.map(p => p.person))];
    const does = (person: number): string => [...(healers.has(person) ? [RESTS] : []), ...(healers.has(person) && savers.has(person) ? [SAVES] : [])].join(' ');
    const everyone = [...new Map([...named, ...saves, ...rests].map(p => [p.person, p])).values()];
    const keepers = new Map(everyone.map(({ person }) => [ff7ShopPin(field, person), [names.has(person) ? `${names.get(person)}.` : '', does(person)].filter(s => s !== '').join(' ')]));
    const isKeeper = new Set(pins.map(pin => pin.id));
    const more = everyone.filter(({ person }) => !isKeeper.has(ff7ShopPin(field, person))).flatMap(({ person, stands }) => {
        const name = names.get(person);
        const look = name === undefined
            ? healers.has(person)
                ? { label: FF7_REST, kind: 'poi', category: PIN_CATEGORIES.rests, tint: 'blue' } as const
                : { label: 'Save point', kind: 'poi', category: PIN_CATEGORIES.saves, tint: 'blue' } as const
            /* the name waits until the player has been here */
            : { label: name, kind: 'npc', category: PIN_CATEGORIES.people, area: ff7FieldLocation(field) } as const;
        const context = does(person);
        return stands.map(({ spot, when }, at): MapLandmark => ({ id: ff7StandingPin(field, person, at), world: placeOf(spot), ...look, ...(context === '' ? {} : { context }), ...hiddenUnless(when) }));
    });
    return [...pins.map(pin => ({ ...pin, ...(keepers.get(pin.id) ? { context: keepers.get(pin.id) } : {}) })), ...more.flatMap(pin => besides(pin, pins.filter(p => p.world.join() === pin.world.join())))];
}
