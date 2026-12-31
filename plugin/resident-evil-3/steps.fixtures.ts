import type { GameState } from '@mabelguide/sdk';
import { RE3_MARKS, RE3_RAM } from './addresses.js';
import { seedRe3Console } from './console.fixtures.js';
import { RE3_ITEMS } from './items.js';
import type { Re3Sign, Re3Step } from './notes/shape.js';
import { RE3_CHAPTERS } from './notes/walkthrough.js';
import { re3PlacesReader } from './program.js';
import { readRe3Raw } from './raw.js';
import { re3RoomNamed } from './rooms-named.js';
import { re3State } from './source.js';

/* A game played step by step on the made-up console: each sign goes in the save the way the game writes it. */

export const MAIN = RE3_CHAPTERS.filter(c => !c.optional).flatMap(c => c.steps);
export const DETOURS = RE3_CHAPTERS.filter(c => c.optional).flatMap(c => c.steps);
export const STEPS: readonly Re3Step[] = [...MAIN, ...DETOURS];

/** Whose set of things is in use. The second is played from the bell to the chapel. */
export type Who = 'first' | 'second';
const SET = { first: 0, second: 1 } as const;
const WEAPON = { first: 3, second: 2 } as const;

export interface Played {
    readonly who: Who;
    /** Each with whose set it goes in, where it is a thing. */
    readonly signs: readonly { readonly sign: Re3Sign; readonly who: Who }[];
    readonly isTitle?: boolean;
}
const numberOf = (id: string): number => {
    const item = [...RE3_ITEMS].find(([, name]) => name === id)?.[0];
    if (item === undefined) throw new Error(`no thing ${id}`);
    return item;
};

export function stateAfter({ who, signs, isTitle = false }: Played): GameState {
    const psx = seedRe3Console();
    const used = { first: 0, second: 0 };
    /* the seeded things and marks give way: a step may end on one of them */
    for (const set of [SET.first, SET.second]) {
        for (let slot = 0; slot < 10; slot++) psx.setSlot('bag', set, slot, [0, 0]);
        for (let slot = 0; slot < 64; slot++) psx.setSlot('box', set, slot, [0, 0]);
    }
    for (const { at, words } of [RE3_MARKS.pickups, RE3_MARKS.latePickups, RE3_MARKS.doors]) for (let i = 0; i < words; i++) psx.writeU32(RE3_RAM.marks + at + 4 * i, 0);
    psx.setSlot('bag', SET.first, 0, [WEAPON.first, 15]);
    psx.setSlot('bag', SET.second, 0, [WEAPON.second, 15]);
    for (const { sign, who: whose } of signs) {
        if (sign.kind === 'been') {
            const { sheet, place } = re3RoomNamed(sign.room);
            psx.enter(sheet, place);
        } else if (sign.kind === 'held') psx.setSlot('box', SET[whose], used[whose]++, [numberOf(sign.items[0] ?? ''), 1]);
        else psx.mark(sign.kind, sign.mark);
    }
    psx.setRoom(0, 0);
    psx.play(SET[who]);
    if (isTitle) psx.setSystem(0);
    const raw = readRe3Raw(psx.memory);
    const state = raw && re3State(raw, 1, re3PlacesReader(psx.memory));
    if (!state) throw new Error('the made-up console gives no state');
    return state;
}
export const isSecondsWeapon = (sign: Re3Sign): boolean => sign.kind === 'held' && sign.items.includes('mercs-handgun');
export const isFirstsWeapon = (sign: Re3Sign): boolean => sign.kind === 'held' && sign.items.includes('handgun');

/** What else the way to a step's end has left in the save: rooms gone through, and a door. */
const ON_THE_WAY: Readonly<Record<string, readonly Re3Sign[]>> = {
    step_sickroom_key: [{ kind: 'been', room: '405' }],
    step_vaccine_base: [{ kind: 'doors', mark: 10 }],
    step_vaccine: [{ kind: 'been', room: '409' }, { kind: 'been', room: '40B' }],
};

/** What one way of ending a step leaves: a sign of each of its groups. By none given, the first of each. */
export function leaves(step: Re3Step, who: Who, way: readonly Re3Sign[] = step.done.flatMap(signs => signs[0] ?? [])): Played {
    const turns = way.some(isSecondsWeapon) ? 'second' : step.id === 'step_cure' ? 'first' : who;
    const real = way.filter(s => !isSecondsWeapon(s) && !isFirstsWeapon(s));
    return { who: turns, signs: [...(ON_THE_WAY[step.id] ?? []), ...real].map(sign => ({ sign, who })) };
}
export const andThen = (a: Played, b: Played): Played => ({ who: b.who, signs: [...a.signs, ...b.signs] });
export const START: Played = { who: 'first', signs: [] };

/** The story from its first step on: what has been played as each comes up. */
export function walk(): { readonly step: Re3Step; readonly played: Played }[] {
    let played = START;
    return MAIN.map(step => {
        const at = { step, played };
        played = andThen(played, leaves(step, played.who));
        return at;
    });
}
/** Every way a step ends: one sign of each group, in all their pairings. */
export const waysOf = ({ done }: Re3Step): Re3Sign[][] => done.reduce<Re3Sign[][]>((ways, signs) => ways.flatMap(way => signs.map(sign => [...way, sign])), [[]]);
