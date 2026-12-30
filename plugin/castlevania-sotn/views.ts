import {
    createEvaluationContext,
    findNextStep,
    getCounterView,
    type Catalogue,
    type GameState,
    type StatusStripView,
    type TimelineView,
} from '@mabelguide/sdk';
import { CLEAR_TIME_PICTURES } from './guide/step-pictures.js';
import { SOTN_MILESTONES, SOTN_RELICS, SOTN_SUBWEAPONS, inSecondCastle } from './items.js';
import { sotnLocationName } from './places.js';
import { SOTN_MAP_COVERAGE_COUNTER } from './story.js';

/*
 * What the pack computes over the live state: the status strip, the AI's facts and the boss
 * clear times. Relic and room totals follow the story: the first castle's alone until the second
 * opens, so no figure tells of it (SOTN-04).
 */

const OBTAINABLE = SOTN_RELICS.filter(r => r.group !== 'extra');
const FIRST_CASTLE_RELIC_COUNT = OBTAINABLE.filter(r => !inSecondCastle(r.locationId)).length;
const ALL_RELIC_COUNT = OBTAINABLE.length;
const VLAD_RELIC_COUNT = OBTAINABLE.filter(r => r.group === 'vlad').length;

/** The game's own figure, at tenths as its file screen shows it, as its counter draws it (SOTN-06). */
const coverageText = (state: GameState): string | undefined =>
    getCounterView(SOTN_MAP_COVERAGE_COUNTER, state)?.text;

const secondCastleOpen = (state: GameState): boolean => state.flags.invertedCastleUnlocked === true;

/* each kind by its own total, side by side, once there are two (SOTN-116) */
function relicParts(state: GameState): string[] {
    const { counters } = state;
    const parts: string[] = [];
    if (counters?.relicsFound !== undefined) parts.push(`Relics ${counters.relicsFound}/${FIRST_CASTLE_RELIC_COUNT}`);
    if (secondCastleOpen(state) && counters?.vladRelics !== undefined) parts.push(`Vlad ${counters.vladRelics}/${VLAD_RELIC_COUNT}`);
    return parts;
}

function stripRight(state: GameState): string[] {
    const parts = state.flags.isRichter ? ['Richter'] : relicParts(state);
    const coverage = coverageText(state);
    /* two counts and a percent push the area's name off a phone, and Items' Map box has the percent (SOTN-116) */
    if (coverage !== undefined && parts.length < 2) parts.push(coverage);
    return parts;
}

function stripVitals(state: GameState): { detail: string[]; short: string[] } {
    const c = state.counters ?? {};
    const detail: string[] = [];
    const short: string[] = [];
    const isRichter = Boolean(state.flags.isRichter);
    if (!isRichter && c.level !== undefined) detail.push(`Lv ${c.level}`);
    if (c.hp !== undefined && c.maxHp !== undefined) {
        detail.push(`HP ${c.hp}/${c.maxHp}`);
        short.push(`HP ${c.hp}`);
    }
    if (isRichter && c.hearts !== undefined) {
        detail.push(`Hearts ${c.hearts}`);
        short.push(`♥ ${c.hearts}`);
    }
    if (!isRichter && c.mp !== undefined && c.maxMp !== undefined) {
        detail.push(`MP ${c.mp}/${c.maxMp}`);
        short.push(`MP ${c.mp}`);
    }
    return { detail, short };
}

export function buildSotnStatusStrip(state: GameState): StatusStripView | null {
    if (state.locationId === 'menus') return null;
    const c = state.counters ?? {};
    const right = stripRight(state);
    const { detail, short } = stripVitals(state);
    return {
        label: sotnLocationName(state.locationId),
        ...(detail.length > 0 ? { detail: detail.join(' · ') } : {}),
        ...(short.length > 0 ? { detailShort: short.join(' · ') } : {}),
        ...(right.length > 0 ? { right: right.join(' · ') } : {}),
        tone:
            c.hp !== undefined && c.maxHp !== undefined && c.maxHp > 0 && c.hp * 4 <= c.maxHp
                ? 'warning'
                : 'normal',
    };
}

function placeLine(state: GameState): string {
    const who = state.flags.isRichter ? 'Richter Belmont' : `Alucard${formOf(state)}`;
    const castle = state.flags.inInvertedCastle ? ' (Inverted Castle)' : '';
    return `playing as ${who} in ${sotnLocationName(state.locationId)}${castle}`;
}

function formOf(state: GameState): string {
    if (state.flags.formBat) return ' (Bat form)';
    if (state.flags.formWolf) return ' (Wolf form)';
    if (state.flags.formMist) return ' (Mist form)';
    return '';
}

function vitalsLine(state: GameState): string | undefined {
    const c = state.counters ?? {};
    const parts: string[] = [];
    if (c.level !== undefined) parts.push(`Lv ${c.level}`);
    if (c.hp !== undefined && c.maxHp !== undefined) parts.push(`HP ${c.hp}/${c.maxHp}`);
    if (c.mp !== undefined && c.maxMp !== undefined) parts.push(`MP ${c.mp}/${c.maxMp}`);
    if (c.hearts !== undefined && c.maxHearts !== undefined)
        parts.push(`Hearts ${c.hearts}/${c.maxHearts}`);
    if (c.attRight !== undefined && c.attLeft !== undefined)
        parts.push(`ATT ${c.attRight}/${c.attLeft}`);
    if (c.def !== undefined) parts.push(`DEF ${c.def}`);
    if (c.gold !== undefined) parts.push(`Gold ${c.gold}`);
    const sub = SOTN_SUBWEAPONS.find(s => state.inventory?.includes(s.id))?.label;
    if (sub) parts.push(`Sub-weapon: ${sub}`);
    return parts.length > 0 ? parts.join(', ') : undefined;
}

