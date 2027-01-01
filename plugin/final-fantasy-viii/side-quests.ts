import { guard, type Catalogue, type CatalogueMission, type Condition } from '@mabelguide/sdk';
import { FF8_CARDS, FF8_GUARDIANS, FF8_ITEMS } from './names.js';
import { ff8CardId, FF8_MARKS_SET, ff8FieldLocation, ff8WayInPinId } from './places.js';
import { FF8_TOWNS_SHUT } from './steps.js';
import { ff8Before, FF8_WAYS, ff8WorldsBy } from './world-ways.js';

/*
 * What the story never asks for, and what in the save says it is done. A mark is a variable of the save and a bit of
 * it, as the disc's scripts set it (`fields.disc.test.ts` finds each set in the field named here).
 */
export interface Ff8Mark {
    readonly variable: number;
    readonly bit: number;
    /** The field whose script sets it. */
    readonly field: number;
    /** It has no mark on the Map: nothing in the field's files says where it is, or it is set far from where the quest begins. */
    readonly isUnplaced?: true;
    /** When it is there, for what is away at times or goes though the quest isn't lost. */
    readonly stays?: readonly Omit<Ff8Stay, 'field'>[];
}
/** Where somebody is, from one count of the story until another; with none, for as long as their line. */
export interface Ff8Stay {
    readonly field: number;
    readonly from?: number;
    readonly until?: number;
}
interface Side {
    /** Never changes once released. */
    readonly id: string;
    readonly title: string;
    readonly where: string;
    readonly needs?: string;
    readonly reward?: string;
    readonly detail?: string;
    /** Any one of these set says it is done; every one, where `needsAll`. */
    readonly marks?: readonly Ff8Mark[];
    readonly needsAll?: true;
    /** What says it is done besides a mark. */
    readonly done?: Condition;
    /** The story's count from which it can be done, so may be told. */
    readonly from: number;
    /** From this count on there is no way back to it. */
    readonly lostFrom?: number;
    /** What it is by on the Map: a way in on the World Map, or a find in a field. */
    readonly way?: number;
    readonly find?: { readonly field: number; readonly key: string };
    /** The fight it is done in, by the boss's own mark. */
    readonly boss?: { readonly field: number; readonly id: string };
    /** Whom to play cards with, and where they are when: `items.disc.test.ts` finds each there, and the way in open. */
    readonly who?: { readonly name: string; readonly at: readonly Ff8Stay[] };
    /** What the quest begins with, where the marks that say it is done are set further on. */
    readonly begins?: Ff8Mark;
    /** What takes this line's place from a later count on: its words would tell too much before. */
    readonly later?: Pick<Side, 'title' | 'where' | 'detail' | 'from'> & Pick<Side, 'needs' | 'way' | 'who'>;
}
interface Section {
    readonly section: string;
    readonly note: string;
    readonly from: number;
    readonly sides: readonly Side[];
}

/** A bit that a scene sets as somebody comes out, and the win takes another away again. */
export const ff8CameOutAndFell = (cameOut: Condition, stands: Condition): Condition => ({ all: [cameOut, { not: stands }] });
const fromStory = (gte: number): Condition => ({ counter: 'story', gte });
const mark = (variable: number, bit: number, field: number): Ff8Mark => ({ variable, bit, field });
const unplaced = (variable: number, bit: number, field: number): Ff8Mark => ({ variable, bit, field, isUnplaced: true });
export const ff8MarkOf = ({ variable, bit }: Pick<Ff8Mark, 'variable' | 'bit'>): Condition => ({ bit: { set: FF8_MARKS_SET, index: variable, mask: bit } });
const numberOf = (names: readonly string[], name: string): number => {
    const at = names.indexOf(name);
    guard(at >= 0, () => `the game has no ${name}`);
    return at;
};
export const ff8Joined = (name: string): Condition => ({ has: `guardian_${numberOf(FF8_GUARDIANS, name)}` });
const held = (name: string): Condition => ({ has: `item_${numberOf(FF8_ITEMS, name)}` });
/** The game also keeps a list of the rare ones once won, which no run has shown. */
const heldCard = (name: string): Condition => ({ has: ff8CardId(numberOf(FF8_CARDS, name)) });

/* when each can first be done, by the story's count */
const [EXAM_CAR, NEW_ROOM, ORDERS, TIMBER] = [40, 175, 180, 235];
const [TOWNS, DELING, TOMB] = [290, 350, 351];
const [CLUB_OPEN, FH, MOVING, TRABIA] = [570, 640, 750, 760];
const [DISC_3, WHITE_SHIP, ESTHAR, LABORATORY, MOON] = [900, 1300, 2000, 2145, 2502];
const SHIP = 3167;
const CASTLE = 4020;
/** Past the first of the castle's guardians, who stands in the way of everybody. */
const CASTLE_OPEN = 4050;
/* and when it is over */
const shut = { lostFrom: FF8_TOWNS_SHUT };
const PRISON = { from: 420, lostFrom: 450 };
const [FIRST_TRAIN, FIRST_VISIT_OVER] = [216, 655];
const AGAIN = 'There is a second chance near the very end.';

