import type { Catalogue, Condition, ReferenceSection, Walkthrough } from '@mabelguide/sdk';
import { FF8_HOW_TO } from './how-to.js';
import { FF8_MANUAL } from './manual.js';
import { ff8FieldLocation } from './places.js';
import { ff8StepPinId } from './quest-marks.js';
import { FF8_SIDE_MISSIONS } from './side-quests.js';
import { FF8_ALWAYS } from './things.js';
import { FF8_CHAPTERS, FF8_STEPS, type Ff8Step } from './steps.js';
import { FF8_WORLD_CONDITIONS, ff8WorldUntil } from './world-ways.js';

/* The guide's words as the app's pages, and what the story's count says of them. */

/** What many lines here ask, written once. */
const conditions: Catalogue['conditions'] = { yes: FF8_ALWAYS, ...FF8_WORLD_CONDITIONS };
/** Where the count isn't read, a step is neither done nor not. */
const isPast = (until: number): Condition => ({ counter: 'story', gte: until });

const pinOf = (step: Ff8Step): { pinId?: string } => { const pinId = ff8StepPinId(step); return pinId === undefined ? {} : { pinId }; };

const walkthrough: Walkthrough = {
    chapters: FF8_CHAPTERS.map(({ id, title, steps }) => ({
        id, title,
        steps: steps.map(step => ({
            id: step.id, title: step.title, text: step.text, done: isPast(step.until),
            locationId: step.place === 'world' ? ff8WorldUntil(step.until) : ff8FieldLocation(step.place),
            /* on the World Map the app marks the way in to that place instead */
            ...pinOf(step),
        })),
    })),
};

/** The story's fights, by the step they are in: who it is can tell, so a line has no name until it is opened. */
const fights: ReferenceSection = {
    id: 'story-fights',
    title: 'The story’s fights',
    intro: 'In the order you meet them, by what you are doing.',
    defaultOpen: false,
    entries: FF8_STEPS.flatMap(({ id, title, fight }, at) => {
        if (fight === undefined) return [];
        const before = FF8_STEPS[at - 1];
        return [{ id: `fight_${id}`, title: `Fight: ${title}`, summary: 'Who is there, and what to know.', ...(before ? { revealWhen: isPast(before.until) } : {}), notes: [`${fight.name}. ${fight.tip}`] }];
    }),
};

export const FF8_GUIDE: Pick<Catalogue, 'conditions' | 'missions' | 'missionSections' | 'walkthrough' | 'reference'> = {
    conditions,
    ...FF8_SIDE_MISSIONS,
    walkthrough,
    reference: [FF8_HOW_TO, ...FF8_MANUAL, fights],
};
