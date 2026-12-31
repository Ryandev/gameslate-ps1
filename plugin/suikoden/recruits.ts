/*! Derived from retro-save-docs (CC0-1.0) */
import type { CatalogueMission, Condition } from '@mabelguide/sdk';
import { SUIKODEN_JOINED } from './addresses.js';
import { SUIKODEN_CALLS_SET, SUIKODEN_JOINED_SET } from './places.js';
import type { SuikodenGame } from './raw.js';
import { SUIKODEN_MARCH, SUIKODEN_MARKS_FROM, SUIKODEN_VISITED, type SuikodenVisitedPlace } from './visited.js';

/*
 * The Stars who join only when the player goes and asks, and what each waits for: the same things the game's own
 * scripts ask (places.disc.test.ts holds the two together, and that nobody is left out). Those the story itself brings aren't here. Nobody is
 * named: a row says where somebody is, and its words behind Show how say what they want.
 */
export interface SuikodenMarkBit {
    readonly index: number;
    readonly bit: number;
}
/**
 * What the game asks, by kind. `mark` is a turn of the story: until it has come, nobody is there. `until` is one that
 * ends the chance for good, and `clear` one that the player can undo.
 */
export type SuikodenNeed =
    | { readonly kind: 'castle' | 'stars' | 'potch' | 'carried' | 'worn' | 'with' | 'joined'; readonly value: number }
    | { readonly kind: 'level'; readonly who: number; readonly value: number }
    | ({ readonly kind: 'mark' | 'done' | 'until' | 'clear' } & SuikodenMarkBit);

export interface SuikodenRecruit {
    readonly who: number;
    /** The file of the place they are in, one for each size of the headquarters, and the screen. */
    readonly files: readonly string[];
    readonly screen: number;
    /** The place that must have been come to before; none for the headquarters. */
    readonly visited: SuikodenVisitedPlace | null;
    readonly spot: string;
    readonly needs: readonly SuikodenNeed[];
    readonly how: string;
    /** What their own script marks on the way, which the player does there and then. */
    readonly asks?: readonly SuikodenMarkBit[];
    /** Who the words name besides those needed. */
    readonly names?: readonly number[];
}

const mark = (offset: number, bit: number): SuikodenMarkBit => ({ index: offset - SUIKODEN_MARKS_FROM, bit });
const need = (kind: 'castle' | 'stars' | 'potch' | 'carried' | 'worn' | 'with' | 'joined', value: number): SuikodenNeed => ({ kind, value });
/** The story has come to it. */
const after = (offset: number, bit: number): SuikodenNeed => ({ kind: 'mark', ...mark(offset, bit) });
/** Something the player does somewhere else first. */
const done = (offset: number, bit: number): SuikodenNeed => ({ kind: 'done', ...mark(offset, bit) });
/** From this mark on their own script doesn't begin again: they have joined, or been sent away. */
const until = (offset: number, bit: number): SuikodenNeed => ({ kind: 'until', ...mark(offset, bit) });
const clear = (offset: number, bit: number): SuikodenNeed => ({ kind: 'clear', ...mark(offset, bit) });
const level = (who: number, value: number): SuikodenNeed => ({ kind: 'level', who, value });

const HERO = 8;
const grown = (to: number): string => `Your headquarters must be at level ${to}.`;
const TALK = 'Then talk to them.';
const TALK_TO_THEM = 'Talk to them: they want to join.';
const [FIRST, SECOND, THIRD, FOURTH] = ['You need a headquarters first.', grown(2), grown(3), grown(4)];

type Rest = Pick<SuikodenRecruit, 'asks' | 'names'>;
const star = (who: number, at: string, visited: SuikodenVisitedPlace | null, spot: string, needs: readonly SuikodenNeed[], how: string, rest: Rest = {}): SuikodenRecruit => {
    const files = at.split(' ');
    return { who, screen: Number(files.pop()), files, visited, spot, needs, how, ...rest };
};