const DRAW = 'Somebody with the Draw command';
const GUARDIANS: readonly Side[] = [
    { id: 'desk', title: 'Look at your own desk', where: 'Balamb Garden, the classroom', reward: 'Quezacotl and Shiva', from: 0, done: { all: [ff8Joined('Quezacotl'), ff8Joined('Shiva')] }, detail: 'Use the study panel before you leave for the Fire Cavern.' },
    { id: 'siren', boss: { field: 314, id: 'tower' }, title: 'Draw from the last enemy on the tower', where: 'Dollet, the top of the tower', needs: DRAW, reward: 'Siren', from: 95, done: ff8Joined('Siren'), detail: `Look for her name in its list when you Draw, before you win. ${AGAIN}` },
    { id: 'diablos', title: 'Fight what is in the headmaster’s lamp', where: 'Anywhere', needs: 'His lamp, had only before your first ride on a train', reward: 'Diablos', from: ORDERS, done: ff8Joined('Diablos'), detail: 'Save first, then use the lamp from the menu. Wind hurts him, and blinding him stops his plain blows. He takes a share of the HP you have left, so nobody falls to that alone.' },
    { id: 'brothers', boss: { field: 791, id: 'brothers' }, title: 'Go through the whole tomb', where: 'Tomb of the Unknown King', reward: 'Brothers', from: TOMB, way: 9, done: ff8Joined('Brothers'), detail: 'Turn right wherever the way parts, and you come to all three rooms: beat what stands in the first, pull the chain in the second, and look at the wheel in the third. Then go left to the middle. Cast Float on the two of them there, for the ground heals them. Earth heals the big one.' },
    { id: 'carbuncle', boss: { field: 767, id: 'iguions' }, title: 'Draw from the two in the residence', where: 'Deling City, the president’s residence', needs: DRAW, reward: 'Carbuncle', from: 384, done: ff8Joined('Carbuncle'), detail: `Draw it from either before the last one falls. ${AGAIN}` },
    { id: 'leviathan', boss: { field: 189, id: 'master' }, title: 'Draw from the Garden’s master', where: 'Balamb Garden, the lowest floor', needs: DRAW, reward: 'Leviathan', from: 570, done: ff8Joined('Leviathan'), detail: `His own list has it once his shell is open. ${AGAIN}` },
    { id: 'pandemona', boss: { field: 109, id: 'balamb' }, title: 'Draw from the second in the hotel', where: 'Balamb, before the hotel', needs: DRAW, reward: 'Pandemona', from: MOVING, done: ff8Joined('Pandemona'), detail: `She has it in the fight against both of them. ${AGAIN}` },
    { id: 'cerberus', boss: { field: 685, id: 'cerberus' }, title: 'Fight the great dog', where: 'Galbadia Garden, the main hall', reward: 'Cerberus', from: 892, done: ff8Joined('Cerberus'), detail: `It can be walked round, so speak to it. Triple can be drawn from it. ${AGAIN}` },
    { id: 'alexander', boss: { field: 688, id: 'auditorium' }, title: 'Draw from the last enemy in the auditorium', where: 'Galbadia Garden, the auditorium', needs: DRAW, reward: 'Alexander', from: 895, done: ff8Joined('Alexander'), detail: `Have somebody ready to Draw as the second fight begins. ${AGAIN}` },
    { id: 'odin', boss: { field: 277, id: 'odin' }, title: 'Reach the throne in the ruins in time', where: 'Centra Ruins', reward: 'Odin comes to some fights by himself', from: MOVING, way: 16, marks: [mark(358, 0x20, 277)], detail: 'You have twenty minutes. Light both orbs, take the eye out of the statue halfway up, and put it into the one at the very top for a number. Take both eyes down again to the first statue, and give it that number. He does nothing until the time is up: win before then.' },
    { id: 'tonberry', title: 'Beat twenty Tonberries', where: 'Centra Ruins', reward: 'Tonberry', from: MOVING, way: 16, done: ff8Joined('Tonberry'), detail: 'They are all over the first rooms. Their king comes right after the twentieth, so save after the eighteenth. The count is kept if you go out for more time.' },
    { id: 'doomtrain', title: 'Call the train with a ring', where: 'The ring lies in Tears’ Point; use it anywhere', needs: 'Solomon Ring, and six each of Malboro Tentacle, Steel Pipe and Remedy+', reward: 'Doomtrain', from: ESTHAR, way: 31, done: ff8Joined('Doomtrain'), detail: 'Tentacles come from Malboros or their cards, pipes from Wendigos, and Remedy+ from the ability Med LV Up.' },
    { id: 'cactuar', title: 'Catch the giant in the desert', where: 'Cactuar Island, off the south-east of Esthar', reward: 'Cactuar', from: SHIP, done: ff8Joined('Cactuar'), detail: 'It ducks under the sand and comes up again: walk into it. Water hurts it most. Its needles always do 10,000, so one of you falls each time. Be quick, for it runs when it is weak.' },
    { id: 'bahamut', boss: { field: 846, id: 'bahamut' }, title: 'Walk to the light under the sea', where: 'Deep Sea Research Center, the far south-west corner of the world', reward: 'Bahamut', from: SHIP, way: 21, done: ff8Joined('Bahamut'), detail: 'Walk only while the light is out. It asks three things: say that you don’t want to fight, then never, and at the last question move down past the two answers to a third that isn’t shown. Two dragons come before it, and ice and holy magic hurt them. Nothing hurts the last one more than the rest, and thunder and wind do nothing to it.' },
    { id: 'eden', title: 'Go to the bottom of the sea', where: 'Deep Sea Deposit, under the Research Center', needs: 'The first fight there won; Zell is a help', reward: 'Eden', from: SHIP, way: 21, done: ff8Joined('Eden'), detail: `Fly off and land again, and a way down opens. Use one unit of steam on each floor and keep ten for the last panel; with Zell along there are enough. Draw the Guardian Force from what waits there. It is as strong as anything in the game. ${AGAIN}` },
];

