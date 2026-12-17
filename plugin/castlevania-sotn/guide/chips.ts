import type { CatalogueChip, Condition } from '@gameslate/sdk';
import { walkthrough } from './walkthrough.js';

/*
 * A chip per chapter, offered while the player is in one of its zones and the chapter's last
 * step isn't done: it asks the AI the question that chapter's players ask, scoped to where they
 * stand. Label and prompt name only places and what the chapter title already names; a chapter
 * of the second castle's chip waits for it like the chapter (SPOILERS-26). Our own words.
 */

interface ChapterChip {
    chapter: string;
    /** the zones it's offered in: the chapter's own and the ones its steps send the player to */
    zones: readonly string[];
    label: string;
    prompt: string;
}

const atAny = (zones: readonly string[]): Condition => ({ any: zones.map(at => ({ at })) });

/** The chapter's last tracked step: done, the chapter is behind the player. */
export function chapterDone(chapterId: string): Condition {
    const chapter = walkthrough.chapters.find(c => c.id === chapterId);
    if (!chapter) throw new Error(`no walkthrough chapter ${chapterId}`);
    const last = chapter.steps.filter(s => s.done).at(-1)?.done;
    if (!last) throw new Error(`walkthrough chapter ${chapterId} has no tracked step`);
    return last;
}

/** The chapters with no chip: the prologue plays before any choice, and the optional finds
 * span the castle, where the castle-wide chips serve. */
export const CHAPTERS_WITHOUT_CHIP: ReadonlySet<string> = new Set([
    'prologue',
    'first_castle_finds',
    'second_castle_finds',
]);

/** The story chapter before this one: its last step done, this chapter has begun. */
function previousStoryChapter(chapterId: string): string {
    const story = walkthrough.chapters.filter(c => c.id === 'prologue' || !CHAPTERS_WITHOUT_CHIP.has(c.id));
    const at = story.findIndex(c => c.id === chapterId);
    const previous = story[at - 1];
    if (at < 1 || !previous) throw new Error(`no story chapter before ${chapterId}`);
    return previous.id;
}

function chapterChip(c: ChapterChip): CatalogueChip {
    const chapter = walkthrough.chapters.find(ch => ch.id === c.chapter);
    const reveal = chapter?.revealWhen;
    return {
        id: `sotn_chapter_${c.chapter}`,
        label: c.label,
        prompt: c.prompt,
        /* open: begun (the chapter before it done) and not yet done */
        when: {
            all: [
                atAny(c.zones),
                chapterDone(previousStoryChapter(c.chapter)),
                { not: chapterDone(c.chapter) },
                { not: { flag: 'isRichter' } },
            ],
        },
        ...(reveal ? { revealWhen: reveal } : {}),
    };
}

const CHAPTER_CHIPS: ChapterChip[] = [
    { chapter: 'entrance_and_laboratory', zones: ['castle-entrance', 'alchemy-laboratory'], label: 'Entrance and lab: what next?', prompt: 'I am playing Castlevania: Symphony of the Night, currently in {location}, working through the Castle Entrance and Alchemy Laboratory. What is left here before I move on? Name nothing I haven’t seen yet.' },
    { chapter: 'gallery_and_outer_wall', zones: ['marble-gallery', 'outer-wall'], label: 'Gallery and Outer Wall: what next?', prompt: 'I am playing Castlevania: Symphony of the Night, currently in {location}, working my way through the gallery and the Outer Wall. Which way do I go and what do I pick up? Name nothing I haven’t seen yet.' },
    { chapter: 'long_library', zones: ['long-library', 'outer-wall'], label: 'Long Library: what next?', prompt: 'I am playing Castlevania: Symphony of the Night, currently in {location}, in the Long Library. What should I buy or find, and where does it lead? Name nothing I haven’t seen yet.' },
    { chapter: 'chapel_and_keep', zones: ['alchemy-laboratory', 'royal-chapel', 'castle-keep'], label: 'Chapel to Keep: what next?', prompt: 'I am playing Castlevania: Symphony of the Night, currently in {location}, on the way from the Alchemy Laboratory through the Royal Chapel to the Castle Keep. What is the route from here? Name nothing I haven’t seen yet.' },
    { chapter: 'colosseum', zones: ['colosseum'], label: 'Colosseum: what next?', prompt: 'I am playing Castlevania: Symphony of the Night, currently in {location}, in the Colosseum. What do I still need to do here? Name nothing I haven’t seen yet.' },
    { chapter: 'taking_flight', zones: ['long-library', 'marble-gallery'], label: 'Where do I get flight?', prompt: 'I am playing Castlevania: Symphony of the Night, currently in {location}, back in the Long Library and Marble Gallery now that I can double jump and turn to mist. What can I reach and in what order? Name nothing I haven’t seen yet.' },
    { chapter: 'olroxs_quarters', zones: ['olroxs-quarters'], label: 'Olrox’s Quarters: what next?', prompt: 'I am playing Castlevania: Symphony of the Night, currently in {location}, in Olrox’s Quarters. How do I get through them and what is here to find? Name nothing I haven’t seen yet.' },
    { chapter: 'caverns', zones: ['underground-caverns', 'nightmare'], label: 'Caverns: what next?', prompt: 'I am playing Castlevania: Symphony of the Night, currently in {location}, in the Underground Caverns. What should I do here, and how do the two ferries work? Name nothing I haven’t seen yet.' },
    { chapter: 'mine_and_catacombs', zones: ['abandoned-mine', 'catacombs'], label: 'Mine and Catacombs: what next?', prompt: 'I am playing Castlevania: Symphony of the Night, currently in {location}, in the Abandoned Mine and Catacombs. What is the route and what do I need to carry out of here? Name nothing I haven’t seen yet.' },
    { chapter: 'rings_and_glasses', zones: ['royal-chapel', 'marble-gallery', 'center-cube'], label: 'Rings route: what next?', prompt: 'I am playing Castlevania: Symphony of the Night, currently in {location}, working toward the Royal Chapel, the clock room of the gallery and the Castle Keep with the rings I hold. What is my next step? Name nothing I haven’t seen yet.' },
    { chapter: 'second_castle_relics', zones: ['reverse-clock-tower', 'anti-chapel', 'reverse-outer-wall', 'death-wings-lair', 'cave', 'black-marble-gallery'], label: 'Guardian relics: what next?', prompt: 'I am playing Castlevania: Symphony of the Night, currently in {location}, hunting the five guardian relics. Which guardian is nearest and what do I need to reach it? Name nothing I haven’t seen yet.' },
    { chapter: 'last_chamber', zones: ['black-marble-gallery', 'reverse-center'], label: 'Final chamber: what next?', prompt: 'I am playing Castlevania: Symphony of the Night, currently in {location} holding the guardian relics I have found. What should I do before the last fights? Name nothing I haven’t seen yet.' },
];

export const chapterChips: CatalogueChip[] = CHAPTER_CHIPS.map(chapterChip);
