import { guard, type ReferenceEntry } from '@mabelguide/sdk';
import { ff8CardSide, ff8WhereCard, FF8_CARD_LEVEL } from './card-words.js';
import { FF8_ITEM_WORDS, FF8_NO_ENEMY_HAS, FF8_ONLY_MUGGED, type Ff8ItemWords } from './item-words.js';
import { FF8_CARDS, FF8_COMMON_CARDS, FF8_GUARDIANS } from './names.js';
import { ff8CardId } from './places.js';
import { FF8_SHOP_PINS, type Ff8SoldBy } from './shops.js';
import { ff8PinsOf, FF8_SIDES, ff8SideFor } from './side-quests.js';

/*
 * What a tap on a thing in Items opens: what it does, where more of it is had, and the nearest place for it on the
 * Map. A thing lies in Items only while it is held, so its page tells of nothing still to come.
 */
/** Where something is by a side quest whose prize it is. */
const pinsAt = (side: ReturnType<typeof ff8SideFor>): Pick<ReferenceEntry, 'pins'> => {
    const pins = side && ff8PinsOf(side);
    return pins && pins.length > 0 ? { pins } : {};
};
const needsOf = (side: ReturnType<typeof ff8SideFor>): Pick<ReferenceEntry, 'needsText'> => (side?.needs === undefined ? {} : { needsText: side.needs });
/** Where the one that comes with the story joins; its row in the list says the same. */
export const FF8_FIRST_TEST = 'The bottom of the Fire Cavern';
/** What the city's shop for ammo has, rather than the one for what heals. */
const SUPPLIES = / Ammo$|^Fuel$|^G-/;
/** Only the shop in Timber has these. */
const TIMBER_ONLY = /^(?:Magic|GF|Draw|Item) Scroll$|^Pet Pals Vol\.[34]$/;
/** By how the page's own line begins, and which shop has it: `items.disc.test.ts` holds each to the shop's own list. */
const shopOf = (name: string, where: string): Ff8SoldBy | null => {
    const starts: readonly (readonly [string, Ff8SoldBy])[] = [
        ['The shop in any town.', SUPPLIES.test(name) ? 'supplies' : 'towns'], ['The pet shop in Timber.', TIMBER_ONLY.test(name) ? 'timberPets' : 'pets'],
        ['The pet shop in Timber, once', 'pets'], ['The shop in any town, once', 'pets'],
        ['A pet shop later', 'laterPets'], ['A book shop later', 'laterBooks'], ['A shop in a city later', where.includes('Familiar') && !SUPPLIES.test(name) ? 'laterBest' : 'later'],
    ];
    return starts.find(([line]) => where.startsWith(line))?.[1] ?? null;
};

/** The app names who drops a thing once one is met; this is what it says until then, where there is somebody to look for. */
const droppedBy = (name: string): Pick<ReferenceEntry, 'droppedBy'> => {
    if (FF8_NO_ENEMY_HAS.has(name)) return {};
    return { droppedBy: FF8_ONLY_MUGGED.has(name) ? 'Nobody, but Mug takes it from some enemies.' : 'No enemy you have met yet.' };
};

function itemPage({ name, does, where, uses }: Ff8ItemWords, i: number): ReferenceEntry {
    const id = `item_${i + 1}`;
    const shop = where === undefined ? null : shopOf(name, where);
    return {
        id: `about_${id}`, title: name, item: id, summary: does, ...droppedBy(name),
        ...(where === undefined ? {} : { where }),
        ...(uses === undefined ? {} : { uses: [...uses] }),
        ...(shop === null ? pinsAt(ff8SideFor(name)) : { pins: [...FF8_SHOP_PINS[shop]] }),
    };
}