const WEAPONS = (names: string): string => `The weapons in it: ${names}. The shop makes them without it too.`;
const SOLD = 'Esthar’s book shop sells it too, once a Guardian Force knows Familiar.';
const MAGAZINES: readonly Side[] = [
    { id: 'weapons_march', boss: { field: 314, id: 'tower' }, title: 'The March weapons magazine', where: 'Dollet, left by the last enemy on the tower', reward: 'Weapons Mon Mar', from: 95, done: held('Weapons Mon Mar'), detail: `${WEAPONS('Revolver, Metal Knuckle, Flail and Chain Whip')}` },
    { id: 'weapons_april', title: 'The April weapons magazine', where: 'Balamb Garden, your own room', reward: 'Weapons Mon Apr', from: NEW_ROOM, ...shut, find: { field: 245, key: 'other_12_0' }, marks: [mark(450, 2, 245)], done: held('Weapons Mon Apr'), detail: `By the bed. ${WEAPONS('Shear Trigger, Maverick, Pinwheel and Valiant')}` },
    { id: 'weapons_may', title: 'The May weapons magazine', where: 'Deling City, the sewers', reward: 'Weapons Mon May', from: 376, ...shut, way: 8, marks: [unplaced(339, 0x40, 764)], done: held('Weapons Mon May'), detail: `Down the manhole by the crates outside the residence. ${WEAPONS('Cutting Trigger, Valkyrie, Ulysses and Slaying Tail')}` },
    { id: 'weapons_june', boss: { field: 776, id: 'base_gate' }, title: 'The June weapons magazine', where: 'Missile Base, left by the machine at the gate', reward: 'Weapons Mon Jun', from: 470, done: held('Weapons Mon Jun'), detail: `${WEAPONS('Flame Saber, Gauntlet, Morning Star and Red Scorpion')}` },
    { id: 'weapons_july', title: 'The July weapons magazine', where: 'Balamb Garden, the training center', reward: 'Weapons Mon Jul', from: MOVING, ...shut, find: { field: 215, key: 'other_9_0' }, marks: [mark(450, 4, 215)], done: held('Weapons Mon Jul'), detail: `Take the right-hand way at the fork. It may not lie there before disc 3. ${WEAPONS('Twin Lance, Rising Sun, Bismarck and Crescent Wish')}` },
    { id: 'weapons_august', title: 'The August weapons magazine', where: 'Trabia Garden, just inside the gate', reward: 'Weapons Mon Aug', from: MOVING, ...shut, way: 19, marks: [mark(642, 2, 886)], done: held('Weapons Mon Aug'), detail: `Beside the statue. ${WEAPONS('Punishment, Ehrgeiz, Cardinal and Save the Queen')}` },
    { id: 'weapons_first', title: 'The very first weapons magazine', where: 'Lunatic Pandora Laboratory, in the dream there', reward: 'Weapons Mon 1st', from: 1750, lostFrom: 1900, marks: [unplaced(538, 0x80, 470)], done: held('Weapons Mon 1st'), detail: `Look on the floor while you are the soldier. ${WEAPONS('Shooting Star, Exeter, Strange Vision and Lion Heart, the best there are')}` },
    { id: 'combat_1', title: 'Zell’s first new move', where: 'D-District Prison, in a cell', reward: 'Combat King 001', ...PRISON, find: { field: 965, key: 'other_8_0' }, marks: [mark(451, 1, 965)], done: held('Combat King 001'), detail: `Ask in the cells on each floor.` },
    { id: 'combat_3', title: 'Zell and the girl with the pigtail', where: 'Balamb', needs: 'Zell in the party', reward: 'Combat King 003', from: MOVING, ...shut, way: 1, find: { field: 108, key: 'line_1_5' }, marks: [mark(660, 0x40, 108)], done: held('Combat King 003'), detail: `Speak to the girl at the town’s entrance; go in and out until she is there. Then see Zell’s mother, and spend a night at the hotel. On disc 3 at the latest.` },
    { id: 'combat_4', title: 'A soldier’s thanks', where: 'Esthar, in the streets', reward: 'Combat King 004', from: ESTHAR, ...shut, way: 26, marks: [mark(683, 4, 408)], done: held('Combat King 004'), detail: `Speak to the wounded soldier once the monsters are in the city. ${SOLD}` },
    { id: 'combat_5', title: 'Zell’s last new move', where: 'Lunatic Pandora', needs: 'The first old key, had only in the dream in the caves on disc 1', reward: 'Combat King 005', from: 3800, find: { field: 395, key: 'other_9_0' }, marks: [mark(451, 2, 395)], done: held('Combat King 005'), detail: `Behind the door that the key opens. ${SOLD}` },
    { id: 'pets_1', title: 'A magazine for the dog, from the train', where: 'Timber, the last cabin of the Forest Owls’ train', reward: 'Pet Pals Vol.2', from: TIMBER, lostFrom: 280, find: { field: 895, key: 'line_1_0' }, marks: [mark(536, 0x40, 895)], done: held('Pet Pals Vol.2'), detail: 'Beside the bed. Use it from the menu and the dog learns something new. The pet shop in Timber sells more of them.' },
    { id: 'occult_1', title: 'The first strange magazine', where: 'Balamb Garden, the library', reward: 'Occult Fan I', from: ORDERS, ...shut, find: { field: 147, key: 'line_0_3' }, marks: [mark(661, 2, 147)], detail: 'Look along the shelves. The four of them tell of a train and of things in the sky.' },
    { id: 'occult_2', title: 'The second strange magazine', where: 'Dollet Pub, the owner’s own room', needs: 'The owner beaten at cards in the pub', reward: 'Occult Fan II', from: TOWNS, ...shut, way: 3, marks: [mark(536, 0x80, 337)], detail: 'He shows you his room. Search the pile by the door; go out and in, and search again, until it is there.' },
    { id: 'occult_3', title: 'The third strange magazine', where: 'Fishermans Horizon, the Master Fisherman', reward: 'Occult Fan III', from: FH, lostFrom: FIRST_VISIT_OVER, way: 12, marks: [unplaced(606, 1, 613)], detail: 'He sits by the water tanks on the way in. Speak to him until he falls asleep, find him in the town after, and say that you are sorry.' },
    { id: 'occult_4', title: 'The fourth strange magazine', where: 'Esthar, the Presidential Palace', reward: 'Occult Fan IV', from: ESTHAR, ...shut, way: 27, marks: [unplaced(681, 0x40, 533)], detail: 'Speak to one of the guards in the hall a few times: he drops it.' },
    { id: 'girl_magazine', title: 'Something for Zone', where: 'Timber, the editors’ office', reward: 'Shiva Card', from: TOWNS, ...shut, way: 4, marks: [unplaced(539, 0x20, 851)], detail: 'A magazine lies in the front room of the office. Keep it for him: you meet him again much later. Don’t take his money for it.' },
];

