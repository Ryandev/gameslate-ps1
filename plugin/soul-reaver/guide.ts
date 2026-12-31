import type { Catalogue, CollectibleSet, Condition, ReferenceSection, Walkthrough } from '@mabelguide/sdk';
import { srFoundWhen } from './finds.js';
import { SR_GATES, SR_GLYPHS, SR_POWERS, srGateLit, srHas, type SrPower } from './marks.js';
import { SR_GATE_WHERE } from './notes/gates.js';
import { SR_HOW_TO } from './notes/how-to.js';
import { SR_LEARNT } from './notes/learnt.js';
import { SR_STORY, type SrChapter } from './notes/story.js';
import { SR_PLACES, srLevelNumber, srPlaceOfLevel } from './places.js';
import { SR_ELSEWHERE_ID } from './source.js';
import { SR_UPGRADES, type SrUpgrade } from './upgrades.js';

/* The guide's words (`notes/`) as the app's pages: the story in Missions, what stays with him as lists, and how the game is played. */
const placeName = (id: string | undefined): string => SR_PLACES.find(p => p.id === id)?.name ?? 'Nosgoth';
const powerName = (id: SrPower): string => SR_POWERS.find(p => p.id === id)?.name ?? id;

/** On the title screen nothing is known yet, and the app lists a chapter it can't tell is still to come: none is offered there. */
const IN_PLAY: Condition = { not: { at: SR_ELSEWHERE_ID } };

/** Each power gives way only to the next, so a later one says every fight before it is over. Made from the last back, each once. */
const WON: ReadonlyMap<SrPower, Condition> = (() => {
    const won = new Map<SrPower, Condition>();
    let later: Condition | undefined;
    for (const { gives } of [...SR_STORY].reverse()) {
        if (!gives) continue;
        later = later ? { any: [srHas(gives), later] } : srHas(gives);
        won.set(gives, later);
    }
    return won;
})();

/** A step is over by its own mark or by any later one of its chapter: the game keeps a place's mark only once something happened there. */
function chapterOf({ id, title, after, gives, steps }: SrChapter): Walkthrough['chapters'][number] {
    let over = gives && WON.get(gives);
    const told: Walkthrough['chapters'][number]['steps'] = [];
    for (const { mark, at, pin, ...step } of [...steps].reverse()) {
        const isFight = gives !== undefined && mark === srHas(gives);
        if (mark && !isFight) over = over ? { any: [mark, over] } : mark;
        told.unshift({ ...step, locationId: at, ...(pin ? { pinId: pin } : {}), ...(mark && over ? { done: over } : {}) });
    }
    const revealWhen = after && WON.get(after);
    return { id, title, when: IN_PLAY, ...(revealWhen ? { revealWhen } : {}), steps: told };
}

/**
 * The fight each part of the story ends in: his from the step before it on, in its place, until he has the power it gives. Nothing the game
 * keeps says that the last one is over.
 */
export const SR_FIGHTS: readonly { readonly when: Condition; readonly how: string }[] = SR_STORY.flatMap(({ gives, steps }) => {
    const [before, fight] = steps.slice(-2);
    const won = gives && WON.get(gives);
    return before?.mark && fight ? [{ when: { all: [{ at: fight.at }, before.mark, ...(won ? [{ not: won }] : [])] }, how: fight.text }] : [];
});

const upgradeOf = ({ kind, number, level, needs, where }: SrUpgrade): NonNullable<CollectibleSet['entries']>[number] => {
    const place = srPlaceOfLevel(srLevelNumber(level));
    return {
        id: `${kind}_${number}`,
        name: kind === 'health' ? 'Health upgrade' : 'Glyph energy upgrade',
        ...(place ? { locationId: place } : {}),
        locationName: placeName(place),
        pinId: `${kind === 'health' ? 'healthu' : 'eaggotu'}_${number}`,
        collectedBy: srFoundWhen(number),
        where,
        needs: [needs.map(powerName)],
    };
};
const learntOf = ({ id, name }: (typeof SR_POWERS)[number] | (typeof SR_GLYPHS)[number]): NonNullable<CollectibleSet['entries']>[number] => {
    const { at, where, gives } = SR_LEARNT[id];
    return { id, name, locationId: at, locationName: placeName(at), collectedBy: srHas(id), where, reward: gives };
};

const collectibles: CollectibleSet[] = [
    { id: 'powers', title: 'Powers', noun: 'power', icon: 'powerup', counter: 'powers', entries: SR_POWERS.map(learntOf) },
    { id: 'health_upgrades', title: 'Health upgrades', noun: 'health upgrade', icon: 'health', counter: 'healthPieces', namesSafe: true, entries: SR_UPGRADES.filter(u => u.kind === 'health').map(upgradeOf) },
    { id: 'glyphs', title: 'Glyphs', noun: 'glyph', icon: 'bonus', counter: 'glyphs', entries: SR_GLYPHS.map(learntOf) },
    { id: 'glyph_upgrades', title: 'Glyph energy upgrades', noun: 'glyph energy upgrade', icon: 'bonus', counter: 'glyphUpgrades', namesSafe: true, entries: SR_UPGRADES.filter(u => u.kind === 'glyph').map(upgradeOf) },
    {
        id: 'gates', title: 'Warp gates', noun: 'warp gate', icon: 'start', counter: 'gatesLit',
        entries: SR_GATES.map(({ level, thing, place }) => ({ id: `gate_${level}`, name: 'Warp gate', locationId: place, locationName: placeName(place), pinId: `warpg_${thing}`, collectedBy: srGateLit(level), where: SR_GATE_WHERE[level] })),
    },
];

const howTo: ReferenceSection = {
    id: 'how_to_play',
    title: 'How to Play',
    pad: 'ps',
    defaultOpen: false,
    entries: SR_HOW_TO.map(({ id, title, lines, rows }) => ({ id: `how_${id}`, title, ...(lines ? { notes: [...lines] } : {}), ...(rows ? { rows: rows.map(row => ({ ...row })) } : {}) })),
};

export const SR_GUIDE: Pick<Catalogue, 'walkthrough' | 'collectibles' | 'reference'> = { walkthrough: { chapters: SR_STORY.map(chapterOf) }, collectibles, reference: [howTo] };
