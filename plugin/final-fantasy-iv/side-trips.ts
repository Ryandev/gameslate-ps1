import type { Catalogue, CatalogueMission, Condition } from '@mabelguide/sdk';
import { ffivAnyOf, ffivHappened, ffivOwns } from './marks.js';
import { findFfivWayIn } from './ways-in.js';

/* What the story never asks for: the summons that are won, the tails, the best weapons. In our own words. */
interface Side {
    /** Never changes once released. */
    readonly id: string;
    readonly title: string;
    readonly section: string;
    readonly where: string;
    /** The place, for its pin on a World Map. */
    readonly at: string;
    readonly needs?: string;
    readonly reward?: string;
    readonly detail: string;
    readonly done: Condition;
    /** The marks from which it can be done, so may be told. */
    readonly from: readonly number[];
    /** The mark from which it is lost for good. */
    readonly lost?: number;
}

const [MURASAME, MASAMUNE, HOLY_LANCE, RAGNAROK, ADAMANT_ARMOR] = [47, 48, 40, 63, 154];

/** With it the airship can leave the world under the ground, where the story holds everybody until then. */
const DRILL = 0x3d;

const SUMMONS = 'Summons to win';
const FRIEND = 'An old friend';
const TAILS = 'The collector and the smith';
const GUARDED = 'Guarded weapons';

export const FFIV_SIDES: readonly Side[] = [
    { id: 'odin', section: SUMMONS, title: 'Meet who waits below the king’s castle', where: 'Castle Baron, East Tower, B2F', at: 'castle-baron', from: [DRILL, 0x3f], done: ffivHappened(0x08), reward: 'Odin', detail: 'He has only so much patience: once his sword is up, one blow ends it. Lightning hurts him far more than anything else, so use your strongest from the first turn.' },
    { id: 'asura', section: SUMMONS, title: 'Ask the queen in the library', where: 'Land of Summons, the library, all the way down', at: 'cave-of-summons', from: [0x3f], done: ffivHappened(0x44), reward: 'Asura', needs: 'Rydia', detail: 'The cave’s floor hurts to walk on: cast Float first. She heals herself each turn. Put Wall on her: then her healing lands on you.' },
    { id: 'leviatan', section: SUMMONS, title: 'Then ask the king', where: 'Land of Summons, beside the queen', at: 'cave-of-summons', from: [0x44], done: ffivHappened(0x45), reward: 'Leviatan', needs: 'Rydia', detail: 'His wave hits everybody, and slows you. Lightning hurts him most. Keep one person healing all of you.' },
    { id: 'bahamut', section: SUMMONS, title: 'Find the king of dragons', where: 'The moon, the cave in the north, B3F', at: 'cave-bahamut', from: [0x47], done: ffivHappened(0x46), reward: 'Bahamut', needs: 'Rydia, and the king of the Land of Summons beaten first', detail: 'He counts down, then hits you all at once. Put Wall on everybody before he is done, and it goes back to him.' },
    { id: 'sylvan_house', section: FRIEND, title: 'Look into a house under the ground', where: 'Under the ground, the northwest corner: the house on the way down', at: 'sylvan-cave', from: [0x39], done: ffivHappened(0x1a), detail: 'Much of the floor there hurts to walk on: cast Float before you go in.' },
    { id: 'pan', section: FRIEND, title: 'Tell his wife', where: 'Fabul, West Tower, 3F', at: 'fabul', from: [0x1a, DRILL], lost: 0x48, done: ffivHappened(0x4d), detail: 'She has something that always worked.' },
    { id: 'wake', section: FRIEND, title: 'Wake him', where: 'Sylvan Cave, the house', at: 'sylvan-cave', from: [0x1a, DRILL], done: ffivAnyOf([0x4e, 0x54]), needs: 'Pan, from his wife', reward: 'Sylph', detail: 'Talk to him and choose the Pan. Too late for that? Go and talk to those who look after him all the same.' },
    { id: 'knife', section: FRIEND, title: 'Take the Pan back', where: 'Fabul, West Tower, 3F', at: 'fabul', from: [0x4e], lost: 0x48, done: ffivHappened(0x4f), needs: 'Pan', reward: 'Knife, the strongest thing to throw', detail: 'Talk to her and choose the Pan. Do it before you fight what the last Crystals wake.' },
    { id: 'rat_tail', section: TAILS, title: 'Bring a tail to the collector', where: 'Adamant Grotto, an island in the east', at: 'adamant-grotto', from: [DRILL], done: ffivHappened(0x4a), needs: 'Rat.Tail, from a chest on B4F of the Cave of Summons', reward: 'Adamant', detail: 'Only the hovercraft gets to the cave: carry it there with your first airship. Talk to him, and choose the tail.' },
    { id: 'smith', section: TAILS, title: 'Bring the ore to the smith', where: 'Kokkol’s Smithy, under the ground, in the southeast', at: 'kokkol', from: [0x4a], done: ffivHappened(0x4b), needs: 'Adamant, and the Legend sword from Mt. Ordeals', detail: 'He sleeps upstairs. Take the sword off Cecil first.' },
    { id: 'excalibur', section: TAILS, title: 'Come back for the sword', where: 'Kokkol’s Smithy, 1F', at: 'kokkol', from: [0x4b], done: ffivHappened(0x4c), reward: 'Excalbur', needs: 'The ship from Mysidia', detail: 'He needs time. Go on with the story until that ship is yours.' },
    { id: 'pink_tail', section: TAILS, title: 'Bring him the other tail', where: 'Adamant Grotto', at: 'adamant-grotto', from: [0x48], done: ffivOwns(ADAMANT_ARMOR), needs: 'PinkTail, and the first tail brought', reward: 'Adamant armor, the best there is', detail: 'PinkPuffs leave it, deep in the Lunar Subterrane. They are seldom met and leave it more seldom still: call them with Alarms, and don’t count on it.' },
    { id: 'murasame', section: GUARDED, title: 'The weapon on B3', where: 'Lunar Subterrane, B3', at: 'lunar-subterrane', from: [0x48], done: ffivOwns(MURASAME), reward: 'Murasame, for Edge', detail: 'A white dragon has it, and the ground shakes in that fight: cast Float first.' },
    { id: 'ragnarok', section: GUARDED, title: 'The weapon on B5', where: 'Lunar Subterrane, B5', at: 'lunar-subterrane', from: [0x48], done: ffivOwns(RAGNAROK), reward: 'Ragnarok, for Cecil', detail: 'It opens with its strongest attack. Go in with full HP, and heal everybody on your first turn.' },
    { id: 'holy_lance', section: GUARDED, title: 'The weapon on B7', where: 'Lunar Subterrane, B7, the middle room', at: 'lunar-subterrane', from: [0x48], done: ffivOwns(HOLY_LANCE), reward: 'HolyLnce, for Kain', detail: 'It counts everybody down to their end. Arrows and spears hurt it most: be quick, and raise who falls.' },
    { id: 'masamune', section: GUARDED, title: 'The weapon further down', where: 'Lunar Core, Upper', at: 'lunar-core', from: [0x48], done: ffivOwns(MASAMUNE), reward: 'Masamune, for Edge', detail: 'Its waves and its breath hit everybody. Keep one person healing all of you each turn.' },
];

