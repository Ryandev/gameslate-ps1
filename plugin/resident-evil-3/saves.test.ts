import { createEvaluationContext, evaluate, findNextStep, getReferenceEntryStatus, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { openPsxDisc } from '../psx-iso.js';
import { fileAt } from '../resident-evil-2/discs.fixtures.js';
import { RE3_LATE_STAGE } from './addresses.js';
import { RE3_TRACKED } from './evidence.js';
import { RE3_FLAG_SETS } from './flag-sets.js';
import { re3WithGoals } from './goals.js';
import { RE3_KEY_NOTES } from './notes/manual-things.js';
import { been, type Re3Sign } from './notes/shape.js';
import { RE3_CHAPTERS } from './notes/walkthrough.js';
import { re3Pack } from './pack.js';
import { re3SheetOfPage } from './pages.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { re3PinsOf } from './pins.js';
import { re3HaveFlag, re3ShownFlag } from './places.js';
import { re3PlacesReader } from './program.js';
import { readRe3Raw } from './raw.js';
import { readRe3Disc } from './rooms-disc.js';
import { re3DotOf } from './rooms-on-map.js';
import { savesIn, SAVES, type Save } from './saves.fixtures.js';
import { re3State } from './source.js';
import { re3SignShown } from './steps.js';

const { catalogue } = re3Pack;
const walkthrough = catalogue.walkthrough ?? { chapters: [] };
const MAIN = RE3_CHAPTERS.filter(c => !c.optional).flatMap(c => c.steps);
/** A room been in and a lock undone are for good; a thing can be used up, and what lies in either of two places is in one. */
const isLasting = (sign: Re3Sign): boolean => sign.kind === 'been' || sign.kind === 'doors';

const rawOf = ({ psx, where }: Save) => {
    const raw = readRe3Raw(psx.memory);
    if (!raw) throw new Error(`no read: ${where}`);
    return raw;
};
function stateOf(save: Save): GameState {
    const state = re3State(rawOf(save), 1, re3PlacesReader(save.psx.memory), RE3_TRACKED);
    if (!state) throw new Error(`no state: ${save.where}`);
    return state;
}
const isMet = (sign: Re3Sign, state: GameState): boolean => evaluate(re3SignShown(sign), state, createEvaluationContext(catalogue, state)) === 'met';
const nextAt = (state: GameState): number => {
    const id = findNextStep(walkthrough, state, createEvaluationContext(catalogue, state))?.step.id;
    return MAIN.findIndex(s => s.id === id);
};

describe.runIf(SAVES !== undefined)('Resident Evil 3: saves of players further on', { timeout: 120_000 }, () => {
    const saves = savesIn(SAVES).map(save => ({ ...save, state: stateOf(save) }));

    it('RE3-38: Next moves on with the story, from the first area to the last', () => {
        expect(new Set(saves.map(s => s.stage)).size).toBeGreaterThan(3);
        expect(saves.filter(s => nextAt(s.state) < 0).map(s => s.where)).toEqual([]);
        for (const card of new Set(saves.map(s => s.card))) {
            /* the saves of one story, a new story on the same card left out: it has less behind it than the save before */
            const taken = saves.filter(s => s.card === card).map(s => ({ next: nextAt(s.state), marks: rawOf(s).story.length }));
            taken.slice(1).forEach((save, i) => {
                const last = taken[i];
                if (last && save.marks >= last.marks) expect(save.next, card).toBeGreaterThanOrEqual(last.next);
            });
        }
    });

    it('RE3-38: every lasting sign of a step has come in some save past it', () => {
        const never: string[] = [];
        for (const [i, step] of MAIN.entries()) {
            const past = saves.filter(s => nextAt(s.state) > i);
            for (const sign of step.done.flat().filter(isLasting)) if (past.length > 0 && !past.some(s => isMet(sign, s.state))) never.push(`${step.id} ${JSON.stringify(sign)}`);
        }
        expect(never).toEqual([]);
    });

    it('RE3-24: a thing’s own mark is there in every save that holds it or has it behind it, and in none before', () => {
        const marked = RE3_CHAPTERS.flatMap(({ steps, past = [] }) => steps.flatMap(step => step.done.flatMap(signs =>
            signs.filter(s => s.kind === 'latePickups').map(mark => ({ step, mark, others: [...signs.filter(s => s !== mark), ...past.map(been)] })))));
        expect(marked).toHaveLength(5);
        for (const { step, mark, others } of marked) {
            const had = saves.filter(({ state }) => others.some(sign => isMet(sign, state)));
            const has = saves.filter(({ state }) => isMet(mark, state));
            expect(had.length, step.id).toBeGreaterThan(3);
            expect(had.filter(s => !has.includes(s)).map(s => s.where), step.id).toEqual([]);
            /* it is never there with the step before still to do */
            expect(has.filter(s => nextAt(s.state) < MAIN.indexOf(step)).map(s => s.where), step.id).toEqual([]);
            expect(has.length, step.id).toBeLessThan(saves.length);
        }
    });

    it('RE3-38: Ref has what a step had the player take ticked, once that step is past', () => {
        const entries = (catalogue.reference ?? []).flatMap(s => s.entries);
        const open = saves.flatMap(({ where, state }) => {
            const next = nextAt(state);
            return MAIN.slice(0, next).flatMap(s => s.done.flatMap(([sign]) => (sign?.kind === 'pickups' ? (sign.item ?? []) : sign?.kind === 'held' ? (sign.items[0] ?? []) : [])))
                /* a weapon can be left behind, or be the other one's */
                .filter(item => RE3_KEY_NOTES.some(n => n.item === item || n.also?.includes(item)) && entries.some(e => e.id === `thing_${item}` && getReferenceEntryStatus(e, state, createEvaluationContext(catalogue, state)) !== 'done')).map(item => `${where} ${item}`);
        });
        /* either the card or its case is found, and the case may be the one that was; what is in the other one's hands isn't told while they aren't played */
        const isOther = new Set(saves.filter(s => s.state.flags[re3HaveFlag('mercs-handgun')]).map(s => s.where));
        expect(open.filter(o => !o.endsWith(' stars-card') && ![...isOther].some(where => o.startsWith(`${where} `)))).toEqual([]);
        expect(isOther.size).toBeLessThan(saves.length / 2);
    });

    it('RE3-39: the locker in the cold store counts as opened by its own mark, and not by a weapon that was bought', () => {
        const steps = RE3_CHAPTERS.flatMap(c => c.steps).filter(s => ['step_code_card', 'step_cold_store'].includes(s.id));
        const armed = saves.filter(s => s.state.flags[re3HaveFlag('rocket-launcher')]);
        const opened = (save: Save): boolean => rawOf(save).doorsUnlocked.includes(34);
        expect(new Set(armed.map(opened))).toEqual(new Set([false, true]));
        const wrong = armed.filter(s => !s.state.flags[re3HaveFlag('coded-facility-key')])
            .flatMap(save => steps.filter(({ done }) => done.every(signs => signs.some(sign => isMet(sign, save.state))) !== opened(save)).map(step => `${save.where} ${step.id}`));
        expect(wrong).toEqual([]);
    });

    it.runIf(process.env.RE3_DISC)('RE3-38: nothing on the Map is ticked where no room is drawn', () => {
        const opened = openPsxDisc(fileAt(process.env.RE3_DISC ?? ''));
        if (!opened) throw new Error('no disc');
        const pins = re3WithGoals(re3PinsOf(readRe3Disc(opened)));
        let ticked = 0;
        const alone = saves.flatMap(({ where, state }) => {
            const taken = pins.filter(p => p.mark.collectedBy !== undefined && evaluate(p.mark.collectedBy, state, createEvaluationContext(catalogue, state)) === 'met');
            ticked += taken.length;
            return taken.filter(({ page }) => !state.flags[re3ShownFlag(re3SheetOfPage(page.floor), page.piece)]).map(p => `${where} ${p.mark.id}`);
        });
        expect(alone).toEqual([]);
        expect(ticked).toBeGreaterThan(500);
    });

    it.runIf(process.env.RE3_DISC)('RE3-38: a key’s pin that what came of it ticks is one the game has marked as taken', () => {
        const opened = openPsxDisc(fileAt(process.env.RE3_DISC ?? ''));
        if (!opened) throw new Error('no disc');
        const keys = re3WithGoals(re3PinsOf(readRe3Disc(opened))).filter(p => p.mark.category === PIN_CATEGORIES.keys);
        const early: string[] = [];
        let ticked = 0;
        let open = 0;
        for (const save of saves) {
            const raw = rawOf(save);
            const isMarked = (p: (typeof keys)[number]): boolean => p.of.marks.some(m => (p.of.set === RE3_FLAG_SETS.latePickups ? raw.latePickups : raw.pickups).includes(m));
            for (const pin of keys) {
                const isTicked = pin.mark.collectedBy !== undefined && evaluate(pin.mark.collectedBy, save.state, createEvaluationContext(catalogue, save.state)) === 'met';
                /* one of two places is ticked by the other */
                if (isTicked && !keys.some(other => other.mark.label === pin.mark.label && isMarked(other)) && pin.mark.label !== 'S.T.A.R.S. Card') early.push(`${save.where} ${pin.mark.id} ${pin.mark.label}`);
                if (isTicked && pin.of.set === RE3_FLAG_SETS.latePickups) ticked++;
                if (!isTicked && isMarked(pin)) open++;
            }
        }
        expect(early).toEqual([]);
        expect(ticked).toBeGreaterThan(50);
        /* a thing just taken, or in the hands of who isn't played */
        expect(open).toBeLessThan(ticked / 5);
    });

    it.runIf(process.env.RE3_DISC)('RE3-38: every thing marked as taken lies in a room that has been entered, in both rows of marks', () => {
        const opened = openPsxDisc(fileAt(process.env.RE3_DISC ?? ''));
        if (!opened) throw new Error('no disc');
        const disc = readRe3Disc(opened);
        const placesOf = (isLate: boolean, mark: number): string[] => disc.rooms.filter(r => r.stage >= RE3_LATE_STAGE === isLate)
            .flatMap(room => room.things.filter(t => t.mark === mark).map(t => re3DotOf(disc, room, t)?.place)).flatMap(p => (p ? [`${p.sheet} ${p.place}`] : []));
        /** How many marks point at a room never entered, were the scripts' numbers off by so many. */
        const strays = (isLate: boolean, off: number): number => saves.reduce((sum, save) => {
            const raw = rawOf(save);
            const been = new Set(raw.roomsBeen.flatMap((places, sheet) => places.map(place => `${sheet} ${place}`)));
            return sum + (isLate ? raw.latePickups : raw.pickups).map(m => placesOf(isLate, m + off)).filter(at => at.length > 0 && !at.some(p => been.has(p))).length;
        }, 0);
        for (const isLate of [false, true]) {
            expect(strays(isLate, 0)).toBe(0);
            /* the check can tell: a number out by one, or by a byte, has things taken in rooms nobody was in */
            for (const off of [-8, -1, 1, 8]) expect(strays(isLate, off), `off by ${off}`).toBeGreaterThan(10);
        }
    });
});
