import type { Condition, Manual, ReferenceEntry, ReferenceSection } from '@mabelguide/sdk';
import { ff7StepReached } from './guide.js';
import { ff7FaceIcon } from './icons.js';
import { COMMANDS, LIMITS, MAGIC, type MoveGroup } from './notes/moves.js';
import { BACKSTORY, PEOPLE, STORY, type StoryPart } from './notes/story.js';
import { FF7_CALLOUTS, FF7_SCREEN_ICON } from './on-screen.js';
import { FF7_PERSON_NAMED } from './things.js';

/*
 * The Ref page read like the game's own manual (FF7-41): the words are in `notes/`, and here is when each may be read. A part of
 * the story, and whoever it is about, waits for the step of the walkthrough by which the game has told it.
 */
export const FF7_ENEMY_LIST = 'enemies';

const waits = (when: Condition | undefined): Pick<ReferenceEntry, 'revealWhen'> => (when === undefined ? {} : { revealWhen: when });
const after = (step: string | undefined): Pick<ReferenceEntry, 'revealWhen'> => (step === undefined ? {} : waits(ff7StepReached(step)));

const storyEntry = ({ id, title, text, after: step }: StoryPart): ReferenceEntry => ({ id: `story_${id}`, title, summary: text, ...after(step) });

/** Cloud and Barret are there from the first scene. */
const LAST_OF_THE_FIRST = 1;

const people: ReferenceEntry[] = PEOPLE.map(({ id, name, text, after: step, face }) => ({
    id: `who_${id}`,
    title: name,
    summary: text,
    ...(face === undefined ? {} : { icon: ff7FaceIcon(face) }),
    ...(step === undefined && face !== undefined && face > LAST_OF_THE_FIRST ? waits(FF7_PERSON_NAMED[face]) : after(step)),
}));

const moveEntry = ({ id, title, text, moves, who }: MoveGroup): ReferenceEntry => ({
    id: `move_${id}`,
    title,
    ...(text === undefined ? {} : { summary: text }),
    rows: moves.map(([label, detail]) => ({ label, detail })),
    ...(who === undefined ? {} : { icon: ff7FaceIcon(who), ...waits(FF7_PERSON_NAMED[who]) }),
});

const section = (id: string, title: string, entries: ReferenceEntry[], intro?: string): ReferenceSection => ({ id, title, defaultOpen: false, ...(intro === undefined ? {} : { intro }), entries });

/** What the Manual adds to the guide's own lists. */
export const FF7_MANUAL_REFERENCE: ReferenceSection[] = [
    section('backstory', 'Before the game', BACKSTORY.map(storyEntry)),
    section('story-so-far', 'The story so far', STORY.map(storyEntry)),
    section('people', 'Who is who', people),
    section('magic', 'Magic and commands', [...MAGIC, ...COMMANDS].map(moveEntry), 'A spell stands under the materia that teaches it, in the order it comes as the materia grows.'),
    section('limits', 'Limit breaks', LIMITS.map(moveEntry), 'Everyone has their own, and most have seven. The bar fills up as they are hurt.'),
];

/** The pages, in the order of the bar. */
export const FF7_MANUAL: Manual = {
    sections: [
        { id: 'story', title: 'Story', kind: 'story', ref: 'backstory', soFar: 'story-so-far' },
        { id: 'people', title: 'People', kind: 'people', ref: 'people' },
        { id: 'controls', title: 'How to play', kind: 'controls', ref: 'how_to_play' },
        { id: 'on_screen', title: 'On screen', kind: 'onScreen', picture: FF7_SCREEN_ICON, callouts: FF7_CALLOUTS },
        { id: 'enemies', title: 'Enemies', kind: 'bestiary', ref: FF7_ENEMY_LIST },
        { id: 'fights', title: 'Story fights', kind: 'items', ref: 'story-fights' },
        { id: 'magic', title: 'Magic', kind: 'items', ref: 'magic' },
        /* a page of people, for that is whose they are, and a list of things greys whatever isn't ticked */
        { id: 'limits', title: 'Limits', kind: 'people', ref: 'limits' },
        { id: 'last_limits', title: 'Last limits', kind: 'items', ref: 'last-limits' },
        { id: 'summons', title: 'Summons', kind: 'items', ref: 'summons' },
        { id: 'enemy_skills', title: 'Enemy skills', kind: 'items', ref: 'enemy-skills' },
        { id: 'side_quests', title: 'Side quests', kind: 'items', ref: 'side-quests' },
        { id: 'chocobos', title: 'Chocobos', kind: 'items', ref: 'chocobo-breeding' },
        { id: 'extra_fights', title: 'Extra fights', kind: 'items', ref: 'optional-bosses' },
        { id: 'weapons', title: 'Best weapons', kind: 'items', ref: 'best-weapons' },
        { id: 'missable', title: 'Easy to miss', kind: 'items', ref: 'small-missables' },
    ],
};
