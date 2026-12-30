import type { CollectibleEntry, ReferenceEntry, Reward } from '@mabelguide/sdk';

/*
 * An entry's facts kept apart (design rule 10, sdk 0.5.16): where it is, what it takes, what it
 * gives. One spec feeds both a checklist row and an item-guide entry, so the two can't drift.
 */
export interface EntryFactSpec {
    /** where it is and how to get in, never what it gives */
    readonly where: string;
    /** catalogue item ids it takes, all of them */
    readonly needs?: readonly string[];
    /** what else it takes, a sentence (alternatives, items the catalogue doesn't track) */
    readonly needsText?: string;
    /** what getting it gives beyond the thing itself */
    readonly reward?: Reward;
}

type ChecklistFacts = Pick<CollectibleEntry, 'where' | 'needItems' | 'needs' | 'reward'>;
type GuideFacts = Pick<ReferenceEntry, 'where' | 'needs' | 'needsText' | 'reward'>;

export function specToChecklistFacts(s: EntryFactSpec): ChecklistFacts {
    return {
        where: s.where,
        ...(s.needs ? { needItems: [...s.needs] } : {}),
        ...(s.needsText ? { needs: [[s.needsText]] } : {}),
        ...(s.reward ? { reward: s.reward } : {}),
    };
}

export function specToGuideFacts(s: EntryFactSpec): GuideFacts {
    return {
        where: s.where,
        ...(s.needs ? { needs: [...s.needs] } : {}),
        ...(s.needsText ? { needsText: s.needsText } : {}),
        ...(s.reward ? { reward: s.reward } : {}),
    };
}