export const SUIKODEN_RECRUITS: readonly SuikodenRecruit[] = [
    star(105, 'VA6 2', 'va6', 'the Fortress of Kwaba', [need('castle', 1)], `${FIRST} ${TALK}`),
    star(46, 'VB1 4', 'vb1', 'Seika’s inn', [need('castle', 1)], `${FIRST} ${TALK}`),
    star(101, 'VB1 4', 'vb1', 'the kitchen of Seika’s inn', [need('castle', 1), need('joined', 46), done(0x4b4, 0)], 'Talk to Marie at her inn in your headquarters until she asks for a cook. Then ask here.'),
    star(89, 'VB1 1', 'vb1', 'a house in Seika', [need('castle', 1)], `${FIRST} ${TALK}`),
    star(60, 'VB1 5', 'vb1', 'the school in Seika', [need('castle', 2), need('joined', 27), after(0x427, 1)], `${SECOND} Say why Mathiu is with you.`),
    star(62, 'VB1 4', 'vb1', 'Seika’s inn, beside a guest', [need('castle', 2), need('with', 30), after(0x422, 4)], `${SECOND} Come with Lepant in the party.`),
    star(92, 'VB2 5', 'vb2', 'Kaku’s tavern', [need('castle', 1)], `${FIRST} ${TALK}`),
    star(76, 'VB2 0', 'vb2', 'Kaku, out of doors', [need('castle', 1), need('with', 39)], `${FIRST} Come with Juppo in the party.`),
    star(88, 'VB2 6', 'vb2', 'the dice game under Kaku’s tavern', [need('castle', 2), after(0x41f, 6)], `${SECOND} Win 5,000 potch from them at dice, then talk to them again.`, { asks: [mark(0x4b4, 4), mark(0x4d6, 1)] }),
    star(47, 'VB3 2', 'vb3', 'Kouan’s inn', [need('castle', 1), level(HERO, 25)], `${FIRST} The Hero must be at level 25.`),
    star(85, 'VB3 13', 'vb3', 'the storeroom of Kouan’s mansion', [need('castle', 1)], `${FIRST} ${TALK}`),
    star(12, 'VB3 9', 'vb3', 'the room on the right in Kouan’s mansion', [after(0x422, 3)], 'Talk to whoever waits there, and ask them to lend a hand. Two more come with them.'),
    star(91, 'VB4 0', 'vb4', 'the Fortress of Garan', [need('castle', 1)], `${FIRST} ${TALK}`),
    star(68, 'VB4 0', 'vb4', 'the Fortress of Garan, by the gate', [need('castle', 2), need('stars', 80)], 'Come once 80 people have joined you.'),
    star(97, 'VB6 3', 'vb6', 'the Great Forest, on the path', [need('castle', 1)], `${FIRST} Walk through the forest and say yes to who appears.`),
    star(70, 'VB6 10', 'vb6', 'the smithy in the Kobold Village', [need('castle', 1)], `${FIRST} ${TALK}`),
    star(95, 'VB6 8', 'vb6', 'a house in the Kobold Village', [need('castle', 1)], `${FIRST} ${TALK}`),
    star(80, 'VB6 11', 'vb6', 'another house in the Kobold Village', [need('castle', 2), need('with', 14), after(0x427, 3)], `${SECOND} Come with Kuromimi in the party.`),
    star(65, 'VB6 12', 'vb6', 'the inn in the Kobold Village', [need('castle', 2), need('potch', 10_000), after(0x427, 3)], `${SECOND} Pay the bill they owe: 10,000 potch.`),
    star(51, 'VB6 12', 'vb6', 'the inn in the Kobold Village, at a table', [need('castle', 2), need('with', 4), level(4, 35), after(0x427, 3)], `${SECOND} Come with Kirkis in the party. He must be at level 35.`, { asks: [mark(0x4b4, 3)] }),
    star(69, 'VC2 5', 'vc2', 'the smithy in the Village of the Dwarves', [need('castle', 1), need('joined', 70)], 'Maas must have joined you first.'),
    star(58, 'VC5 0', 'vc4', 'what is left of the Village of the Elves', [need('castle', 1), after(0x425, 1)], `${FIRST} Go back to the village and talk to them.`),
    star(104, 'VD1 2', 'vd1', 'Antei’s armor shop', [need('castle', 2)], `${SECOND} ${TALK}`),
    star(99, 'VD1 3', 'vd1', 'Antei’s rune shop', [need('castle', 3)], `${THIRD} ${TALK}`),
    star(61, 'VD1 6', 'vd1', 'Antei’s inn', [need('castle', 2), need('worn', 29)], `${SECOND} Come with somebody in the party who wears Toe Shoes, and say yes to a dance.`),
    star(57, 'VD1 7', 'vd1', 'Antei’s inn, upstairs', [need('castle', 2), need('carried', 155)], `${SECOND} Bring an Opal. Nightmares in Soniere drop it.`, { asks: [mark(0x4b5, 0)] }),
    star(98, 'VD1 0', 'vd1', 'Antei, out of doors', [need('castle', 3), after(0x4d9, 0)], `${THIRD} ${TALK}`),
    star(66, 'VD2 0', 'vd2', 'Teien, out of doors', [need('castle', 2), level(HERO, 40)], `${SECOND} The Hero must be at level 40.`),
    star(59, 'VD2 4', 'vd2', 'Teien’s inn', [need('castle', 2)], `${SECOND} ${TALK}`),
    star(96, 'VD3 1', 'vd3', 'Rikon’s appraiser', [need('castle', 2), need('carried', 154)], `${SECOND} Bring a Nameless Urn. Holly Fairies on the World Map round Rikon drop it.`),
    star(53, 'VD3 3', 'vd3', 'Rikon’s inn, some days', [need('castle', 4)], `${FOURTH} They are at the inn only now and then: leave Rikon and come back until they are.`, { asks: [mark(0x4b5, 6)] }),
    star(56, 'VD3 4', 'vd3', 'Rikon’s inn, upstairs', [need('castle', 3), done(0x43f, 5)], `${THIRD} Talk to them, catch their cat by the inn in Kaku, and come back.`, { asks: [mark(0x439, 7)] }),
    star(94, 'VD6 2', 'vd6', 'Scarleticia, on the ground floor', [need('castle', 2), after(0x4d9, 0)], `${SECOND} ${TALK}`),
    star(100, 'VD6 3', 'vd6', 'Scarleticia, upstairs', [need('castle', 2), need('with', 28)], `${SECOND} Come with Milich in the party.`),
    star(82, 'VD7 0', 'vd7', 'the Northern Checkpoint', [need('castle', 3), after(0x42c, 2), until(0x4b9, 7)], `${THIRD} Say yes the first time, for they ask only once: two join together.`),
    star(72, 'VE1 4', 've1', 'the smithy in the Warriors’ Village', [need('castle', 2), need('with', 70), need('with', 69), need('with', 5)], `${SECOND} Come with Maas, Meese and Mose, all three in the party.`),
    star(87, 'VE1 5', 've1', 'the shop in the Warriors’ Village', [need('castle', 3), need('carried', 172)], `${THIRD} Bring a Window Crystal. One is in a chest in the caves of Qlon.`),
    star(103, 'VE1 0', 've1', 'the Warriors’ Village, out of doors', [need('castle', 3), until(0x4b6, 7)], `${THIRD} Win 5,000 potch from them at the coin game, then talk to them again.`, { asks: [mark(0x4b6, 6)] }),
    star(52, 'VE2 1', 've2', 'the temple of Qlon', [need('castle', 3)], `${THIRD} ${TALK}`),
    star(93, 'VE2 1', 've2', 'the temple of Qlon, among the books', [need('castle', 3), need('carried', 173)], `${THIRD} Bring a War Scroll. One is in a chest in the caves of Qlon.`),
    star(90, 'VE2 0', 've2', 'Qlon, in the garden', [need('castle', 3), need('carried', 161), need('carried', 162), need('carried', 163)], `${THIRD} Bring Red, Blue and Yellow Flower Seeds. The shops of the Warriors’ Village, Rikon and Teien each sell one.`, { asks: [mark(0x4b6, 1)] }),
    star(64, 'VE2 14', 've2', 'the caves of Qlon, behind a hidden passage', [need('castle', 4)], `${FOURTH} ${TALK}`),
    star(81, 'VE4 0', 've4', 'the Fortress of Lorimar', [need('castle', 2), after(0x4de, 1), after(0x4de, 2)], `${SECOND} Ask them twice.`),
    star(107, 'VE3 23', 've6', 'Neclord’s Castle, at the very top', [need('castle', 4), after(0x4e2, 4)], `${FOURTH} ${TALK}`),
    star(55, 'VF3 0', 'vf3', 'the Dragon Knights’ Fortress, out of doors', [need('castle', 3)], `${THIRD} They hide in the corner at the top right.`),
    star(74, 'VF3 1', 'vf3', 'the Dragon Knights’ Fortress, inside', [need('castle', 2), need('with', 21)], `${SECOND} Come with Humphrey in the party.`),
    star(71, 'VF4 1', 'vf3', 'a hut in Seek Valley', [need('castle', 4), need('with', 70), need('with', 69), need('with', 72), need('with', 5)], `${FOURTH} Mose and the three other smiths, Moose, Meese and Maas, must all be in the party.`),
    star(54, 'VG1 0', 'vg1', 'Kirov, out of doors', [need('castle', 3), need('carried', 156)], `${THIRD} They want Soap. Say yes, buy Sugar at the shop and trade it around Kirov: for a Yardstick, then Salt, Soy Sauce and at last the Soap.`),
    star(86, 'VG1 0', 'vg1', 'Kirov, out of doors, with an ear for sounds', [need('castle', 2), need('carried', 171)], `${SECOND} Bring a Sound Crystal. One is in a chest in Kalekka.`),
    star(84, 'VG1 5', 'vg1', 'Kirov’s inn', [need('castle', 3), until(0x4b7, 7)], `${THIRD} Beat one of the best times in their card game, then talk to them again.`, { asks: [mark(0x4b7, 6)] }),
    star(102, 'VG1 6', 'vg1', 'the big house by Kirov’s harbor', [need('castle', 3), done(0x4b6, 1), done(0x4b6, 2)], `${THIRD} Taste the stew in both of Kirov’s empty houses first.`),
    star(73, 'VG2 0', 'vg2', 'a garden in Kalekka', [need('castle', 2), clear(0x4dd, 1), clear(0x4dd, 2), clear(0x4dd, 3)], `${SECOND} Reach them without a step on any plant. If you tread on one, leave Kalekka and try again.`),
    star(106, 'VG2 3', 'vg2', 'a house in Kalekka', [need('castle', 4), done(0x439, 4)], `${FOURTH} Talk to them, then to Mathiu in your headquarters. Bring his letter back here.`, { names: [27] }),
    star(22, 'VG3 1', 'vg3', 'the Secret Factory', [need('castle', 2), need('potch', 20_000)], `${SECOND} Pay what they ask: 20,000 potch.`),
    star(40, 'VG3 0', 'vg3', 'outside the Secret Factory, on the left', [after(0x4db, 0), until(0x4db, 2)], TALK_TO_THEM),
    star(78, 'VG3 0', 'vg3', 'outside the Secret Factory, on the right', [after(0x4db, 0), until(0x4db, 3)], TALK_TO_THEM),
    star(50, 'VH1 13', 'vh1', 'Moravia, in a room at the top', [need('castle', 2), after(0x42c, 1)], `${SECOND} ${TALK}`),
    star(11, 'VB8 1', 'vb8', 'the Pirates’ Fortress', [need('castle', 3), need('with', 32), need('with', 38), until(0x439, 1)], `${THIRD} Come with Tai Ho and Yam Koo in the party, and win the fight. Three join at once.`, { asks: [mark(0x439, 2), mark(0x441, 5)] }),
    star(10, 'VB5BG VB5CG 2', null, 'the basement of your headquarters', [after(0x433, 6)], 'Talk to them. Say that you want them to join you, and then that you don’t mind. If they send you away, ask again.'),
];

