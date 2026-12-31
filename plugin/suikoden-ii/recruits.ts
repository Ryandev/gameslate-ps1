/*! Derived from retro-save-docs (CC0-1.0) */
import type { CatalogueMission, Condition } from '@mabelguide/sdk';
import { SUIKODEN2_BEEN, SUIKODEN2_JOINED } from './addresses.js';
import { SUIKODEN2_TRACKED } from './evidence.js';
import { SUIKODEN2_HERO } from './people.js';
import { SUIKODEN2_CALLS_SET, SUIKODEN2_JOINED_SET } from './places.js';
import type { Suikoden2Game } from './raw.js';

/*
 * The Stars who join only when the player goes and asks, and what each waits for: the same things the game's own
 * scripts ask (recruits.disc.test.ts holds the two together, and that nobody is left out). Those the story itself brings
 * aren't here. Nobody is named: a row says where somebody is, and its words behind Show how say what they want.
 */
export interface Suikoden2MarkBit {
    readonly index: number;
    readonly mask: number;
}
/**
 * What the game asks, by kind. `mark` is a turn of the story: until it has come, nobody is there. `until` is one that
 * ends the chance for good. `done` is something the player does elsewhere first.
 */
export type Suikoden2Need =
    | { readonly kind: 'castle' | 'stars' | 'with' | 'joined' | 'armed' | 'ran'; readonly value: number }
    | { readonly kind: 'level' | 'likes'; readonly who: number; readonly value: number }
    | { readonly kind: 'carried'; readonly table: number; readonly item: number }
    | { readonly kind: 'onlyWomen' }
    | { readonly kind: 'withAny'; readonly people: readonly number[] }
    | ({ readonly kind: 'mark' | 'done' | 'until' } & Suikoden2MarkBit);

export interface Suikoden2Recruit {
    readonly who: number;
    /** The file of the place they are in, and the screen. */
    readonly file: string;
    readonly screen: number;
    /** The number of the town that must have been come to before; none where the game keeps none. */
    readonly town: number | null;
    readonly spot: string;
    readonly needs: readonly Suikoden2Need[];
    readonly how: string;
    /** What marks of their own come on the way, which the player's own doing there sets. */
    readonly asks?: readonly Suikoden2MarkBit[];
    /** Who the words name besides those needed. */
    readonly names?: readonly number[];
    /** Somebody who, in the party, does in place of all that is waited for. */
    readonly orWith?: number;
    /** While this mark is set they don't talk of it. The game clears it again. */
    readonly pause?: Suikoden2MarkBit;
}

const mark = (index: number, mask: number): Suikoden2MarkBit => ({ index, mask });
const need = (kind: 'castle' | 'stars' | 'with' | 'joined' | 'armed' | 'ran', value: number): Suikoden2Need => ({ kind, value });
const carried = (table: number, item: number): Suikoden2Need => ({ kind: 'carried', table, item });
/** The story has come to it. */
const after = (index: number, mask: number): Suikoden2Need => ({ kind: 'mark', index, mask });
const done = (index: number, mask: number): Suikoden2Need => ({ kind: 'done', index, mask });
/** From this mark on they never ask again. */
const until = (index: number, mask: number): Suikoden2Need => ({ kind: 'until', index, mask });

/** The game's own numbers for its towns. */
export const SUIKODEN2_TOWN = {
    northWindow: 0xf, toto: 0x16, ryube: 5, path: 7, muse: 9, checkpoint: 0xb, coronet: 0xc, kuskus: 0xd, southWindow: 0xe, radat: 0x10, cave: 0x11, greenhill: 0x12, crom: 0x13,
    banner: 0x17, gregminster: 0x18, tinto: 0x19, twoRiver: 0x1e, lakewest: 0x1f, kobold: 0x20, rokkaku: 0x21, forest: 0x2a, wingers: 0x2c, highway: 0x2e,
} as const;
const TOWN = SUIKODEN2_TOWN;

const grown = (to: number, joined: number): string => `Your headquarters must be at level ${to}: come into its hall with ${joined} people.`;
const TALK = 'Then talk to them.';
const [FIRST, SECOND, THIRD, FOURTH] = ['You need a headquarters first.', grown(2, 32), grown(3, 63), grown(4, 101)];
/** For two stretches of the story most of them are away, or say nothing of joining. */
const STORY = { pause: mark(151, 64) };
const [HEADQUARTERS_CALL, NEWS] = [after(112, 64), after(118, 8)];
const CRYSTAL = 'You need a crystal from somebody on the Path to Matilda, who gives two as they join. Three beasts want one each: this is one of them.';
/** Whom the last of the beasts answers to. */
const GIRLS = [4, 8, 17, 18, 19, 24, 25, 41, 43, 55, 68, 73, 76];