/** Where it is gone into; what has no way in from a World Map is only told. */
function ffivWayInPins(place: string): Pick<CatalogueMission, 'pins'> {
    const way = findFfivWayIn(place);
    return way ? { pins: [way] } : {};
}

const missionOf = ({ id, title, section, where, at, needs, reward, detail, done, from, lost }: Side): CatalogueMission => ({
    id: `side_${id}`, title, group: 'side', section, where, detail, done, ...ffivWayInPins(at),
    ...(needs === undefined ? {} : { needsText: needs }),
    ...(reward === undefined ? {} : { reward }),
    ...(lost === undefined ? {} : { failed: ffivHappened(lost) }),
    revealWhen: from.length === 1 ? ffivAnyOf(from) : { all: from.map(ffivHappened) },
});

export const FFIV_SIDE_MISSIONS: Pick<Catalogue, 'missions' | 'missionSections'> = {
    missions: FFIV_SIDES.map(missionOf),
    missionSections: [
        { section: SUMMONS, note: 'Each is a fight, and Rydia can call whom you beat.', revealWhen: ffivHappened(0x3f) },
        { section: FRIEND, note: 'What his wife gives at the end can be missed for good: see it through before you go up against what the last Crystals wake.', revealWhen: ffivHappened(0x39) },
        { section: TAILS, revealWhen: ffivHappened(DRILL), note: 'One wants tails, the other wants a kind of ore.' },
        { section: GUARDED, revealWhen: ffivHappened(0x48), note: 'Each lies in the open, and something keeps it. Save first.' },
    ],
};