const CLUB = 'Balamb Garden';
/* each from the count their own script first lets them in at */
const CLUB_MEMBERS: readonly Side[] = [
    { id: 'club_first_cards', title: 'Take the student’s old cards', where: 'Balamb Garden, by the lift on the second floor', reward: 'Seven cards', from: 0, lostFrom: FIRST_TRAIN, marks: [mark(474, 1, 137)], detail: 'Speak to him on your way from the classroom.' },
    { id: 'club_jack', title: 'Beat the club’s Jack', where: `${CLUB}, by the directory`, needs: 'Some fifteen games won in the Garden', from: CLUB_OPEN, ...shut, marks: [mark(477, 1, 167)] },
    { id: 'club_joker', title: 'Beat the club’s Joker', where: `${CLUB}, the training center`, needs: 'Any member of the club beaten, and the Battle Meter, had only before your first ride on a train', reward: 'He also has the Leviathan Card', from: CLUB_OPEN, ...shut, marks: [mark(460, 4, 217)], detail: 'Take the right-hand way at the fork. He isn’t always there: go out and in. Without the Meter a win isn’t ticked.' },
    { id: 'club_club', title: 'Beat the club’s Club', where: `${CLUB}, the hall by the dormitory`, needs: 'Jack beaten', from: CLUB_OPEN, ...shut, marks: [mark(477, 2, 174)], detail: 'He walks past now and then.' },
    { id: 'club_diamond', title: 'Beat the club’s two Diamonds', where: `${CLUB}, by the directory`, needs: 'Club beaten', from: CLUB_OPEN, ...shut, marks: [{ ...mark(477, 0x10, 167), stays: [{ until: 612 }, { from: 613 }] }], detail: 'The two girls who stood with Jack.' },
    { id: 'club_spade', title: 'Beat the club’s Spade', where: `${CLUB}, by the lift on the second floor`, needs: 'The Diamonds beaten', from: CLUB_OPEN, ...shut, marks: [mark(477, 4, 137)], detail: 'You know him: he gave you your first cards.' },
    { id: 'club_heart', title: 'Beat the club’s Heart', where: `${CLUB}, the bridge`, needs: 'Spade beaten', reward: 'She also has the Carbuncle Card', from: MOVING, ...shut, marks: [unplaced(477, 8, 257)], detail: 'It is Xu.' },
    { id: 'club_king', title: 'Find out who the King is', where: `${CLUB}, your own room`, needs: 'Spade beaten, then a game asked of Dr. Kadowaki', from: MOVING, ...shut, marks: [mark(475, 0x20, 245)], detail: 'Rest in your room until somebody wakes you. With all of them beaten, the club comes along on disc 4 and plays for rare cards.' },
];