type Rest = Pick<Suikoden2Recruit, 'asks' | 'names' | 'pause' | 'orWith'>;
const star = (who: number, at: string, town: number | null, spot: string, needs: readonly Suikoden2Need[], how: string, rest: Rest = {}): Suikoden2Recruit => {
    const [file = '', screen] = at.split(' ');
    return { who, file, screen: Number(screen), town, spot, needs, how, ...rest };
};

export const SUIKODEN2_RECRUITS: readonly Suikoden2Recruit[] = [
    star(4, 'VE04 3', TOWN.path, 'the Path to Matilda, near its end', [need('castle', 1)], `${FIRST} Walk on until somebody lands in front of you.`, { asks: [mark(210, 64)], ...STORY }),
    star(6, 'VD03 0', TOWN.southWindow, 'South Window, out of doors, on a hunt', [after(114, 1), after(94, 1), until(89, 128)], 'Talk to them. The hunt they are on then runs by the clock.', STORY),
    star(7, 'VH03 1', TOWN.kobold, 'a house in the Kobold Village', [after(66, 128)], 'Do what the pair there are asked to: bring a Blue Stone from South Window, a Red Flower from the Cave of the Wind and a Green Bell from the sewers of Two River, then win a fight deep in the woods. Two join together.', { asks: [mark(67, 1), mark(67, 2), mark(67, 4), mark(67, 8), mark(67, 16)] }),
    star(9, 'VI12 0', TOWN.highway, 'Highway Village’s inn', [after(34, 2)], 'Talk to them at the inn, then go out of doors. Two join together.', { asks: [mark(34, 4)], pause: mark(19, 128) }),
    star(11, 'VG16 2', null, 'Twin Head Pass, by the road', [need('castle', 3), after(202, 4)], `${THIRD} Promise what they ask.`, { asks: [mark(212, 64)], ...STORY }),
    star(13, 'VD06 18', TOWN.cave, 'the Cave of the Wind, at its end', [need('castle', 4)], `${FOURTH} ${TALK}`, STORY),
    star(14, 'VF02 0', TOWN.gregminster, 'Gregminster, out of doors', [need('castle', 3)], `They won’t join a side that loses. ${THIRD} ${TALK}`, STORY),
    star(16, 'VC06 0', TOWN.coronet, 'Coronet’s inn, with a bill to pay', [], 'Pay the 3,000 potch they owe, then go out of doors.', { asks: [mark(28, 4)] }),
    star(17, 'VB09 1', null, 'the Unicorn Woods, at a hut', [need('castle', 3), need('with', 52), after(118, 4)], `${THIRD} With Tsai in the party, walk about your headquarters until somebody speaks of his tools. Then come here with him.`, { asks: [mark(208, 16), mark(208, 32)], ...STORY }),
    star(23, 'VB04 0', TOWN.toto, 'Toto, out of doors', [after(166, 32)], 'Talk to them. If you say no, you can ask again.', STORY),
    star(24, 'VB07 2', TOWN.ryube, 'Ryube, in search of a pet', [after(166, 1)], 'Say that you will help, and look through the Unicorn Woods with them.', { asks: [mark(165, 64), mark(160, 4)], ...STORY }),
    star(25, 'VD01 1', TOWN.kuskus, 'Kuskus, on a stage', [need('castle', 3), after(123, 1)], `${THIRD} Say yes to a dance, and keep up with every step.`, { asks: [mark(155, 64)], ...STORY }),
    star(30, 'VB07 0', TOWN.ryube, 'the Unicorn Woods, near the way in', [], 'Put the baby bird on the ground back in its nest, go away and come again. Two join together.', { asks: [mark(207, 16)], ...STORY }),
    star(27, 'VD17 0', TOWN.southWindow, 'South Window’s inn, with much to say of themselves', [need('with', 18)], 'Come with Nanami in the party and talk to them.', { asks: [mark(93, 64)], ...STORY }),
    star(29, 'VH06 1', TOWN.wingers, 'a house in the Winger district of Two River', [need('castle', 2), need('with', 28)], `${SECOND} Come with Gengen in the party, go away and come again.`, { asks: [mark(217, 4)], ...STORY }),
    star(31, 'VH02 1', TOWN.lakewest, 'Lakewest’s inn, at the dice', [need('castle', 2)], `${SECOND} Win 5,000 potch from them at dice, then talk to them again.`, { asks: [mark(219, 8), mark(219, 32)], ...STORY }),
    star(37, 'VD02 0', TOWN.radat, 'Radat’s east bank, a fisher', [HEADQUARTERS_CALL, after(113, 64)], 'Say that you are ready, and win the duel.', STORY),
    star(38, 'VD16 0', TOWN.kuskus, 'Kuskus’s harbor', [HEADQUARTERS_CALL, after(113, 64)], 'Win against them at dice. Two join together.', STORY),
    star(39, 'VF05 1', TOWN.banner, 'Banner’s inn', [after(14, 128), { kind: 'likes', who: 39, value: 5 }], 'Be friendly when they talk to you and bring them what they ask for, until they like you. An old rival of theirs in the party does as well.', { orWith: 12 }),
    star(40, 'VH06 0', TOWN.wingers, 'the Winger district of Two River, out of doors', [need('stars', 80)], 'Come once 80 people have joined you.', STORY),
    star(41, 'VE05 0', TOWN.checkpoint, 'the Muse-Greenhill Checkpoint', [need('castle', 2)], `${SECOND} Win the fight. Two join together.`, STORY),
    star(43, 'VE02 0', TOWN.forest, 'Forest Village, at the edge of the woods', [need('castle', 2), done(230, 1)], `${SECOND} Come with a crystal from the Path to Matilda, and win the fight.`, { asks: [mark(215, 4), mark(215, 8)] }),
    star(50, 'VE02 0', TOWN.forest, 'Forest Village, a beast', [need('castle', 2), done(230, 1)], `${SECOND} ${CRYSTAL}`, { asks: [mark(215, 4), mark(215, 8)] }),
    star(44, 'VD03 0', TOWN.southWindow, 'South Window, asking after ruins', [need('castle', 3), done(90, 64), NEWS], `${THIRD} Tell them who knows about the Sindar: Alex. Go home to see what comes of it, then talk to them until they say yes.`, { asks: [mark(92, 64), mark(93, 1), mark(93, 2), mark(93, 4), mark(93, 8)], names: [95], ...STORY }),
    star(46, 'VD01 0', TOWN.kuskus, 'Kuskus, out of doors', [{ kind: 'onlyWomen' }, until(155, 2)], 'Come with nobody but women beside the Hero, and talk to a woman in the street first. Ask them to join you: thank them no, and they are lost for good.', { asks: [mark(155, 1)], ...STORY }),
    star(47, 'VC18 0', TOWN.coronet, 'Coronet’s harbor', [after(14, 128), need('castle', 4), need('armed', 14)], `${FOURTH} Somebody in the party must have a weapon at level 14.`),
    star(48, 'WE 0', TOWN.greenhill, 'the World Map, in the woods round Greenhill', [need('castle', 2)], `${SECOND} Walk about until a squirrel comes.`, STORY),
    star(49, 'VG02 1', TOWN.tinto, 'the Tinto Mine, a beast', [need('castle', 3), after(202, 4), done(230, 1)], `${THIRD} ${CRYSTAL}`, STORY),
    star(51, 'VE04 1', TOWN.path, 'the Path to Matilda, listening to the woods', [need('castle', 3)], `${THIRD} Choose to say nothing, each time.`, STORY),
    star(56, 'VH04 7', TOWN.twoRiver, 'the sewers of Two River', [need('castle', 2), need('with', 54)], `${SECOND} Come with Chaco in the party.`, STORY),
    star(57, 'VD05 0', TOWN.radat, 'Radat, out of doors', [HEADQUARTERS_CALL, need('with', 35)], 'Come with Freed Y in the party, and a free place in it.', STORY),
    star(61, 'VG15 2', TOWN.tinto, 'the Tinto Mine, deep down', [need('castle', 4)], `${FOURTH} Talk to them twice.`, { asks: [mark(208, 4)], ...STORY }),
    star(62, 'VF01 5', TOWN.rokkaku, 'the head’s house in Rokkaku Hamlet', [need('castle', 4)], `Say that you came to ask for help. ${FOURTH} Somebody from here in the party does as well. Two join together.`, { orWith: 73, ...STORY }),
    star(64, 'VD02 0', TOWN.radat, 'Radat’s east bank, waiting for a friend', [need('with', 65)], 'Come with Simone in the party.'),
    star(65, 'VD02 0', TOWN.radat, 'Radat’s east bank, sad over a brooch', [need('castle', 3), carried(1, 75), until(29, 8)], `${THIRD} Bring a Rose Brooch: Banner sells it as a rare find. Ask them to join you. Any other wish, and two people are lost for good.`),
    star(66, 'VK20 1', null, 'your headquarters, in front of a restaurant', [need('castle', 2)], `${SECOND} Say yes to the cook. If you don’t, they come again.`, STORY),
    star(67, 'VD05 0', TOWN.radat, 'Radat, out of doors, always in a hurry', [need('castle', 2), need('ran', 50)], `${SECOND} You must have run away from 50 fights.`, STORY),
    star(68, 'VE02 0', TOWN.forest, 'Forest Village, out of doors', [need('castle', 2), { kind: 'level', who: SUIKODEN2_HERO, value: 30 }], `${SECOND} Let them measure you: the Hero must be at level 30.`, STORY),
    star(69, 'VG03 0', TOWN.crom, 'Crom, out of doors, on the run from a bill', [need('castle', 3), need('with', 68)], `${THIRD} Come with Wakaba in the party.`, { asks: [mark(214, 32)], ...STORY }),
    star(70, 'VD03 0', TOWN.southWindow, 'South Window, out of doors, at prayer', [after(202, 4)], 'Talk to them twice, and win the fight.', { asks: [mark(91, 64)], ...STORY }),
    star(71, 'VD05 0', TOWN.radat, 'Radat’s inn, telling a tale', [need('castle', 3), NEWS], `${THIRD} Walk up to the table and hear them out. Say yes when they come to you outside.`, STORY),
    star(72, 'VH10 5', TOWN.kobold, 'the woods by the Kobold Village, deep down', [need('castle', 2), done(230, 1), { kind: 'withAny', people: GIRLS }], `${SECOND} ${CRYSTAL} It answers only to a girl in the party.`, STORY),
    star(86, 'VB04 0', TOWN.toto, 'Toto, out of doors, with a map', [after(9, 2), done(208, 128)], 'Meet them outside the Mercenary Fortress first.', STORY),
    star(90, 'VH02 1', TOWN.lakewest, 'Lakewest, talking of baths', [until(218, 64)], 'They want somebody fresh from a bath. Say that you love baths, and yes to what they offer: a no to that can lose them for good.', STORY),
    star(94, 'VD17 0', TOWN.southWindow, 'South Window’s inn', [HEADQUARTERS_CALL], 'Talk to them. Two join together.', STORY),
    star(96, 'VE07 0', TOWN.greenhill, 'the hall of Greenhill Academy', [need('castle', 2), after(173, 8), after(187, 64)], `${SECOND} ${TALK}`),
    star(97, 'VG13 1', TOWN.crom, 'an upper room in Crom', [need('castle', 3)], `${THIRD} Bring a Window Set, and ask them to join in return for it.`, STORY),
    star(99, 'VD05 0', TOWN.radat, 'Radat, out of doors, with a coin', [after(84, 16)], 'Bet on the coin and lose. Ask at the inn how it is done, then bet again.', { asks: [mark(157, 16), mark(157, 32)], ...STORY }),
    star(102, 'VH03 0', TOWN.kobold, 'the Kobold Village, short of a sheep', [after(186, 4), need('joined', 7), need('joined', 8), until(70, 1)], 'The pair in this village must have joined you. Bring the sheep back from the woods. Then ask them to join you: say anything else and they are lost for good.', { asks: [mark(68, 128)], ...STORY }),
    star(103, 'VH02 1', TOWN.lakewest, 'Lakewest, with old stories', [], 'Listen to all four stories.', { asks: [mark(218, 2)], ...STORY }),
    star(104, 'VE02 1', TOWN.forest, 'a house in Forest Village', [need('castle', 2)], `${SECOND} Talk to them twice.`, { asks: [mark(216, 16)], ...STORY }),
    star(105, 'VD17 0', TOWN.southWindow, 'South Window’s inn, upstairs', [HEADQUARTERS_CALL], 'Bring them a Sacrificial Jizo, a Wooden Shield and a Wind Crystal, one after the other. When they start again from the first, stand up to them.', { asks: [mark(91, 1), mark(91, 2), mark(91, 4), mark(91, 16)], ...STORY }),
    star(106, 'VF03 13', TOWN.gregminster, 'Gregminster’s trading post', [], 'Talk to them, then make 50,000 potch by buying and selling at trading posts.', { asks: [mark(68, 2)] }),
    star(107, 'VH11 0', TOWN.twoRiver, 'Two River, a guest at the armor shop', [], 'Talk to them twice, and let them have a place for nothing.', { asks: [mark(214, 2)] }),
    star(108, 'VE02 1', TOWN.forest, 'a house in Forest Village, with an ear for sounds', [need('castle', 3)], `${THIRD} Bring a Sound Set, and talk to them twice.`, { asks: [mark(216, 2)], ...STORY }),
    star(109, 'VD19 0', TOWN.radat, 'Radat’s appraiser', [need('castle', 3), carried(4, 6)], `${THIRD} Ask them to join, and bring a Celadon Urn.`, { asks: [mark(157, 128)] }),
    star(110, 'VD01 1', TOWN.kuskus, 'Kuskus’s smithy', [after(128, 1), need('castle', 2), after(85, 64), need('with', 3)], `${SECOND} Come with Viktor in the party.`, STORY),
    star(111, 'VG01 0', TOWN.tinto, 'Tinto, out of doors, over a chart', [need('castle', 3), need('joined', 116)], `${THIRD} Show them the way to your headquarters. If they are lost again, come back later.`, STORY),
    star(112, 'VD03 0', TOWN.southWindow, 'South Window, a voice without a stage', [need('castle', 3), NEWS], `${THIRD} See them at the inn, talk to them outside, listen to a song, and ask them.`, { asks: [mark(92, 1), mark(92, 2), mark(92, 4), mark(92, 16)], ...STORY }),
    star(113, 'VE10 0', TOWN.greenhill, 'a house in Greenhill, with music', [need('castle', 3), need('joined', 112), after(187, 64)], `${THIRD} Annallee must have joined you.`),
    star(114, 'VG08 0', TOWN.tinto, 'a house in Tinto, with music', [need('castle', 3), need('joined', 112), need('joined', 113)], `${THIRD} Annallee and Pico must have joined you.`, STORY),
    star(115, 'VE07 0', TOWN.greenhill, 'Greenhill Academy, over a statue', [need('castle', 2)], `${SECOND} Talk to them, fetch clay from their place in Forest Village, and talk to them twice.`, { asks: [mark(209, 4), mark(209, 8)], ...STORY }),
    star(116, 'VH11 0', TOWN.twoRiver, 'Two River’s rune shop', [need('castle', 2), after(186, 4), done(213, 32)], `${SECOND} Ask about them in Greenhill Academy first.`),
    star(119, 'VD03 0', TOWN.southWindow, 'South Window, an old knight', [need('castle', 3), after(122, 16), until(93, 32)], `${THIRD} Let them serve you. Sent away, they never come back.`, STORY),
];