/** Where one of them stands with the player; nothing for one who has joined, or whom the player couldn't have found yet. */
export const SUIKODEN_CALL = { ready: 1, waits: 2 } as const;

const isSet = (marks: readonly number[], { index, bit }: SuikodenMarkBit): boolean => ((marks[index] ?? 0) & (1 << bit)) !== 0;
const NOBODY_AFTER = mark(SUIKODEN_MARCH[0], SUIKODEN_MARCH[1]);
const joinedNow = ({ joined }: SuikodenGame, who: number): boolean => ((joined[who] ?? 0) & (SUIKODEN_JOINED.here | SUIKODEN_JOINED.gone)) === SUIKODEN_JOINED.here;
const everJoined = ({ joined }: SuikodenGame, who: number): boolean => ((joined[who] ?? 0) & SUIKODEN_JOINED.here) !== 0;
const isWith = ({ party }: SuikodenGame, who: number): boolean => party.some(m => m?.who === who);

function isMet(raw: SuikodenGame, wanted: SuikodenNeed, stars: number): boolean {
    switch (wanted.kind) {
        case 'castle': return raw.castle >= wanted.value;
        case 'stars': return stars >= wanted.value;
        case 'potch': return raw.potch >= wanted.value;
        case 'carried': return raw.bag.includes(wanted.value) || raw.party.some(m => m?.things.some(t => t.item === wanted.value));
        case 'worn': return raw.party.some(m => m?.things.some(t => t.item === wanted.value && t.worn > 0));
        case 'with': return isWith(raw, wanted.value);
        case 'joined': return joinedNow(raw, wanted.value);
        case 'level': return raw.people.some(p => p.who === wanted.who && p.level >= wanted.value);
        case 'mark':
        case 'done': return isSet(raw.marks, wanted);
        case 'until':
        case 'clear': return !isSet(raw.marks, wanted);
    }
}