/** What each does when called, and the best of what it can learn. The abilities are the disc's; `items.disc.test.ts` holds them. */
export const FF8_GUARDIAN_WORDS: Readonly<Record<string, readonly [does: string, learns: readonly string[]]>> = {
    'Quezacotl': ['Thunder on every enemy.', ['Card', 'Card Mod', 'T Mag-RF', 'Mid Mag-RF']],
    'Shiva': ['Ice on every enemy.', ['I Mag-RF', 'Doom', 'Str-J', 'Vit-J']],
    'Ifrit': ['Fire on every enemy.', ['F Mag-RF', 'Ammo-RF', 'Str-J', 'Mad Rush']],
    'Siren': ['Harm to every enemy, and Silence.', ['L Mag-RF', 'Tool-RF', 'Treatment', 'Move-Find']],
    'Brothers': ['Earth on every enemy. One that floats isn’t hurt.', ['HP Bonus', 'Cover', 'Defend', 'Str-J']],
    'Diablos': ['Takes away a share of every enemy’s HP: the higher his level, the more.', ['Enc-None', 'Mug', 'Time Mag-RF', 'Abilityx3']],
    'Carbuncle': ['Puts Reflect on all of you.', ['Counter', 'Auto-Reflect', 'Recov Med-RF', 'Abilityx3']],
    'Leviathan': ['Water on every enemy.', ['Recover', 'Auto Potion', 'Supt Mag-RF', 'GFRecov Med-RF']],
    'Pandemona': ['Wind on every enemy.', ['Initiative', 'Absorb', 'Spd-J', 'Str-J']],
    'Cerberus': ['The whole party gets Double and Triple.', ['Auto-Haste', 'Expendx2-1', 'Spd-J', 'Hit-J']],
    'Alexander': ['Holy harm to every enemy.', ['Revive', 'High Mag-RF', 'Med Data', 'Elem-Defx4']],
    'Doomtrain': ['Poison on every enemy, and nearly every ill.', ['Junk Shop', 'Forbid Med-RF', 'Auto-Shell', 'Absorb']],
    'Bahamut': ['Great harm to every enemy, whatever its element.', ['Abilityx4', 'Forbid Mag-RF', 'Auto-Protect', 'Rare Item']],
    'Cactuar': ['The same harm to every enemy whatever it wears, more at each ten levels.', ['HP Bonus', 'Str Bonus', 'Luck-J', 'Eva-J']],
    'Tonberry': ['Great harm to one enemy.', ['Familiar', 'Call Shop', 'Haggle', 'LV Up', 'LV Down']],
    'Eden': ['The greatest harm of all, to every enemy.', ['Expendx3-1', 'Devour', 'GFAbl Med-RF', 'Mad Rush']],
};

function guardianPage(name: string, i: number): ReferenceEntry {
    const words = FF8_GUARDIAN_WORDS[name];
    guard(words !== undefined, () => `no words for ${name}`);
    const [does, learns] = words;
    const side = FF8_SIDES.find(s => s.reward?.split(' and ').includes(name));
    return { id: `about_guardian_${i}`, title: name, item: `guardian_${i}`, summary: does, uses: [`Worth learning: ${learns.join(', ')}`], revealWhen: { has: `guardian_${i}` }, where: side?.where ?? FF8_FIRST_TEST, ...needsOf(side), ...pinsAt(side) };
}

function cardPage(name: string, i: number): ReferenceEntry {
    const [id, level] = [ff8CardId(i), Math.floor(i / FF8_CARD_LEVEL) + 1];
    return {
        id: `about_${id}`, title: `${name} Card`, item: id, where: ff8WhereCard(name, i),
        summary: i < FF8_COMMON_CARDS ? `A card of level ${level} of 10. There are many of it.` : `A card of level ${level} of 10, and the only one: think before you refine it.`,
        ...(i < FF8_COMMON_CARDS ? {} : { revealWhen: { has: id }, ...needsOf(ff8CardSide(name)) }),
        ...pinsAt(ff8CardSide(name)),
    };
}

export const FF8_ITEM_GUIDE: ReferenceEntry[] = [...FF8_ITEM_WORDS.map(itemPage), ...FF8_GUARDIANS.map(guardianPage), ...FF8_CARDS.map(cardPage)];