/** Where one of them stands with the player; nothing for one who has joined, or whom the player couldn't have found yet. */
export const SUIKODEN2_CALL = { ready: 1, waits: 2, paused: 4 } as const;

const isSet = (marks: readonly number[], { index, mask }: Suikoden2MarkBit): boolean => ((marks[index] ?? 0) & mask) !== 0;
const isWith = ({ party, behind }: Suikoden2Game, who: number): boolean => behind.includes(who) || party.some(m => m?.who === who);
/** They have been with us once, whatever has become of them since. */
export const everJoined2 = ({ joined }: Suikoden2Game, who: number): boolean => ((joined[who] ?? 0) & (SUIKODEN2_JOINED.here | SUIKODEN2_JOINED.left | SUIKODEN2_JOINED.dead)) !== 0;
export const hasJoined2 = ({ joined }: Suikoden2Game, who: number): boolean => ((joined[who] ?? 0) & SUIKODEN2_JOINED.here) !== 0;

/** What a person is, of what the game tells apart: a woman, a girl. */
const WOMEN: ReadonlySet<number> = new Set([1, 4]);
const onlyWomen = ({ party, kinds }: Suikoden2Game): boolean => {
    const others = party.flatMap(m => (m === null || m.who === SUIKODEN2_HERO ? [] : [m.who]));
    return others.length > 0 && others.every(who => WOMEN.has(kinds[who] ?? 0));
};

