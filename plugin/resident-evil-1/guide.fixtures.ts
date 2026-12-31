import type { GameState } from '@mabelguide/sdk';
import { RE1_BEEN, RE1_PLAYER, RE1_SAVED, RE1_STATUS } from './addresses.js';
import { seedRe1Console } from './console.fixtures.js';
import { RE1_ALL_GROUPS, type Re1EvidenceGroup } from './evidence.js';
import { RE1_ITEMS } from './items.js';
import type { Re1Sign, Re1StoryId } from './notes/shape.js';
import { RE1_CHAPTERS } from './notes/walkthrough.js';
import { readRe1Raw } from './raw.js';
import { re1RoomNamed } from './signs.js';
import { re1State } from './source.js';
import { re1ThingLabel, re1Waits, RE1_WITHIN_ANOTHER } from './things.js';

/* A moment of one of the four games, over the made-up console: each mark goes in the save the way the game writes it. */

export interface Moment {
    readonly story: Re1StoryId;
    readonly signs?: readonly Re1Sign[];
    /** What is carried, by its id, with how many of it. */
    readonly bag?: readonly (readonly [id: string, count: number])[];
    readonly isTitle?: boolean;
    /** Where the player stands: the main hall, unless said. */
    readonly room?: readonly [sheet: number, place: number];
}
export const numberOf = (id: string): number => {
    const number = [...RE1_ITEMS].find(([, item]) => item === id)?.[0];
    if (number === undefined) throw new Error(`no thing ${id}`);
    return number;
};

/** With every value the reader has, or with those of `tracked` alone. */
export function momentOf({ story, signs = [], bag = [], isTitle = false, room = [0, 6] }: Moment, tracked: ReadonlySet<Re1EvidenceGroup> = RE1_ALL_GROUPS): GameState {
    const psx = seedRe1Console();
    psx.player(RE1_PLAYER.who, 1, story.startsWith('jill') ? 1 : 0);
    psx.setStatus((story.endsWith('arrange') ? RE1_STATUS.arrange : 0) | (isTitle ? RE1_STATUS.demo : 0));
    psx.setRoom(...room);
    for (let slot = 0; slot < RE1_SAVED.jillsBag.slots; slot++) {
        const [id, count] = bag[slot] ?? [];
        psx.setSlot('bag', slot, id === undefined ? 0 : numberOf(id), count ?? 0);
    }
    for (let slot = 0; slot < RE1_SAVED.box.slots; slot++) psx.setSlot('box', slot, 0, 0);
    for (const row of ['locks', 'story', 'been'] as const) for (let i = 0; i < RE1_SAVED.marks[row].bits; i++) psx.mark(row, i, false);
    for (let i = 0; i < RE1_SAVED.marks.left.bits; i++) psx.mark('left', i);
    for (const sign of signs) {
        if (sign.kind === 'been') {
            const { sheet, place } = re1RoomNamed(sign.room);
            psx.mark('been', (RE1_BEEN.rooms[sheet] ?? 0) + place);
        } else if (sign.kind === 'pickups') psx.mark('left', sign.mark, false);
        else psx.mark(sign.kind === 'doors' ? 'locks' : 'story', sign.mark);
    }
    const raw = readRe1Raw(psx.memory);
    const state = raw && re1State(raw, 1, tracked);
    if (!state) throw new Error('the made-up console gives no state');
    return state;
}

const NAMED = [...RE1_ITEMS].filter(([item, id]) => !re1Waits(item, id)).map(([, id]) => re1ThingLabel(id));

const titles = RE1_CHAPTERS.flatMap(c => c.steps.map(s => s.title));
/** One step in the ordinary game and another in Arrange, never in play together. */
const sharedTitles = titles.filter((title, i) => titles.indexOf(title) !== i);
/** A step's title says them, and from that step on they are named (`steps.test.ts`, RE1-24). */
const NAMED_BY_THEIR_STEP = ['Gold Emblem', 'Battery'];
/** A paper's title says it, and it is named from that paper's room on (`reference.test.ts`, RE1-29). */
const NAMED_BY_A_PAPER = ['V-Jolt'];
/** What the catalogue names and may, for the checks that look for a name told too soon. */
export const RE1_NAMED_ANYWAY: readonly string[] = [...NAMED, ...RE1_WITHIN_ANOTHER, ...sharedTitles, ...NAMED_BY_THEIR_STEP, ...NAMED_BY_A_PAPER];