const card = (id: string, name: string, rest: Omit<Side, 'id' | 'done' | 'reward'>): Side => ({ id: `card_${id}`, reward: `${name} Card`, done: heldCard(name), ...rest });
const QUEEN = 'Let the Queen of Cards win the one named here from you. Dollet must be her next town: save first, for where she goes is chance. Ask her about her father there.';
const RARE_CARDS: readonly Side[] = [
    card('quistis', 'Quistis', { who: { name: 'Quistis’s admirer', at: [{ field: 156 }] }, title: 'Play her admirer in the cafeteria', where: 'Balamb Garden, the cafeteria', from: 0, detail: 'Three of them sit together at the back.' }),
    card('minimog', 'MiniMog', { who: { name: 'The boy who runs about', at: [{ field: 165, until: 482 }, { field: 167, from: 482, until: 571 }, { field: 171, from: 502 }, { field: 174, until: 482 }] }, title: 'Play the boy who runs round the hall', where: 'Balamb Garden, the hall', from: 0, detail: 'Stand in his way, and press Square.' }),
    card('zell', 'Zell', { who: { name: 'Zell’s mother', at: [{ field: 114 }] }, title: 'Play Zell’s mother', where: 'Balamb, the Dincht’s', from: NEW_ROOM, way: 1 }),
    card('seifer', 'Seifer', { who: { name: 'The headmaster', at: [{ field: 251, until: 195 }, { field: 251, from: 196, until: 556 }, { field: 258, from: 556, until: 571 }, { field: 258, from: 631, until: 659 }] }, title: 'Play the headmaster', where: 'Balamb Garden, his office', from: ORDERS, detail: 'He has it from the morning of your first job. He isn’t always in.', later: { from: 912, title: 'Visit the old headmaster for a game of cards', where: 'Edea’s House', way: 18, detail: 'He has left the Garden for good.' } }),
    card('angelo', 'Angelo', { who: { name: 'Watts', at: [{ field: 892, until: 280 }] }, title: 'Play Watts', where: 'The Forest Owls’ train', from: TIMBER, detail: 'If you leave the train without it, there is a second chance much later.', later: { from: WHITE_SHIP, title: 'Find Watts again on the white ship', where: 'White SeeD Ship', way: 17, who: { name: 'Watts', at: [{ field: 849 }] }, detail: 'He still has it, if you never won it.' } }),
    card('siren', 'Siren', { who: { name: 'The pub’s owner', at: [{ field: 336 }] }, title: 'Play the pub’s owner in Dollet', where: 'Dollet Pub', needs: 'The owner beaten in the pub first', from: TOWNS, way: 3, detail: 'He plays it in his own room.' }),
    card('rinoa', 'Rinoa', { title: 'Play the general', where: 'Deling City, Caraway’s Mansion', needs: 'Ifrit Card', from: DELING, way: 8, detail: 'He wants the Ifrit Card: lose it to him, and he plays the other.', later: { from: FH, title: 'Win a card from the general, and yours back', where: 'Deling City, Caraway’s Mansion', needs: 'Ifrit Card', way: 8, detail: 'He wants the Ifrit Card: lose it to him, and he plays the other. Martine in Fishermans Horizon has the first one then.' } }),
    card('quezacotl', 'Quezacotl', { who: { name: 'The mayor', at: [{ field: 637, until: 643 }, { field: 637, from: 744 }] }, title: 'Play the mayor on the sea', where: 'Fishermans Horizon, the Mayor’s Residence', from: 641, way: 12 }),
    card('pandemona', 'Pandemona', { who: { name: 'The hotel’s owner', at: [{ field: 112 }] }, title: 'Play the hotel’s owner in Balamb', where: 'Balamb, outside the hotel', from: TRABIA, way: 1, detail: 'Once the town is free.' }),
    card('selphie', 'Selphie', { title: 'Play Selphie’s friend by the fountain', where: 'Trabia Garden', from: TRABIA, way: 19 }),
    card('edea', 'Edea', { title: 'Play the one behind the house', where: 'Edea’s House', from: 1104, way: 18, detail: 'The rules there are hard, so save first.' }),
    card('laguna', 'Laguna', { who: { name: 'Ellone', at: [{ field: 865, until: 2560 }] }, title: 'Play Ellone', where: 'Lunar Base, her room', from: 2534, detail: 'Nobody comes back here later.' }),
    card('alexander', 'Alexander', { who: { name: 'Piet', at: [{ field: 861, until: 2504 }, { field: 862, from: 2505, until: 2550 }] }, title: 'Play Piet', where: 'Lunar Base', from: MOON, detail: 'Nobody comes back here later. The Queen of Cards will want it.' }),
    card('ward', 'Ward', { who: { name: 'Doctor Odine', at: [{ field: 524, until: 3600 }, { field: 524, from: 3604 }] }, title: 'Play Dr. Odine', where: 'Esthar, his laboratory or the palace', from: LABORATORY, way: 26 }),
    card('squall', 'Squall', { who: { name: 'The president', at: [{ field: 834, until: 3900 }] }, title: 'Play the president', where: 'Aboard the ship', from: 3606, detail: 'Once he has told you everything and come aboard.' }),
    card('gilgamesh', 'Gilgamesh', { title: 'Play the King of the club', where: 'Balamb Garden', needs: 'The King found out', from: MOVING, detail: 'She has it once you know who she is; some say the one before her has it too.' }),
    card('chicobo', 'Chicobo', { title: 'Finish all the chocobo forests', where: 'The Chocobo Sanctuary, east of Trabia', needs: 'Every forest done', from: MOVING, way: 36, detail: 'It is lent to you for good there.' }),
    card('kiros', 'Kiros', { title: 'Make the Queen’s father a first new card', needs: 'MiniMog Card', where: 'The Queen of Cards; then the man in black in Deling City’s shopping street', from: DELING, way: 8, detail: QUEEN }),
    card('irvine', 'Irvine', { title: 'Make him a second new card', needs: 'Sacred Card', where: 'The Queen of Cards; then the mayor’s wife in Fishermans Horizon', from: FH, way: 12, detail: QUEEN }),
    card('chubby', 'Chubby Chocobo', { title: 'Make him a third new card', needs: 'Chicobo Card', where: 'The Queen of Cards; then the man on the bench in Balamb Garden', from: MOVING, detail: QUEEN }),
    card('doomtrain', 'Doomtrain', { title: 'Make him a fourth new card', needs: 'Alexander Card, won only in Lunar Base', where: 'The Queen of Cards; then the pub’s owner in Timber', from: MOON, way: 4, detail: `${QUEEN} He seldom plays it.` }),
    card('phoenix', 'Phoenix', { title: 'Make him the last new card', needs: 'Doomtrain Card', where: 'The Queen of Cards; then the aide in Esthar’s palace', from: MOON, way: 27, detail: QUEEN }),
    card('pupu', 'PuPu', { title: 'Give a small visitor what he wants', where: 'Many places; last the crater where Balamb Garden stood', needs: 'Five Elixirs', from: SHIP, detail: 'Walk about near Winhill, on Timber’s Mandy Beach, in Trabia’s Heath Peninsula and in the Kashkabald Desert, until something flies past in each. Beat it above the Chocobo Sanctuary, then go to the crater. Use the Elixirs on him, and never hit him.' }),
];

const maniacs = (id: string, title: string, rest: Omit<Side, 'id' | 'title'>): Side => ({ id: `maniacs_${id}`, title: `The copy ${title}`, ...rest });
const MANIACS: readonly Side[] = [
    /* one or the other: each takes itself away once either is had, and the one in the yard goes with your first train */
    maniacs('balamb_hotel', 'in Balamb', { where: 'Balamb, the hotel room; until your first job also the station yard', from: EXAM_CAR, ...shut, way: 1, marks: [mark(304, 1, 110), { ...mark(304, 2, 104), stays: [{ until: 233 }] }] }),
    maniacs('timber_office', 'at the editors’ in Timber', { where: 'Timber, the editors’ office', from: TIMBER, ...shut, way: 4, marks: [mark(304, 0x10, 904)] }),
    maniacs('timber_hotel', 'in Timber’s hotel', { where: 'Timber, the hotel room', from: TIMBER, ...shut, way: 4, marks: [mark(304, 0x20, 901)] }),
    maniacs('dollet_pub', 'in Dollet’s pub', { where: 'Dollet, upstairs in the pub', from: TOWNS, ...shut, way: 3, marks: [mark(304, 4, 336)] }),
    maniacs('dollet_hotel', 'in Dollet’s hotel', { where: 'Dollet, the hotel room', from: TOWNS, ...shut, way: 3, marks: [mark(304, 8, 319)] }),
    maniacs('deling', 'in the hotel in the capital', { where: 'Deling City, the hotel room', from: DELING, ...shut, way: 8, marks: [mark(304, 0x40, 737)] }),
    maniacs('fh_house', 'in the workman’s house on the sea', { where: 'Fishermans Horizon, the Grease Monkey’s house', from: FH, ...shut, way: 12, marks: [mark(304, 0x80, 617)] }),
    maniacs('fh_hotel', 'in the hotel on the sea', { where: 'Fishermans Horizon, the hotel room', from: FH, ...shut, way: 12, marks: [mark(305, 1, 616)] }),
    maniacs('trabia', 'by the graves in the snow', { where: 'Trabia Garden, the graves', from: MOVING, ...shut, way: 19, marks: [mark(305, 2, 887)] }),
    maniacs('centra', 'before the ruins', { where: 'Centra Ruins, right at the entrance', from: MOVING, way: 16, marks: [unplaced(305, 4, 286)] }),
    maniacs('shumi', 'in the craftsman’s house in the north', { where: 'Shumi Village, the Artisan’s house', from: MOVING, ...shut, way: 20, marks: [mark(305, 8, 942)] }),
    maniacs('house', 'in the house by the sea', { where: 'Edea’s House, the bedroom', from: DISC_3, ...shut, way: 18, marks: [mark(305, 0x10, 502)] }),
    maniacs('white_ship', 'on the white ship', { where: 'White SeeD Ship, the deck', from: WHITE_SHIP, ...shut, way: 17, marks: [mark(305, 0x20, 851)] }),
];