function isMet(raw: Suikoden2Game, wanted: Suikoden2Need, stars: number): boolean {
    switch (wanted.kind) {
        case 'castle': return raw.castle >= wanted.value;
        case 'stars': return stars >= wanted.value;
        case 'ran': return raw.escapes >= wanted.value;
        case 'armed': return raw.party.some(m => m !== null && m.weapon >= wanted.value);
        case 'level': return raw.party.some(m => m?.who === wanted.who && m.level >= wanted.value);
        case 'likes': return (raw.liking[wanted.who] ?? 0) >= wanted.value;
        case 'carried': return raw.bag.some(c => c.kind === wanted.table && c.item === wanted.item);
        case 'with': return isWith(raw, wanted.value);
        case 'withAny': return wanted.people.some(who => isWith(raw, who));
        case 'onlyWomen': return onlyWomen(raw);
        case 'joined': return hasJoined2(raw, wanted.value);
        case 'mark':
        case 'done': return isSet(raw.marks, wanted);
        case 'until': return !isSet(raw.marks, wanted);
    }
}

/** Everyone a recruit's words name, who must have been met before the words are there to read. */
export const suikoden2NamedIn = ({ needs, names = [] }: Suikoden2Recruit): number[] => [...names, ...needs.flatMap(n => (n.kind === 'with' || n.kind === 'joined' ? [n.value] : []))];

