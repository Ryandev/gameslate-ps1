import type { AssetOutput, CatalogueCounter, CollectibleEntry, CollectibleSet } from '@mabelguide/sdk';
import type { Bof4Raw } from './raw.js';
import { bof4Along } from './thing-list.js';
import type { Bof4SkillFacts } from './thing-rows.js';

/*
 * All the magic and the skills there are, with the AP each takes and what it does in the game's own words, built on the player's PC. The table
 * and which of the lists each is in were read off the program's data and off what those of thirteen saves know; the words are the game's.
 */
export const BOF4_SKILLS_ASSET = 'skills';

const run = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);
/** What the menu lists as Magic: seen there for two people, and nothing else is in that list in any save. */
export const BOF4_MAGIC: readonly number[] = [...run(1, 12), ...run(29, 54), ...run(67, 73), 76, ...run(177, 180), 202, 239, 240];
/** The other list of a character: those that go with a weapon or are taught. */
export const BOF4_SKILLS: readonly number[] = run(84, 159);

/** One bit for each, by its number: whether somebody of the player's knows it. */
export const BOF4_KNOWN_SET = 'known';
const KNOWN_BYTES = 32;
export const BOF4_KNOWN_COUNTER = 'magicKnown';
export const BOF4_KNOWN_COUNTERS: readonly CatalogueCounter[] = [{ id: BOF4_KNOWN_COUNTER, label: 'Magic learnt' }];

/** Who isn't met yet has magic too, which would tick what the player hasn't seen: they count from when they have come along. */
export function bof4Known({ party, everybody, marks }: Pick<Bof4Raw, 'party' | 'everybody' | 'marks'>): number[] {
    const known = new Set([...party, ...bof4Along(everybody, marks)].flatMap(({ magic }) => magic));
    return Array.from({ length: KNOWN_BYTES }, (_, byte) => run(0, 7).reduce((bits, bit) => bits | (known.has(byte * 8 + bit) ? 1 << bit : 0), 0));
}
export const bof4KnownCount = (known: readonly number[]): number => BOF4_MAGIC.filter(n => (((known[n >> 3] ?? 0) >> (n & 7)) & 1) === 1).length;

export const BOF4_SKILLS_SET: CollectibleSet = {
    id: BOF4_SKILLS_ASSET,
    title: 'Magic and skills',
    noun: 'skill',
    counter: BOF4_KNOWN_COUNTER,
    localSource: { file: `notes/${BOF4_SKILLS_ASSET}.json`, key: BOF4_SKILLS_ASSET },
    /* none names a place or anybody */
    namesSafe: true,
};

/** The game ends its words with the kind of a spell, cut short: that heads the group here, in full. */
const KIND = /\s*Category:\s*((?:[A-Z][a-z]+|ST Up|ST Down|ST Change|LV Up|LV DWN)(?:\/(?:[A-Z][a-z]+|ST Up|ST Down|ST Change|LV Up|LV DWN))*)\.?\s*/;
const ELEMENTS = ['Fire', 'Wind', 'Water', 'Earth', 'Holy', 'Death', 'Breath'] as const;
function groupOf(kind: string | undefined): string {
    const kinds = (kind ?? '').split('/');
    if (kinds.includes('Melee')) return 'Blows';
    const element = ELEMENTS.find(e => kinds.includes(e));
    if (element !== undefined) return element;
    return kind === undefined ? 'Others' : 'Strengthen and weaken';
}

function entryOf(n: number, { name, cost, words }: Bof4SkillFacts): CollectibleEntry {
    const [kind, said] = [KIND.exec(words)?.[1], words.replace(KIND, ' ').trim()];
    /* where the game itself says only "???", so does nobody here */
    const told = [...(said === '' || said.includes('??') ? [] : [said.replace(/[^.!?]$/, '$&.')]), cost === 0 ? '' : `${cost} AP.`].filter(part => part !== '').join(' ');
    return {
        id: `skill_${n}`, name, locationName: groupOf(kind), ...(told === '' ? {} : { reward: told }),
        ...(BOF4_MAGIC.includes(n) ? { collectedBy: { bit: { set: BOF4_KNOWN_SET, index: n >> 3, mask: 1 << (n & 7) } } } : {}),
    };
}
export function bof4SkillList(factsOf: (n: number) => Bof4SkillFacts): AssetOutput[] {
    const entries = [...BOF4_MAGIC, ...BOF4_SKILLS].map(n => entryOf(n, factsOf(n)));
    /* the same kind together, in the game's own order within it */
    const groups = [...new Set(entries.map(({ locationName }) => locationName))];
    const listed = groups.flatMap(group => entries.filter(({ locationName }) => locationName === group));
    return [{ kind: 'notes', id: BOF4_SKILLS_ASSET, json: JSON.stringify({ [BOF4_SKILLS_ASSET]: listed }) }];
}