const forest = (id: string, name: string, where: string, way: number, dug: Ff8Mark, detail: string): Side => ({ id: `forest_${id}`, title: name, where, from: MOVING, way, marks: [dug], detail });
const FORESTS: readonly Side[] = [
    forest('beginners', 'The Beginner’s Wood', 'The snow west of Trabia, in the north', 33, unplaced(616, 0x80, 287), 'One spot is enough.'),
    forest('basics', 'The Basics Wood', 'The snow south of Shumi Village', 34, unplaced(617, 0x80, 288), 'Bring all three down, then send two of them back up.'),
    forest('roaming', 'The Roaming Wood', 'The south of Trabia', 35, unplaced(618, 0x80, 289), 'Two are there as you come in. Whistle between them first.'),
    forest('solitude', 'The Forest of Solitude', 'The north tip of Centra', 39, unplaced(621, 0x80, 292), 'The boy stands on the spot to dig: ask him for a card game and he moves.'),
    forest('fun', 'The Forest of Fun', 'The north-west of Centra', 38, unplaced(622, 0x80, 293), 'One hides behind another.'),
    forest('enclosed', 'The Enclosed Wood', 'The south-east of Centra', 37, unplaced(620, 0x80, 291), 'It can be reached on a chocobo through the shallows.'),
];

const ERRANDS: readonly Side[] = [
    { id: 'battle_meter', title: 'Ask the headmaster for the Battle Meter', where: 'Balamb Garden, his office', from: 196, lostFrom: FIRST_TRAIN, marks: [mark(460, 1, 251)], detail: 'A card player asks for it later.' },
    { id: 'dog_and_bone', title: 'Find the dog’s three hiding places', where: 'Dollet, the painter’s house', needs: 'The Queen of Cards at her Dollet home, and a question about her father', reward: 'A Potion, a Phoenix Down and a Soft; from disc 3 an X-Potion, a Mega Phoenix and an Elixir', from: TOWNS, ...shut, way: 3, marks: [unplaced(534, 4, 331), unplaced(534, 0x10, 343), unplaced(534, 0x40, 341)], begins: mark(534, 1, 341), needsAll: true, detail: 'Follow her son into the house and look at the painting, then look for the dog out in the streets. Do it three times. It pays to wait for disc 3.' },
    { id: 'winhill_vase', title: 'Put the vase together', where: 'Winhill, the mansion', needs: 'Quistis or Irvine, for the first piece', reward: 'Holy Stone', from: MOVING, ...shut, way: 14, marks: [mark(664, 1, 664)], detail: 'Ask the man on the stairs. The pieces: from the armour there, with one of those two along; under the flowers of the flower shop; from the cat in the pub, after the flowers downstairs; and from the chicobo that crosses the road.' },
    { id: 'shumi_statue', title: 'Bring the sculptor five stones', where: 'Shumi Village', reward: 'Phoenix Pinion', from: MOVING, ...shut, way: 20, marks: [unplaced(608, 0x80, 935)], detail: 'Blue in the workshop itself, Wind between the houses near the lift, Life at the roots by the Elder’s house, Shadow outside by the dome, Water in the Artisan’s kitchen sink.' },
    { id: 'shumi_hand', title: 'Help the statue get its hand', where: 'Shumi Village and Fishermans Horizon', needs: 'The stones first; then go out and come back', reward: 'Status Guard', from: MOVING, ...shut, way: 20, marks: [unplaced(606, 0x40, 935)], detail: 'Speak to the attendant, the Elder and the Artisan, then to the Grease Monkey in Fishermans Horizon, and go back to the Elder.' },
];

const guardian = (id: string, field: number, title: string, room: string, rest: Omit<Side, 'id' | 'title' | 'where' | 'from' | 'boss' | 'reward'>): Side =>
    ({ id, boss: { field, id }, title, where: `The last castle, ${room}`, reward: 'One seal undone', from: CASTLE_OPEN, ...rest });
