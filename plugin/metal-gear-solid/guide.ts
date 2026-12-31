import type { Catalogue, Condition, ReferenceEntry, ReferenceSection, Walkthrough } from '@mabelguide/sdk';
import { textsNaming } from '../texts-naming.js';
import { MGS_ITEMS, MGS_WEAPONS, mgsItemId } from './items.js';
import { MGS_HOW_TO } from './notes/how-to.js';
import type { MgsStep, MgsThingNote } from './notes/shape.js';
import { MGS_ITEM_NOTES, MGS_WEAPON_NOTES } from './notes/things.js';
import { MGS_WALKTHROUGH } from './notes/walkthrough.js';
import { MGS_PLACES } from './places.js';
import { MGS_STEP_PINS } from './step-spots.js';
import { isMgsStepId, MGS_STEPS, mgsStepOver } from './steps.js';

/* The guide's words (`notes/`) as the app's pages: Missions, and what Reference has beside them. */

const indexOf = (id: string): number => MGS_STEPS.findIndex(step => step.id === id);

/** The player has come to step `at`: the last one before it that has to be done is over. */
function reached(at: number): { revealWhen?: Condition } {
    const before = MGS_STEPS.slice(0, at).filter(step => !step.optional).at(-1);
    return before === undefined ? {} : { revealWhen: mgsStepOver(before.id) };
}

/** Come to, or done out of turn already: what is still to come isn't told by its title. */
function open(step: MgsStep): { revealWhen?: Condition } {
    const { revealWhen } = reached(indexOf(step.id));
    return revealWhen === undefined ? {} : { revealWhen: { any: [revealWhen, mgsStepOver(step.id)] } };
}

const placeOf = ({ at }: MgsStep): string => (at === undefined ? '' : MGS_PLACES[at].name);

function textOf(step: MgsStep): string {
    const where = [placeOf(step), step.spot].filter(Boolean).join(', ');
    const lost = step.missable ? [`Can be lost: ${step.missable.what}, until ${step.missable.until}.`] : [];
    return [...(where === '' ? [] : [`${where}.`]), step.text, ...lost].join(' ');
}

function markOf({ id, at }: MgsStep): { locationId?: string; pinId?: string } {
    const pinId = isMgsStepId(id) ? MGS_STEP_PINS[id] : undefined;
    return { ...(at === undefined ? {} : { locationId: at }), ...(pinId === undefined ? {} : { pinId }) };
}

const walkthrough: Walkthrough = {
    chapters: MGS_WALKTHROUGH.map(({ id, title, steps }) => {
        const [first] = steps;
        return {
            id,
            title,
            ...(first ? reached(indexOf(first.id)) : {}),
            steps: steps.map(step => ({ id: step.id, title: step.title, text: textOf(step), ...markOf(step), ...open(step), done: mgsStepOver(step.id) })),
        };
    }),
};

/** Said of what hangs on the walls long before he has one. */
const ON_THE_WALLS = 'Camera';
const stepsNaming = textsNaming(MGS_STEPS.map(step => `${step.title} ${textOf(step)}`));
/** True in play, and unknown until the bag is read. */
const IN_PLAY: Condition = { flag: 'bagRead' };

/** From when a thing may be named: once the first step that names it has come, or once it is held. */
export function mgsNamedFrom(name: string): Condition {
    const [at] = stepsNaming(name);
    const isHeld: Condition = { has: mgsItemId(name) };
    return at === undefined ? isHeld : { any: [reached(at).revealWhen ?? IN_PLAY, isHeld] };
}

/**
 * Titles the sdk's check of the pages may find: a step's name says what it is for, or where, and opens with the very
 * step that lets the name be told; and one name holds another ("Stun grenade", "Tower B, roof", the cameras on the walls). That none is told
 * early is held by walking the story (MGS-33).
 */
export const MGS_NAMED_ANYWAY: readonly string[] = ['Camera', 'Nikita', 'Rope', 'Stinger', 'PAL key', 'Grenade', 'The Underground Passage', 'Fight: Communication Tower B'];

const howTo: ReferenceSection = {
    id: 'how_to_play',
    title: 'How to Play',
    pad: 'ps',
    defaultOpen: false,
    entries: MGS_HOW_TO.map(({ id, title, lines, rows }) => ({ id: `how_${id}`, title, ...(lines ? { notes: [...lines] } : {}), ...(rows ? { rows: rows.map(row => ({ ...row })) } : {}) })),
};

/** Each fight in a place of the base: when it is his to win, and how, without who it is. */
export const MGS_FIGHTS_HERE: readonly { readonly when: Condition; readonly tip: string }[] = MGS_STEPS.flatMap((step, at) => {
    const { revealWhen } = reached(at);
    return step.fight && step.at !== undefined && revealWhen ? [{ when: { all: [{ at: step.at }, revealWhen, { not: mgsStepOver(step.id) }] }, tip: step.fight.tip }] : [];
});
/** What Reference says to do once he is seen. */
export const MGS_WHEN_SEEN: readonly string[] = MGS_HOW_TO.find(({ id }) => id === 'seen')?.lines ?? [];

/** Who it is can tell, so a line names the place, and the name comes when the player opens it. */
const fights: ReferenceSection = {
    id: 'fights',
    title: 'Fights',
    intro: 'Each appears when you come to it, by where it is.',
    badge: '',
    defaultOpen: false,
    entries: MGS_STEPS.flatMap((step, at): ReferenceEntry[] =>
        step.fight
            ? [{ id: `fight_${step.id}`, title: `Fight: ${placeOf(step) || 'the last one'}`, summary: 'Who is there, and how to win.', ...reached(at), notes: [`${step.fight.name}. ${step.fight.tip}`] }]
            : [],
    ),
};

/** Named with the first step that names it, or in the bag already. */
function thingEntry(name: string, { does, where }: MgsThingNote): ReferenceEntry {
    return { id: `thing_${mgsItemId(name)}`, title: name === ON_THE_WALLS ? 'Digital camera' : name, revealWhen: name === ON_THE_WALLS ? { has: mgsItemId(name) } : mgsNamedFrom(name), notes: [does, ...(where === undefined ? [] : [where])] };
}

const things: ReferenceSection = {
    id: 'things',
    title: 'Weapons and items',
    intro: 'Each appears once the story has come to it, or when you have it.',
    badge: '',
    defaultOpen: false,
    entries: [...MGS_WEAPONS.map(name => thingEntry(name, MGS_WEAPON_NOTES[name])), ...MGS_ITEMS.map(name => thingEntry(name, MGS_ITEM_NOTES[name]))],
};

export const MGS_GUIDE: Pick<Catalogue, 'missions' | 'walkthrough' | 'reference'> = { missions: [], walkthrough, reference: [howTo, fights, things] };