function progressLine(state: GameState): string | undefined {
    const c = state.counters ?? {};
    const parts: string[] = [];
    const coverage = coverageText(state);
    if (c.roomsExplored !== undefined && c.roomsTotal !== undefined && coverage !== undefined)
        parts.push(`${c.roomsExplored} of ${c.roomsTotal} rooms explored (${coverage})`);
    if (c.relicsFound !== undefined) parts.push(`${c.relicsFound}/${FIRST_CASTLE_RELIC_COUNT} Castle Relics`);
    /* the second castle's relics, Vlad's too, only once it's open (SOTN-07) */
    if (secondCastleOpen(state) && c.secondCastleRelics !== undefined)
        parts.push(`${c.secondCastleRelics}/${ALL_RELIC_COUNT - FIRST_CASTLE_RELIC_COUNT} Inverted Castle Relics`);
    if (secondCastleOpen(state) && c.vladRelics !== undefined)
        parts.push(`${c.vladRelics}/${VLAD_RELIC_COUNT} Relics of Vlad`);
    if (c.spellsKnown !== undefined) parts.push(`${c.spellsKnown}/8 Spells`);
    if (c.bossesDefeated !== undefined) parts.push(`${c.bossesDefeated} bosses defeated`);
    return parts.length > 0 ? parts.join(', ') : undefined;
}

/* The story so far, from the castle's own flags, in the order the game reaches them (SOTN-07). */
const STORY_MARKS: readonly [string, string][] = [
    ['metLibrarian', 'has met the Master Librarian'],
    ['boughtCastleMap', 'has bought the castle map'],
    ['cenOpen', 'has opened Castle Center with both rings'],
    ['metMariaInCen', 'has had the Holy Glasses scene in Castle Center'],
    ['invertedCastleUnlocked', 'has opened the castle beyond the throne room'],
    ['rcenOpen', 'has opened the last chamber'],
];

function storyLines(state: GameState, catalogue: Catalogue): string[] {
    const lines: string[] = [];
    const reached = STORY_MARKS.filter(([flag]) => state.flags[flag] === true).map(([, t]) => t);
    if (reached.length > 0) lines.push(`story so far: the player ${reached.join('; ')}`);
    if (!state.flags.isRichter && state.flags.invertedCastleUnlocked === false)
        lines.push('nothing past the Castle Keep throne room is open yet: name nothing beyond it');
    if (catalogue.walkthrough) {
        const next = findNextStep(catalogue.walkthrough, state, createEvaluationContext(catalogue, state));
        if (next) lines.push(`walkthrough: chapter "${next.chapter.title}", next step "${next.step.title}"`);
    }
    return lines;
}

export function describeSotnState(state: GameState, catalogue: Catalogue): string[] {
    if (state.locationId === 'menus') return [];
    const lines = [placeLine(state)];
    const vitals = vitalsLine(state);
    if (vitals) lines.push(vitals);
    const progress = progressLine(state);
    if (progress) lines.push(progress);
    if (!state.flags.isRichter) {
        const owned = OBTAINABLE.filter(
            r =>
                state.inventory?.includes(r.id) &&
                (secondCastleOpen(state) || !inSecondCastle(r.locationId)),
        ).map(r => r.label);
        if (owned.length > 0) lines.push(`owned Relics: ${owned.join(', ')}`);
        /* spread-ok: at most three story lines */
        lines.push(...storyLines(state, catalogue));
    }
    const ailments = [
        state.flags.poisoned ? 'Poisoned' : null,
        state.flags.cursed ? 'Cursed' : null,
        state.flags.petrified ? 'Petrified' : null,
    ].filter(a => a !== null);
    if (ailments.length > 0) lines.push(`status ailments: ${ailments.join(', ')}`);
    return lines;
}

/** `timeAttackRecords` holds the play clock at the clear as `hours * 10000 + minutes * 100 + seconds`. */
export function timeAttackToClock(record: number): string {
    const hours = Math.floor(record / 10000);
    const minutes = Math.floor(record / 100) % 100;
    const seconds = record % 100;
    if (minutes > 59 || seconds > 59) throw new RangeError(`time-attack record ${record} isn't a clock`);
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/**
 * The game's own clear time for each step of the story done, in the order done: a split timer (SOTN-08),
 * under the story's chapters in Main Quests. Only what's done is listed, so nothing ahead is named; the
 * optional bosses are Side Quests' own list.
 */
export function bossClearTimes(state: GameState): TimelineView[] {
    const c = state.counters ?? {};
    const beaten = SOTN_MILESTONES.filter(ms => ms.group === 'main').flatMap(ms => {
        const record = c[`clear_${ms.flagId}`];
        return record !== undefined && record > 0 ? [{ ms, record }] : [];
    }).sort((a, b) => a.record - b.record);
    if (beaten.length === 0) return [];
    return [
        {
            id: 'sotn_clear_times',
            title: 'Clear times',
            group: 'main',
            subtitle: 'The play clock when each was first done',
            entries: beaten.map(({ ms, record }) => {
                const shows = CLEAR_TIME_PICTURES[ms.id];
                return {
                    id: ms.id,
                    title: ms.title,
                    when: timeAttackToClock(record),
                    where: sotnLocationName(ms.locationId),
                    status: 'done',
                    ...(shows ? { shows: [...shows] } : {}),
                };
            }),
        },
    ];
}
