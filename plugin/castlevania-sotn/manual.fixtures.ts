import { belongsNow, createEvaluationContext, type Catalogue, type GameState } from '@mabelguide/sdk';

/**
 * The titles a section of Ref draws twice with this state: an entry is drawn unless its `when` reads
 * unmet, so with no state, or a flag not read, two that stand in for each other both are (SOTN-120).
 * The spoiler level only takes entries away, so the most any level draws is looked at.
 */
export function twiceDrawn(cat: Catalogue, state: GameState | null): string[] {
    const ctx = state ? createEvaluationContext(cat, state) : {};
    return (cat.reference ?? []).flatMap(sec => {
        const titles = sec.entries.filter(e => belongsNow(e.when, state, ctx)).map(e => e.title);
        return [...new Set(titles.filter((t, i) => titles.indexOf(t) !== i))].map(t => `${sec.id}: ${t}`);
    });
}
