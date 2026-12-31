import type { Catalogue, ReferenceSection } from '@mabelguide/sdk';
import { FFIV_HOW_TO } from './how-to.js';
import { ffivHappened } from './marks.js';
import { FFIV_SIDE_MISSIONS } from './side-trips.js';
import { FFIV_STEPS, ffivToldFrom, FFIV_WALKTHROUGH } from './story.js';

/* The guide's pages beside the story itself: its fights, and what can be missed. */

/** By the step they are in: who it is can tell, so a line has no name until it is opened. */
const fights: ReferenceSection = {
    id: 'story-fights',
    title: 'The story’s fights',
    intro: 'In the order you meet them, by what you are doing.',
    defaultOpen: false,
    entries: FFIV_STEPS.flatMap(step => (step.fights === undefined ? [] : [{
        id: `fight_${step.id}`, title: `Fight: ${step.title}`, summary: 'Who is there, and what to know.', ...ffivToldFrom(step), notes: step.fights.map(({ name, tip }) => `${name}. ${tip}`),
    }])),
};

const missable: ReferenceSection = {
    id: 'missable',
    title: 'What can be missed',
    intro: 'What is gone for good, and when.',
    defaultOpen: false,
    entries: [
        { id: 'missable_worn', title: 'What somebody wears who leaves', notes: ['People come and go in this story, and some take what they wear with them for good. Before you go on after a talk that sounds like the end of something, take off what you want to keep.'] },
        { id: 'missable_sword', title: 'The sword from the mountain', revealWhen: ffivHappened(0x0b), notes: ['It is called Legend. Don’t sell or throw it, even when it looks weak. Late in the story somebody makes the best sword but one out of it, and there is no other.'] },
        { id: 'missable_zot', title: 'The chests in the tower in the sky', revealWhen: ffivHappened(0x26), notes: ['There are six, and no way back once you are out.'] },
        { id: 'missable_babil', title: 'The chests in the tower under the ground', revealWhen: ffivHappened(0x07), notes: ['The Tower of Babil’s lower door shuts for good later on, when you come out of the last cave with a Crystal. Ice armor and weapons are in four small rooms off the stairs.'] },
        { id: 'missable_giant', title: 'The chests inside the giant', revealWhen: ffivHappened(0x47), notes: ['There are eight, and nobody goes in twice.'] },
        { id: 'missable_knife', title: 'What the friend’s wife gives', revealWhen: ffivHappened(0x1a), notes: ['It is the Knife, the strongest thing to throw. Missions has the way to it, under “An old friend”. Have it before you go up against what the last Crystals wake: after that it can’t be had any more.'] },
    ],
};

export const FFIV_GUIDE: Pick<Catalogue, 'missions' | 'missionSections' | 'walkthrough' | 'reference'> = {
    ...FFIV_SIDE_MISSIONS,
    walkthrough: FFIV_WALKTHROUGH,
    reference: [FFIV_HOW_TO, fights, missable],
};
