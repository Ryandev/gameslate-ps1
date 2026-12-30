import type { CatalogueCounter, CollectibleSet, Condition } from '@mabelguide/sdk';
import { SUIKODEN_JOINED } from './addresses.js';
import { SUIKODEN_PEOPLE, SUIKODEN_STARS } from './names.js';
import { SUIKODEN_JOINED_SET, SUIKODEN_MET_SET } from './places.js';

/*
 * The 108 Stars of Destiny: who has joined, by the game's own mark. Somebody the player hasn't had with them has no
 * name here yet, for who joins, and that they do, is the story. Who can join now and who will be missed waits for
 * the scripts' own conditions (README).
 */
export const SUIKODEN_STARS_COUNTER: CatalogueCounter = { id: 'stars', label: 'Stars of Destiny', max: SUIKODEN_STARS };

const bit = (set: string, index: number, mask: number): Condition => ({ bit: { set, index, mask } });

export const SUIKODEN_STARS_SET: CollectibleSet = {
    id: 'stars_of_destiny',
    title: 'Stars of Destiny',
    noun: 'Star of Destiny',
    counter: SUIKODEN_STARS_COUNTER.id,
    entries: SUIKODEN_PEOPLE.slice(0, SUIKODEN_STARS).map((name, who) => ({
        id: `star_${who}`,
        name,
        collectedBy: { all: [bit(SUIKODEN_JOINED_SET, who, SUIKODEN_JOINED.here), { not: bit(SUIKODEN_JOINED_SET, who, SUIKODEN_JOINED.gone) }] },
        revealWhen: bit(SUIKODEN_MET_SET, who, 1),
    })),
};

/**
 * Stars whose names are ordinary words here, or on a thing whose name is shown only while it is held: "Max HP", the
 * castle's "Window Setting"s, a letter that names who wrote it. None says that somebody joins.
 */
export const SUIKODEN_NAMED_ANYWAY: readonly string[] = ['Max', 'Window', 'Mathiu'];
