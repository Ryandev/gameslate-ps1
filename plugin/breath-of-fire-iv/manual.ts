import type { Manual, ReferenceEntry, ReferenceSection } from '@mabelguide/sdk';
import { BOF4_FOES_REFERENCE, BOF4_NOT_ON_THE_TITLE } from './foe-notes.js';
import { BOF4_HOW_TO } from './how-to.js';
import { BOF4_BACKSTORY, BOF4_SO_FAR, BOF4_FACE, BOF4_WHO, type Bof4Told } from './manual-text.js';
import { BOF4_SIDE_SECTION } from './on-the-side.js';
import { BOF4_CALLOUTS, BOF4_SCREEN_ASSET } from './on-screen.js';
import { BOF4_MENUS_ID } from './places.js';
import { bof4Over, BOF4_STORY } from './story.js';

/* Ref read like the game's own manual. The words are in manual-text.ts; here is when each may be read. */
const [BEFORE, SO_FAR, WHO] = ['before', 'so_far', 'who'];
const entriesOf = (kind: string) => ({ id, title, text, from, then }: Bof4Told): ReferenceEntry[] => {
    const first = { id: `${kind}_${id}`, title, summary: text, ...(kind === WHO ? { icon: `${BOF4_FACE}${id}` } : {}), ...(from === undefined ? {} : { revealWhen: bof4Over(from) }) };
    if (!then) return [first];
    const later = bof4Over(then.from);
    /* on the title no mark is read, and one of them alone is there */
    return [
        { ...first, when: { any: [{ at: BOF4_MENUS_ID }, { not: later }] } },
        { ...first, id: `${kind}_${id}_later`, summary: then.text, revealWhen: later, when: { all: [BOF4_NOT_ON_THE_TITLE, later] } },
    ];
};

/** A chapter's part is told once its last step is over: the last chapter has none, for the game ends with it. */
const soFar: ReferenceEntry[] = BOF4_STORY.flatMap(({ id, title, steps }) => {
    const [text, last] = [BOF4_SO_FAR[id], steps.at(-1)];
    return text === undefined || !last ? [] : entriesOf('so_far')({ id, title, text, from: last.id.replace('step_', '') });
});

const section = (id: string, title: string, entries: ReferenceEntry[]): ReferenceSection => ({ id, title, defaultOpen: false, entries });
export const BOF4_MANUAL_SECTIONS: readonly ReferenceSection[] = [
    section(BEFORE, 'Before the game', BOF4_BACKSTORY.flatMap(entriesOf('before'))),
    section(SO_FAR, 'The story so far', soFar),
    section(WHO, 'Who is who', BOF4_WHO.flatMap(entriesOf('who'))),
];

export const BOF4_MANUAL: Manual = {
    sections: [
        { id: 'story', title: 'Story', kind: 'story', ref: BEFORE, soFar: SO_FAR },
        { id: 'people', title: 'People', kind: 'people', ref: WHO },
        { id: 'controls', title: 'How to play', kind: 'controls', ref: BOF4_HOW_TO.id },
        { id: 'on_screen', title: 'On screen', kind: 'onScreen', picture: BOF4_SCREEN_ASSET, callouts: BOF4_CALLOUTS },
        { id: 'enemies', title: 'Enemies', kind: 'bestiary', ref: BOF4_FOES_REFERENCE.id },
        { id: 'trips', title: 'Worth a trip', kind: 'items', ref: BOF4_SIDE_SECTION.id },
    ],
};
