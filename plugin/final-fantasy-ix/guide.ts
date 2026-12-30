import type { Catalogue, Condition, ReferenceSection, Walkthrough } from '@mabelguide/sdk';
import { FF9_HOW_TO } from './how-to.js';
import { FF9_WORLD_ID, ff9FieldLocation, ff9WayInPinId } from './places.js';
import { FF9_SIDE_MISSIONS } from './side-quests.js';
import { FF9_CHAPTERS, FF9_STEPS, type Ff9Step } from './steps.js';

/* The guide's words as the app's pages, and what the story's count says of them. */

/**
 * True in play. On the title screen the count isn't known, and neither is any step. In an `any` of one, so that
 * the sdk's `playAsNext`, which makes conditions true one by one, leaves a count already read alone.
 */
const STORY_READ: Condition = { any: [{ counter: 'storyProgress', gte: 0 }] };
const isPast = (until: number): Condition => ({ counter: 'storyProgress', gte: until });

/** `not` keeps a step that isn't over "not tracked" too: `all` alone would call it not done. */
const doneOf = ({ until }: Ff9Step): Condition => ({ any: [{ all: [STORY_READ, isPast(until)] }, { not: STORY_READ }] });

const textOf = ({ text, lostAfter }: Ff9Step): string => (lostAfter === undefined ? text : `${text} Do it all now: ${lostAfter}.`);

const walkthrough: Walkthrough = {
    chapters: FF9_CHAPTERS.map(({ id, title, steps }) => ({
        id, title,
        steps: steps.map(step => ({
            id: step.id, title: step.title, text: textOf(step), done: doneOf(step),
            locationId: step.place === 'world' ? FF9_WORLD_ID : ff9FieldLocation(step.place),
            /* the app marks a way in only for a step that names a pin, though that pin is on the World Map */
            ...(step.way === undefined ? {} : { pinId: ff9WayInPinId(step.way) }),
        })),
    })),
};

/** The story's fights, by the step they are in: who it is can tell, so a line has no name until it is opened. */
const fights: ReferenceSection = {
    id: 'story-fights',
    title: 'The story’s fights',
    intro: 'In the order you meet them, by what you are doing.',
    defaultOpen: false,
    entries: FF9_STEPS.flatMap(({ id, title, fight }, at) => {
        if (fight === undefined) return [];
        const before = FF9_STEPS[at - 1];
        return [{ id: `fight_${id}`, title: `Fight: ${title}`, summary: 'Who is there, and what to know.', ...(before ? { revealWhen: isPast(before.until) } : {}), notes: [`${fight.name}. ${fight.tip}`] }];
    }),
};

export const FF9_GUIDE: Pick<Catalogue, 'missions' | 'missionSections' | 'walkthrough' | 'reference'> = {
    ...FF9_SIDE_MISSIONS,
    walkthrough,
    reference: [FF9_HOW_TO, fights],
};