const castleMark = (bit: number, field: number): Pick<Side, 'marks'> => ({ marks: [mark(372, bit, field)] });
const stands = (bit: number): Condition => ff8MarkOf({ variable: 372, bit });
/* nobody has to fight these seven (`guide.disc.test.ts` walks past them) */
const CASTLE_GUARDIANS: readonly Side[] = [
    guardian('tri_point', 592, 'See what waits in the cellar', 'the wine cellar', { ...castleMark(0x08, 592), detail: 'The great lamp in the gallery falls as you cross it. Look for the door in the floor where it lands.' }),
    guardian('trauma', 557, 'Find the name of the great painting', 'the art gallery', { done: ff8CameOutAndFell(ff8MarkOf({ variable: 375, bit: 0x08 }), stands(0x10)), detail: 'Look down at the clock from the upper floor, and at what the small paintings are called. Three of their names make the one you want.' }),
    guardian('red_giant', 572, 'Take the key in the cell', 'the prison', { done: ff8CameOutAndFell(ff8MarkOf({ variable: 373, bit: 0x08 }), stands(0x40)), detail: 'The door shuts behind you. The key is with the one who sits there.' }),
    guardian('krysta', 586, 'Touch the crystal on the terrace', 'the terrace', { needs: 'Two parties', ...castleMark(0x02, 586), detail: 'One party stands on the green sign in the great hall, and the lamp above holds while the other crosses it.' }),
    guardian('gargantua', 560, 'Look round the armory', 'the armory', { needs: 'The key on the bridge in the clock tower', ...castleMark(0x20, 560), detail: 'Walk over the bridge, don’t run. If the key falls, look for it down by the flood gate.' }),
    guardian('catoblepas', 587, 'Open all four chests', 'the treasure room', { needs: 'The key in the courtyard', ...castleMark(0x04, 587), detail: 'The key lies on the ground near the fountain, and the door is in the wall of the long passage. Each chest moves the ones beside it: touch each of the four once.' }),
    guardian('tiamat', 564, 'Ride the bell to the far ledge', 'the clock tower', { ...castleMark(0x80, 564), detail: 'Jump on as the bell swings near, and off on the other side.' }),
];

const FIGHTS: readonly Side[] = [
    { id: 'ultima_weapon', boss: { field: 299, id: 'ultima_weapon' }, title: 'Beat what sleeps under the sea', where: 'Deep Sea Deposit', needs: 'The light above it dealt with', reward: 'Ultima Stone, and the Eden Card', from: SHIP, way: 21, marks: [mark(605, 0x20, 299)], detail: 'Draw the Guardian Force from it before you win. One blow of its takes 9,999 HP, so have Phoenix Downs at hand.' },
    { id: 'omega_weapon', boss: { field: 593, id: 'omega_weapon' }, title: 'Ring the bell in the castle', where: 'The last castle, the chapel', needs: 'Two parties', reward: 'Three Stars', from: CASTLE, marks: [mark(374, 0x80, 593)], detail: 'Let the second party ring the bell by the green sign, then run to the chapel with the first in under a minute. It opens with a blow that kills all whose level can be divided by five.' },
    ...CASTLE_GUARDIANS,
];

export const FF8_SIDE_SECTIONS: readonly Section[] = [
    { section: 'Finding Guardian Forces', from: 0, note: 'Those that nobody hands you. One you miss in a fight can be had once more near the very end.', sides: GUARDIANS },
    { section: 'Card quests', from: 0, note: 'The club’s members play in order: beat one and look for the next. It is over with disc 3.', sides: CLUB_MEMBERS },
    { section: 'Rare cards', from: 0, note: 'One of each. The Queen of Cards starts at Balamb’s station; her son in Dollet has what you lost to her. What else you miss, the whole card club plays for on disc 4, once beaten.', sides: RARE_CARDS },
    { section: 'Magazines to find', from: 95, note: 'What each is good for, and where it lies.', sides: MAGAZINES },
    { section: 'Timber Maniacs', from: EXAM_CAR, note: 'Old copies of a travel magazine. Each opens a page to read at the study panel.', sides: MANIACS },
    { section: 'Chocobo forests', from: MOVING, note: 'Whistle for the small ones with Cross, and change the whistle with Square: one finds, the other calls. With only one left on the ground, speak to it. Then ask its mother to dig.', sides: FORESTS },
    { section: 'Errands', from: 196, note: 'The story asks for none of these.', sides: ERRANDS },
    { section: 'Extra fights', from: SHIP, note: 'For a strong party.', sides: FIGHTS },
];
export type Ff8Side = Side;
export const FF8_SIDES: readonly Side[] = FF8_SIDE_SECTIONS.flatMap(s => s.sides);
/* made once: looked through for every card and item, the list was a fifth of what the whole plugin does as it loads (LOAD-01) */
const byReward = new Map<string, Side>();
const byLastOfReward = new Map<string, Side>();
for (const side of FF8_SIDES) {
    const { reward } = side;
    if (reward === undefined) continue;
    const last = reward.slice(reward.lastIndexOf('the ') + 'the '.length);
    if (!byReward.has(reward)) byReward.set(reward, side);
    if (reward.includes('the ') && !byLastOfReward.has(last)) byLastOfReward.set(last, side);
}
/** The first side quest with just this for its reward. */
export const ff8SideFor = (reward: string): Side | undefined => byReward.get(reward);
/** The first with more to say of its reward, and this last: "He also has the …". */
export const ff8SideAlsoFor = (reward: string): Side | undefined => byLastOfReward.get(reward);