export const hasBeenIn = ({ towns }: Suikoden2Game, town: number | null): boolean => town === null || ((towns[town] ?? 0) & SUIKODEN2_BEEN) !== 0;

function callOf(raw: Suikoden2Game, recruit: Suikoden2Recruit, stars: number): number {
    if (everJoined2(raw, recruit.who) || !hasBeenIn(raw, recruit.town)) return 0;
    if (recruit.needs.some(n => (n.kind === 'mark' || n.kind === 'until') && !isMet(raw, n, stars))) return 0;
    if (suikoden2NamedIn(recruit).some(who => !everJoined2(raw, who) && !isWith(raw, who))) return 0;
    if (recruit.pause && isSet(raw.marks, recruit.pause)) return SUIKODEN2_CALL.paused;
    if (recruit.orWith !== undefined && isWith(raw, recruit.orWith)) return SUIKODEN2_CALL.ready;
    return recruit.needs.every(n => isMet(raw, n, stars)) ? SUIKODEN2_CALL.ready : SUIKODEN2_CALL.waits;
}

/** For each person by their number, whether they can join now, wait for something, or can't be asked just now. */
export function suikoden2Calls(raw: Suikoden2Game, stars: number): number[] {
    const calls = Array.from({ length: raw.joined.length }, () => 0);
    for (const recruit of SUIKODEN2_RECRUITS) calls[recruit.who] = callOf(raw, recruit, stars);
    return calls;
}