/** Everyone a recruit's words name, who must have been met before the words are there to read. */
export const suikodenNamedIn = ({ needs, names = [] }: SuikodenRecruit): number[] => [
    ...names,
    ...needs.flatMap(n => (n.kind === 'with' || n.kind === 'joined' ? [n.value] : n.kind === 'level' && n.who !== HERO ? [n.who] : [])),
];

function hasSeen({ marks }: SuikodenGame, place: SuikodenVisitedPlace | null): boolean {
    if (place === null) return true;
    const [offset, bit] = SUIKODEN_VISITED[place];
    return isSet(marks, mark(offset, bit));
}

function callOf(raw: SuikodenGame, recruit: SuikodenRecruit, stars: number): number {
    if (isSet(raw.marks, NOBODY_AFTER) || everJoined(raw, recruit.who) || !hasSeen(raw, recruit.visited) || raw.castle < 1) return 0;
    if (recruit.needs.some(n => (n.kind === 'mark' || n.kind === 'until') && !isMet(raw, n, stars))) return 0;
    if (suikodenNamedIn(recruit).some(who => !everJoined(raw, who) && !isWith(raw, who))) return 0;
    return recruit.needs.every(n => isMet(raw, n, stars)) ? SUIKODEN_CALL.ready : SUIKODEN_CALL.waits;
}