type Pins = NonNullable<CatalogueMission['pins']>;
type PinnedSide = Pick<Side, 'id' | 'way' | 'find' | 'boss' | 'who' | 'begins' | 'marks' | 'from' | 'lostFrom'>;
/** Every mark of its own that a side quest has on the Map, in the fields themselves: `quest-marks.ts` draws those that no other list has. */
export const ff8QuestPinId = (id: string, field: number): string => `quest_${id}_f${field}`;
export const ff8WhoPinId = (id: string, field: number): string => `who_${id}_f${field}`;
/** While the count is in the stay, and the quest isn't lost. */
function during({ from, until }: Omit<Ff8Stay, 'field'>): { when?: Condition } {
    const says = [...(from === undefined ? [] : [fromStory(from)]), ...(until === undefined ? [] : [ff8Before(until)])];
    const [only] = says;
    return only === undefined ? {} : { when: says.length === 1 ? only : { all: says } };
}
const earlier = (a: number | undefined, b: number | undefined): number | undefined => (a === undefined || b === undefined ? (a ?? b) : Math.min(a, b));
/** Where they are, and till when: with no end of their own it is disc 4, which has none of their rooms. */
export const ff8StaysOf = (who: Side['who']): readonly Ff8Stay[] => (who?.at ?? []).map(stay => ({ ...stay, until: stay.until ?? FF8_TOWNS_SHUT }));
/** What has a mark of its own: what the quest begins with, or else each mark that is placed. */
export const ff8PlacedMarks = ({ begins, marks = [] }: Pick<Side, 'begins' | 'marks'>): readonly Ff8Mark[] => (begins === undefined ? marks.filter(m => !m.isUnplaced) : [begins]);
function spotsOf({ id, find, boss, who, begins, marks, lostFrom }: PinnedSide): Pins {
    const until = during(lostFrom === undefined ? {} : { until: lostFrom });
    if (find !== undefined) return [{ locationId: ff8FieldLocation(find.field), pinId: `find_f${find.field}_${find.key}`, ...until }];
    if (boss !== undefined) return [{ locationId: ff8FieldLocation(boss.field), pinId: `boss_${boss.id}`, ...until }];
    if (who !== undefined) return ff8StaysOf(who).map(stay => { const ends = earlier(stay.until, lostFrom); return { locationId: ff8FieldLocation(stay.field), pinId: ff8WhoPinId(id, stay.field), ...during({ ...(stay.from === undefined ? {} : { from: stay.from }), ...(ends === undefined ? {} : { until: ends }) }) }; });
    /* the first of them does for "Show on Map" */
    return ff8PlacedMarks({ ...(begins === undefined ? {} : { begins }), ...(marks === undefined ? {} : { marks }) }).slice(0, 1).map(({ field }) => ({ locationId: ff8FieldLocation(field), pinId: ff8QuestPinId(id, field), ...until }));
}

/** Which of the World Maps the way in is on, by when; none once it is gone. */
/** The same object for the same question, for the app is told it once (`named-conditions.ts`). */
const asked = new Map<string, Condition>();
function allOf(says: readonly Condition[], key: string): Condition {
    const known = asked.get(key);
    if (known !== undefined) return known;
    const all = { all: [...says] };
    asked.set(key, all);
    return all;
}
function waysTo({ way, from }: Pick<Side, 'way' | 'from'>, isOnlyThere: boolean): Pins {
    if (way === undefined) return [];
    /* a place first come to on foot has its way in later than its first day */
    const seen = FF8_WAYS.find(w => w.way === way)?.seen ?? 0;
    return ff8WorldsBy(way).filter(({ before }) => before === undefined || before > Math.max(seen, from)).map(({ id, before }) => {
        const says = [...(isOnlyThere ? [{ at: id }] : []), ...(seen > from ? [fromStory(seen)] : []), ...(before === undefined ? [] : [ff8Before(before)])];
        const [only] = says;
        return { locationId: id, pinId: ff8WayInPinId(way), ...(only === undefined ? {} : { when: says.length === 1 ? only : allOf(says, `${id} ${isOnlyThere} ${seen > from ? seen : ''} ${before}`) }) };
    });
}
/** On the World Map the way in, and anywhere else the spot itself; the way in everywhere, where no spot is known. */
export function ff8PinsOf(side: PinnedSide): Pins | undefined {
    const spots = spotsOf(side);
    const pins = [...waysTo(side, spots.length > 0), ...spots];
    return pins.length > 0 ? pins : undefined;
}
export function ff8DoneOf({ id, marks = [], needsAll, done }: Side): Condition {
    const says = [...marks.map(ff8MarkOf), ...(done === undefined ? [] : [done])];
    guard(says.length > 0, () => `nothing says that ${id} is done`);
    const [only] = says;
    if (only !== undefined && says.length === 1) return only;
    return needsAll ? { all: says } : { any: says };
}
/** Said before it is too late, and of nothing that happens then. */
const LAST_DAY: ReadonlyMap<number, string> = new Map([
    [FIRST_TRAIN, 'Only until your first ride on a train.'], [FIRST_VISIT_OVER, 'Only until the trouble in the town is over.'],
    [FF8_TOWNS_SHUT, 'Only until disc 4 begins.'], [280, 'Only until you leave the train for the city.'], [450, 'Only while you are in the prison.'], [1900, 'Only while the dream lasts.'],
]);
const lastDayOf = (lostFrom: number): string => { const says = LAST_DAY.get(lostFrom); guard(says !== undefined, () => `nothing says that ${lostFrom} is the end`); return says; };
function missionOf(section: string, side: Side, when?: Condition): CatalogueMission {
    const { id, title, where, needs, reward, detail, from, lostFrom } = side;
    const pins = ff8PinsOf(side);
    return {
        id: `side_${id}`, title, group: 'side', section, where, done: ff8DoneOf(side),
        ...(detail === undefined && lostFrom === undefined ? {} : { detail: [...(detail === undefined ? [] : [detail]), ...(lostFrom === undefined ? [] : [lastDayOf(lostFrom)])].join(' ') }),
        ...(needs === undefined ? {} : { needsText: needs }),
        ...(reward === undefined ? {} : { reward }),
        ...(lostFrom === undefined ? {} : { failed: fromStory(lostFrom) }),
        revealWhen: fromStory(from),
        ...(when === undefined ? {} : { when }),
        ...(pins === undefined ? {} : { pins }),
    };
}

/** One line, or two of which the page has one at a time. */
function missionsOf(section: string, { later, ...side }: Side): CatalogueMission[] {
    if (later === undefined) return [missionOf(section, side)];
    const { id, done, reward } = side;
    return [missionOf(section, side, ff8Before(later.from)), missionOf(section, { ...later, id: `${id}_later`, done, reward }, fromStory(later.from))];
}

export const FF8_SIDE_MISSIONS: Pick<Catalogue, 'missions' | 'missionSections'> = {
    missions: FF8_SIDE_SECTIONS.flatMap(({ section, sides }) => sides.flatMap(side => missionsOf(section, side))),
    missionSections: FF8_SIDE_SECTIONS.map(({ section, note, from }) => ({ section, note, ...(from === 0 ? {} : { revealWhen: fromStory(from) }) })),
};