/** What no run has proved is never read, so whoever waits for it stands among those who wait, even when they would come. */
const isUnseen = ({ needs }: Suikoden2Recruit): boolean => !SUIKODEN2_TRACKED.has('asked') && needs.some(n => n.kind === 'likes' || n.kind === 'ran' || n.kind === 'onlyWomen');
const UNSEEN = 'Mabel can’t see yet whether you have done it, so go and ask.';
const PAUSED = 'The story keeps them from it for now. Go on with it, and come back: nothing is lost.';
const SECTIONS = [
    { id: 'join', section: 'Can join now', mask: SUIKODEN2_CALL.ready },
    { id: 'wait', section: 'Waits for something', mask: SUIKODEN2_CALL.waits },
    { id: 'pause', section: 'Can’t be asked just now', mask: SUIKODEN2_CALL.paused },
] as const;

/** A row for each under both headings, and a third for those who have a pause; the game's state says which is there. */
export const SUIKODEN2_RECRUIT_MISSIONS: readonly CatalogueMission[] = SECTIONS.flatMap(({ id, section, mask }) => {
    const isPause = mask === SUIKODEN2_CALL.paused;
    return SUIKODEN2_RECRUITS.filter(r => !isPause || r.pause !== undefined).map((recruit): CatalogueMission => {
        const { who, spot, how } = recruit;
        const isThere: Condition = { bit: { set: SUIKODEN2_CALLS_SET, index: who, mask } };
        return {
            id: `${id}_${who}`, title: spot.charAt(0).toUpperCase() + spot.slice(1), group: 'side', section, detail: isPause ? PAUSED : isUnseen(recruit) ? `${how} ${UNSEEN}` : how,
            done: { bit: { set: SUIKODEN2_JOINED_SET, index: who, mask: SUIKODEN2_JOINED.here } }, when: isThere,
        };
    });
});