/** For each of the 108 by their number, whether they can join now or wait for something. */
export function suikodenCalls(raw: SuikodenGame, stars: number): number[] {
    const calls = Array.from({ length: raw.joined.length }, () => 0);
    for (const recruit of SUIKODEN_RECRUITS) calls[recruit.who] = callOf(raw, recruit, stars);
    return calls;
}

const SECTIONS = [
    { id: 'join', section: 'Can join now', mask: SUIKODEN_CALL.ready },
    { id: 'wait', section: 'Waits for something', mask: SUIKODEN_CALL.waits },
] as const;

/** A row for each under both headings; the game's state says which of the two is there. */
export const SUIKODEN_RECRUIT_MISSIONS: readonly CatalogueMission[] = SECTIONS.flatMap(({ id, section, mask }) =>
    SUIKODEN_RECRUITS.map(({ who, spot, how }): CatalogueMission => {
        const isThere: Condition = { bit: { set: SUIKODEN_CALLS_SET, index: who, mask } };
        return {
            id: `${id}_${who}`, title: spot.charAt(0).toUpperCase() + spot.slice(1), group: 'side', section, detail: how,
            done: { bit: { set: SUIKODEN_JOINED_SET, index: who, mask: SUIKODEN_JOINED.here } }, when: isThere,
        };
    }),
);
