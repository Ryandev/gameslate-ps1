import { evaluate, guardNotNull, type Catalogue, type CollectibleEntry, type CollectibleSet, type Condition, type GameState } from '@mabelguide/sdk';
import { ff8CardIcon } from './icons.js';
import { ff8CardSide, ff8WhereCard, FF8_CARD_LEVEL } from './card-words.js';
import { FF8_FIRST_TEST } from './item-guide.js';
import { FF8_ITEM_WORDS } from './item-words.js';
import { FF8_CARDS, FF8_COMMON_CARDS, FF8_GUARDIANS } from './names.js';
import { ff8CardId } from './places.js';
import { ff8DoneOf, FF8_SIDES, FF8_SIDE_SECTIONS, type Ff8Side } from './side-quests.js';

/*
 * What there is a set number of, each ticked by the save as its side quest is: the same condition says both. A row is
 * named once it is had, or once the story lets one go for it.
 */
const fromStory = (gte: number): Condition => ({ counter: 'story', gte });
const FIRST_CLASS = 17;
const ofSide = (side: Ff8Side): Pick<CollectibleEntry, 'where' | 'revealWhen' | 'needs'> => ({
    where: side.where, revealWhen: fromStory(side.from), ...(side.needs === undefined ? {} : { needs: [[side.needs]] }),
});

/** One quest may bring two, a row each. */
function titleOf({ title, reward = '' }: Ff8Side, name: string): string {
    const all = reward.split(' and ');
    return all.length > 1 ? `${title} (${all.indexOf(name) + 1} of ${all.length})` : title;
}
/* no row names one: its name waits until it has joined (FF8-10), and the side quest's own title says where to begin */
const guardians = FF8_GUARDIANS.map((name, i): CollectibleEntry => {
    const [id, side] = [`guardian_${i}`, FF8_SIDES.find(s => s.reward?.split(' and ').includes(name))];
    return { id, collectedBy: { has: id }, ...(side === undefined ? { name: 'Win at the end of your first test', where: FF8_FIRST_TEST, revealWhen: fromStory(FIRST_CLASS) } : { name: titleOf(side, name), ...ofSide(side) }) };
});
const cards = FF8_CARDS.map((name, i): CollectibleEntry => {
    const [id, side] = [ff8CardId(i), ff8CardSide(name)];
    return { id, name: `${name} Card`, locationName: `Level ${Math.floor(i / FF8_CARD_LEVEL) + 1}`, icon: ff8CardIcon(i), collectedBy: { has: id }, ...(side === undefined || i < FF8_COMMON_CARDS ? { where: ff8WhereCard(name, i) } : ofSide(side)) };
});
const section = (name: string) => { const found = FF8_SIDE_SECTIONS.find(s => s.section === name); guardNotNull(found, `no section ${name}`); return found; };
const [MANIACS, MAGAZINES] = [section('Timber Maniacs'), section('Magazines to find')];
const rowOf = (side: Ff8Side): CollectibleEntry => ({ id: side.id, name: side.title, collectedBy: ff8DoneOf(side), ...ofSide(side) });
const maniacs = MANIACS.sides.map(rowOf);
/** Those there is one of to find; the ones for the dog are in a shop as well. */
const magazines = MAGAZINES.sides.filter(s => /^(?:Weapons|Combat King|Occult Fan)/.test(s.reward ?? '')).map((side): CollectibleEntry => {
    /* as its own page in Items says it, a shop that has it too */
    const where = FF8_ITEM_WORDS.find(i => i.name === side.reward)?.where;
    return { ...rowOf(side), ...(where === undefined ? {} : { where }) };
});

const setOf = (id: string, title: string, noun: string, entries: CollectibleEntry[], from?: number): CollectibleSet => ({ id: `all_${id}`, title, noun, counter: id, entries, ...(from === undefined ? {} : { revealWhen: fromStory(from) }) });
export const FF8_SETS: CollectibleSet[] = [
    setOf('guardians', 'Guardian Forces', 'Guardian Force', guardians), setOf('cardKinds', 'Kinds of card', 'card', cards),
    setOf('magazines', 'Weapon, combat and occult magazines to find', 'magazine', magazines, MAGAZINES.from), setOf('maniacs', 'Timber Maniacs', 'copy of Timber Maniacs', maniacs, MANIACS.from),
];
/** Each set's count, with how many there are: a tap on it opens the list. */
export const FF8_SET_COUNTERS: Catalogue['counters'] = FF8_SETS.map(({ counter = '', title, entries = [], revealWhen }) => ({ id: counter, label: title, max: entries.length, ...(revealWhen === undefined ? {} : { revealWhen }) }));

/** How many of each are had; a set is left out while there is none, or while something it goes by isn't read. */
export function ff8SetCounts(state: GameState): Record<string, number> {
    return Object.fromEntries(FF8_SETS.flatMap(({ counter = '', entries = [] }) => {
        const said = entries.map(({ collectedBy }) => (collectedBy === undefined ? 'unknown' : evaluate(collectedBy, state)));
        const had = said.filter(s => s === 'met').length;
        return had === 0 || said.includes('unknown') ? [] : [[counter, had]];
    }));
}
