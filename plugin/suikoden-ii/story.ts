/*! Derived from retro-save-docs (CC0-1.0) */
import type { Condition, Walkthrough } from '@mabelguide/sdk';
import { SUIKODEN2_MARKS_SET } from './places.js';

/*
 * The story, a step at a time: where to go and the one trick, never what happens there. Each step ends by a mark that the
 * game's own scripts set, and by no later one: the scripts don't always ask for the step before, so a mark that came
 * early must leave Next where the player is. But a step that nothing later asks for could be passed by, and Next would
 * stay on it for good, so it has a second end (`or`). story.disc.test.ts finds those steps in the scripts and holds
 * each to its second end. A step names only whom the player has met.
 */
interface Mark {
    readonly index: number;
    readonly mask: number;
}
export interface Suikoden2Step {
    readonly id: string;
    /** The place its mark is set in, as the story first has it; null for the headquarters, which has a file for each size. */
    readonly at: string | null;
    readonly index: number;
    readonly mask: number;
    readonly title: string;
    readonly text: string;
    /** The scripts take its mark back later. The chapter's last mark, which none takes back, ends it as well. */
    readonly isWiped?: true;
    /** What ends it for somebody who passed it by: the mark that shuts its scene for good, or else the end of the next step that something later asks for. */
    readonly or?: Mark;
    /** Only on one of the two roads that an answer in Tinto opens. */
    readonly road?: 'stayed' | 'left';
}
export interface Suikoden2Chapter {
    readonly id: string;
    readonly title: string;
    readonly steps: readonly Suikoden2Step[];
}

const HQ = null;
/** The app takes a step with no place to be where the player stands. */
const HQ_SHOWN = 'vk02';
type Pair = readonly [number, number];
type Extra = Pick<Suikoden2Step, 'isWiped' | 'road'> & { readonly or?: Pair };
const step = (id: string, at: string | null, [index, mask]: Pair, title: string, text: string, { or, ...extra }: Extra = {}): Suikoden2Step =>
    ({ id: `step_${id}`, at, index, mask, title, text, ...extra, ...(or ? { or: { index: or[0], mask: or[1] } } : {}) });
/** Which answer was given in Tinto: only one of the two is ever set. */
export const SUIKODEN2_ROADS = { stayed: { index: 193, mask: 8 }, left: { index: 193, mask: 16 } } as const;

export const SUIKODEN2_STORY: readonly Suikoden2Chapter[] = [
    {
        id: 'camp',
        title: 'One night in the pass',
        steps: [
            step('sleep', 'va01', [0, 32], 'Turn in for the night', 'Look round the camp, then go into the tent and talk to your friend.', { isWiped: true }),
            step('woods', 'va01', [1, 128], 'Get out of the camp', 'Follow your friend into the trees. When he stops, listen to him.', { isWiped: true }),
            step('cliff', 'va01', [5, 128], 'Go back to the camp', 'Go back the way you came, and on past the tents. Either answer will do.', { or: [161, 8] }),
        ],
    },
    {
        id: 'fort',
        title: 'Hard work',
        steps: [
            step('chores', 'vb02', [161, 8], 'Earn your keep', 'You are put to work. Talk to whoever has a job for you, do it, and come back, until you are sent for supplies.'),
            step('supplies', 'vb02', [161, 128], 'Fetch what he asked for', 'The boots are in the stockroom and the flints at the blacksmith’s, both in the fort. Bring him those, and tell him the flour is missing.'),
            step('ask_flour', 'vb02', [162, 2], 'Ask about the flour', 'Talk to Leona. Then go back to the one who sent you.'),
            step('flour', 'vb05', [206, 8], 'Fetch the flour', 'Ryube is north-east of the Mercenary Fortress: follow the road. The flour waits at the item store and is paid for.'),
            step('flour_back', 'vb02', [162, 4], 'Bring back the flour', 'Take it to the one who sent you.'),
            step('floor', 'vb02', [163, 2], 'Clean the floor', 'Sleep. In the morning you get a rag: wipe up every spot of oil, then tell him.'),
            step('cell', 'vb02', [163, 64], 'Open the locked door', 'Gather what you were given for your work. It opens the door on the ground floor.'),
            step('way_out', 'vb02', [163, 128], 'Find a way out', 'The front door is locked. Go upstairs and out on the balcony.'),
        ],
    },
    {
        id: 'home',
        title: 'The way home',
        steps: [
            step('troupe', 'vb05', [164, 4], 'Find company for the road', 'Talk to the traveling performers in Ryube, and let them come along: they get you past the guard. If you said no, ask again.', { or: [4, 1] }),
            step('mist', 'vb08', [164, 64], 'Cross the pass', 'North Sparrow Pass is north of Ryube. There is talk of a monster in its mist, so bring medicine and heal before the top.', { or: [4, 1] }),
            step('kyaro', 'va03', [4, 1], 'Go into your town', 'Kyaro is north of North Sparrow Pass.'),
            step('dojo', 'va03', [4, 2], 'Go home', 'Your home is the dojo. Your sister is there: talk to her.', { or: [166, 2] }),
            step('barracks', 'va06', [5, 1], 'Don’t leave without her', 'Say that you will go for your sister. Look for her in the yard.', { or: [166, 2] }),
        ],
    },
    {
        id: 'war_begins',
        title: 'Back at the fort',
        steps: [
            step('fort_again', 'vb02', [166, 2], 'Go back to the fort', 'You are a guest there now. Walk in with the others.'),
            step('toto', 'vb03', [166, 8], 'Visit Toto', 'Toto is north-west of Ryube. Say hello to the girl, and go with her to her house.'),
            step('amulet', 'vc01', [166, 16], 'Buy a birthday present', 'Muse is west of Toto. Ask for the wooden amulet at the item store.'),
            step('toto_again', 'vb03', [166, 32], 'Take the present back', 'Go back to Toto.'),
            step('favour', 'vb02', [167, 16], 'Hear what is wanted of you', 'Rest in your room in the fort. Then go to the meeting room upstairs, and say yes to Viktor.'),
            step('tsai', 'vb07', [167, 128], 'Find the man in the woods', 'Tsai lives in the woods north of Ryube: the way in is at the back of the village. Go into his house and say who sent you.'),
            step('fort_warned', 'vb02', [168, 4], 'Tell them he is coming', 'Go back to the fort.'),
            step('wound', 'vb02', [169, 2], 'Ask to fight', 'Talk to Viktor upstairs and say that you want to fight. He puts you to a test: it is enough to hurt him once.', { or: [170, 4] }),
            step('battle', 'vb02', [170, 4], 'Stand by the fort', 'Rest, then say that you are ready. If a battle goes against you whatever you do, let it: the story goes on.'),
            step('girl', 'vb02', [170, 8], 'Look for the girl', 'Go back into the fort, and upstairs.'),
        ],
    },
    {
        id: 'gates',
        title: 'The way into Muse',
        steps: [
            step('shrine', 'vb03', [171, 16], 'Go through Toto', 'It lies on the way to Muse. Go after the girl, into the shrine.', { or: [6, 1] }),
            step('gate', 'vc01', [6, 1], 'Ask at the gate', 'Muse is west of Toto. Talk to the guard at the gate, and hear him out.'),
            step('white_deer', 'vc04', [6, 2], 'Take a room', 'The White Deer Inn is east of Muse. Stay the night.'),
            step('bargain', 'vc04', [6, 8], 'Make a bargain', 'Talk to the innkeeper Alex, and help him with what he plans. He can get you into Muse.', { or: [7, 8] }),
            step('ruins_water', 'vc12', [7, 8], 'Drain the ruins', 'The ruins are behind the inn. Two hollows in the walls want something put into them: search the rooms for what fits, and new ways open.'),
            step('ruins_end', 'vc12', [8, 1], 'Reach the treasure', 'Go where the water was. There is a crystal to save at on the way: heal there, and go on to the end.'),
            step('white_deer_again', 'vc04', [8, 16], 'Go back to the inn', 'Leave the ruins and talk to those at the inn, until somebody hands you a permit.'),
            step('permit', 'vc01', [8, 64], 'Show the permit', 'Go to the gate of Muse and keep to your story.'),
        ],
    },
    {
        id: 'muse',
        title: 'The city of Muse',
        steps: [
            step('leona', 'vc01', [9, 4], 'Find those you know', 'Leona keeps a tavern in Muse. Go in, and talk to her in the morning.'),
            step('city_hall', 'vc01', [9, 16], 'Go to city hall', 'Viktor waits inside. While the others talk, look round.'),
            step('spies', 'vc01', [9, 64], 'Take the errand', 'Look into the room on the east side of city hall, and say that you will go. Then ask at Leona’s who else comes. Missions, under Don’t miss, has a favor in an alley of Muse: do it before you set out.', { or: [10, 32] }),
            step('camp', 'vc07', [10, 32], 'Look at the enemy’s supplies', 'The Muse-Highland Checkpoint is north of Muse. In the camp keep away from the soldiers: the supplies are in the big tent. If the way out is barred, look for somewhere to hide.'),
            step('report', 'vc01', [11, 8], 'Report in Muse', 'Go to Leona’s tavern, on to city hall, and back.'),
            step('wait', 'vc01', [11, 64], 'Wait by the gate', 'Go to the gate where one comes from the checkpoint. When you are told to rest, stay. In the end, go to the tavern.'),
            step('hill', 'vc01', [12, 4], 'See Jowston Hill', 'Sleep, then go up to Jowston Hill, at the edge of Muse.'),
            step('after_hill', 'vc01', [12, 16], 'Go back to the tavern', 'Leave the hall and go down to Leona’s.', { or: [13, 1] }),
            step('march_out', 'vc01', [13, 1], 'Go out with the army', 'Sleep, meet the others outside the tavern and say when you are ready.'),
            step('anabelle', 'vc01', [13, 16], 'Ask about your grandfather', 'Sleep, then go to city hall and ask for Anabelle.'),
            step('evening', 'vc01', [14, 2], 'Wait for the night', 'Go back to the tavern and talk to those there. If somebody is missing in the evening, look near the gate.'),
            step('anabelle_night', 'vc01', [14, 8], 'Keep the appointment', 'Anabelle’s own room is down the hall.'),
            step('out_of_muse', 'vc01', [14, 64], 'Leave Muse', 'Go to the tavern first. Then leave by the south gate, and don’t stop in the city.'),
        ],
    },
    {
        id: 'lake',
        title: 'Across the lake',
        steps: [
            step('coronet', 'vc06', [15, 2], 'Look for a boat', 'Coronet is south-west of Muse. Ask at the harbor.'),
            step('coronet_inn', 'vc06', [15, 4], 'Ask at the inn', 'Go to the inn of Coronet, and see who is there.', { or: [21, 1] }),
            step('dice', 'vc06', [21, 1], 'Win a crossing', 'Tai Ho is in the house by the water. Save first, then beat him at dice. If you lose, come back.'),
            step('crossing', 'vc06', [21, 2], 'Fetch the others', 'Tell those at the inn. Then go to the boat.', { or: [80, 2] }),
            step('south_window', 'vd03', [80, 2], 'Go to South Window', 'South Window is south of Kuskus. Walk in.'),
            step('granmeyer', 'vd03', [80, 16], 'See the mayor', 'Meet the others at the inn. City hall is to the east.'),
            step('granmeyer_out', 'vd03', [80, 64], 'Tell the others', 'Go back to the inn.'),
        ],
    },
    {
        id: 'north_window',
        title: 'A favor for the mayor',
        steps: [
            step('north_window', 'vd04', [86, 4], 'Look at North Window', 'North Window is north of South Window. Go in and look round.'),
            step('cave', 'vd06', [85, 2], 'Go into the cave', 'The Cave of the Wind is west of South Window. Where the wind blows, wait till it drops. The man near the end wants to come along: let him.'),
            step('sword', 'vd06', [85, 64], 'Reach the sword', 'Heal before the last room. Be polite to what you find, and be ready for its temper.'),
            step('ruined_castle', 'vd04', [86, 32], 'Go through the castle', 'Go back to North Window and into the castle. Open all six chests on your way: they can’t be had later. Heal before the top.', { or: [87, 4] }),
            step('castle_out', 'vd04', [87, 4], 'Leave the castle', 'Go back out through the town.'),
        ],
    },
    {
        id: 'strategist',
        title: 'Somebody with a plan',
        steps: [
            step('nowhere_to_go', HQ, [110, 16], 'Choose who goes', 'Talk it over in the hall, and choose who comes to Radat.'),
            step('shu', 'vd05', [82, 2], 'Call on a merchant', 'Radat is east of South Window. Apple knows the way: Shu lives in the big house.'),
            step('shu_again', 'vd05', [82, 16], 'Try again', 'Look for him in the tavern, and talk to Apple.'),
            step('detective', 'vd05', [82, 128], 'Pay for a tip', 'Richmond waits outside. He asks for 1500 potch: sell something if you are short, for there is no other way.', { or: [83, 2] }),
            step('tip', 'vd05', [83, 2], 'Hear what he found', 'Rest at the inn, and wait for him.'),
            step('bridge', 'vd05', [83, 32], 'Wait at the bridge', 'It is on the east side of Radat.'),
            step('sluice', 'vd05', [84, 4], 'Stop the water', 'Talk to the man at the sluice gate, ask him, and don’t give up. In a duel, attack beats defend, defend beats a desperate attack, and that beats attack.'),
            step('coin', 'vd05', [84, 16], 'Look for the coin', 'Go below the bridge and search the bed of the river, for as long as it takes.'),
            step('shu_joins', 'vd05', [84, 32], 'Go back up', 'In the morning, go into Radat and meet the others.'),
        ],
    },
    {
        id: 'new_army',
        title: 'The new army',
        steps: [
            step('plan', HQ, [111, 1], 'Hear the plan', 'Go back to North Window, talk to Shu in the hall, and take on what he asks.'),
            step('first_battle', HQ, [111, 16], 'Fight for the castle', 'Sleep, then go to the hall and say that you are ready. From now on, whoever falls in a war battle may be gone for good: save before each.', { or: [112, 1] }),
            step('story', HQ, [112, 1], 'Listen to an old story', 'You are asked something: you can take until tomorrow. Tonight, go up to your room, then to Viktor’s.'),
            step('leader', HQ, [112, 64], 'Give your answer', 'Sleep, then go to the hall. The story goes on only when you say yes. You may name the army and the castle: think of names you like.'),
            step('morning', HQ, [113, 16], 'Look round your castle', 'Go outside in the morning. From now on you can look for the 108 Stars: Missions has who can join, and where.'),
            step('captain_wanted', HQ, [113, 64], 'Hear who has come', 'Go to the hall.'),
            step('captain', HQ, [113, 128], 'Find a captain', 'A boat waits, and nobody to steer it. Tai Ho, at the harbor of Kuskus, comes if you beat him at dice. Amada, by the water in Radat, comes if you beat him in a duel. Take one of them to the hall.'),
            step('sail', HQ, [114, 1], 'Sail to Lakewest', 'Choose who comes, then go down to the docks.'),
        ],
    },
    {
        id: 'two_river',
        title: 'Three peoples, one city',
        steps: [
            step('letter', 'vh01', [177, 32], 'Go to the assembly hall', 'Two River is west of Lakewest. Show your letter to the guards at the hall.', { or: [177, 64] }),
            step('thief', 'vh01', [177, 128], 'After the thief', 'He ran to the Kobold district, on the other side of the river. Follow him to the end.'),
            step('makai', 'vh01', [178, 2], 'See the man in charge', 'Go back to the assembly hall, in the human district, and talk to Makai.'),
            step('inn', 'vh01', [178, 16], 'Go to the inn', 'Your room is upstairs, at the back.'),
            step('quarrel', 'vh01', [178, 64], 'Hurry downstairs', 'In the morning you are needed at the assembly hall.'),
            step('ridley_door', 'vh01', [179, 1], 'Look for the Kobolds’ general', 'Ridley lives in the Kobold district. Try his door.'),
            step('passage', 'vh01', [179, 4], 'Chase him again', 'Follow him through the Kobold district until he has nowhere to go, and then further.'),
            step('back_from_ridley', 'vh01', [179, 64], 'Bring word', 'Go back over the river, towards the assembly hall.'),
            step('susu', 'vh01', [180, 4], 'Meet the elder', 'Leave the hall. You are asked to the winger’s house in the Kobold district: go and hear her.', { or: [180, 16] }),
            step('city_fight', 'vh01', [181, 16], 'Rest at the inn', 'Then go where you are asked, and heal whenever you can: it takes a while.'),
            step('allies', 'vh01', [181, 64], 'Go to the hall once more', 'Makai is in the assembly hall.'),
            step('leave_two_river', 'vh01', [182, 1], 'Go back to the boat', 'Leave the city, and answer who runs after you.'),
        ],
    },
    {
        id: 'greenhill',
        title: 'Back to school',
        steps: [
            step('home_from_two_river', HQ, [114, 2], 'Come home', 'Sail back from Lakewest, and go to the great hall.'),
            step('school_plan', HQ, [114, 4], 'Choose with care', 'Sleep, then go to the great hall. You can’t change who comes once you are in the town, so see to their weapons first.'),
            step('greenhill_gate', 've01', [172, 128], 'Get into Greenhill', 'Greenhill is north of Two River. Pick any name at the gate.'),
            step('enrol', 've01', [173, 8], 'Enroll', 'Go to the academy, and talk to the woman inside. Look at the school with her.'),
            step('dorm', 've01', [174, 2], 'Go to your room', 'Walk round the school, then rest in the dormitory, upstairs.'),
            step('stranger', 've01', [174, 16], 'Look for a clue', 'Go out of the academy, and then to where people quarrel in the town.'),
            step('evening_meal', 've01', [175, 1], 'Rest till supper', 'You have lost him: go back to the academy and to your room.'),
            step('lost_again', 've01', [175, 64], 'Go out at night', 'Look round the academy and the town again, after whoever walks about so late.'),
            step('hut', 've03', [175, 128], 'Look into the woods', 'The way is behind the academy. Go to the hut, and heal first.'),
            step('mayor', 've03', [183, 128], 'Hear her out', 'Go in and listen to the end.'),
            step('last_morning', 've01', [184, 4], 'Get ready to leave', 'Sleep, then go out to the others, and say when you are ready.'),
            step('town_noise', 've01', [184, 32], 'See what the noise is', 'Go to the town square, then back to the academy.'),
            step('woods_again', 've03', [185, 1], 'Go to the hut', 'Take the way through the woods.'),
            step('stand', 've01', [185, 16], 'Help her', 'Go back to the academy, and stand by her.'),
            step('flight', 've03', [186, 2], 'Get away', 'Go through the woods, past the hut, and keep going.'),
        ],
    },
    {
        id: 'matilda',
        title: 'The knights',
        steps: [
            step('teresa_home', HQ, [114, 8], 'Bring her home', 'Go to the great hall.'),
            step('knights_plan', HQ, [114, 64], 'Hear the next plan', 'Sleep, then go to the great hall.'),
            step('forest_path', 've04', [16, 1], 'Take the forest path', 'The Path to Matilda is north-east of Greenhill. Follow it to the end.'),
            step('gorudo', 'vi01', [16, 4], 'Meet the lord of the knights', 'Rockaxe is north of the Path to Matilda. Go up to the castle and straight ahead.'),
            step('alarm', 'vi01', [16, 32], 'Hear what the noise is', 'Sleep in the castle. Go to the lord’s hall again in the morning.', { or: [17, 2] }),
            step('checkpoint', 'vi01', [17, 2], 'Talk to the captains', 'Go to the border with the knights if you are asked, and afterwards to the lord’s hall.'),
            step('camus_asks', 'vi11', [17, 4], 'Take him along', 'The Muse-Matilda Checkpoint is south-east of Rockaxe. Let Miklotov come with you.'),
            step('muse_again', 'vc01', [17, 32], 'See what became of Muse', 'Go on into Muse, and up Jowston Hill.'),
            step('muse_flight', 'vc01', [18, 1], 'Get out of Muse', 'What stands in your way can be fought. If you can’t win, get away to the gate.'),
            step('knights_break', 'vi01', [18, 16], 'Tell them what you saw', 'Go back to the castle of Rockaxe, and to the lord’s hall.'),
            step('rockaxe_out', 'vi01', [18, 128], 'Leave Rockaxe', 'Go down through the town, and out.'),
            step('path_back', 've04', [204, 1], 'Through the forest once more', 'It leads to Greenhill. Go through to the end.', { or: [115, 1] }),
        ],
    },
    {
        id: 'first_general',
        title: 'The enemy at Radat',
        steps: [
            step('rest', HQ, [115, 1], 'Back in your castle', 'Go to the great hall.'),
            step('radat_news', HQ, [115, 16], 'Hear the news', 'Sleep, then go to the great hall.'),
            step('radat_look', 'vd05', [116, 2], 'Have a look at Radat', 'Go in from the road, and say that you want to see more. Walk on towards the middle of the town.', { or: [115, 128] }),
            step('radat_battle', HQ, [116, 64], 'Give the order', 'Go to the great hall. Save before you say yes. If the battle goes against you whatever you do, let it.'),
            step('kiba', HQ, [117, 8], 'Try the other plan', 'Sleep, then go to the great hall. Save before you give the order.'),
            step('toran_plan', HQ, [117, 64], 'Agree to a journey', 'Look round outside, then go to the great hall and choose the alliance.'),
            step('freed', 'vd03', [118, 1], 'Stop at South Window', 'Go to city hall with Freed, as he asks.', { or: [118, 2] }),
            step('toran_boat', 'vd05', [118, 2], 'Go down the river', 'Talk to the boatman by the water in Radat.'),
            step('banner', 'vf05', [61, 2], 'Go through Banner', 'Walk through the village to the mountain path, on its far side. Buy medicine first.'),
            step('banner_pass', 'vf06', [62, 1], 'Cross the mountains', 'Go through Banner Pass. At the border, tell them who you are, and let them take you along.', { or: [62, 4] }),
            step('president', 'vf04', [62, 4], 'Meet the president', 'You are in Gregminster. Go into the palace.'),
            step('banner_back', 'vf05', [62, 16], 'Hurry back', 'Go back over the mountains to Banner.'),
        ],
    },
    {
        id: 'luca',
        title: 'The longest night',
        steps: [
            step('toran_news', HQ, [118, 8], 'Tell them how it went', 'Go to the great hall.'),
            step('night_walk', HQ, [119, 1], 'Rest, if you can', 'Go up to your room. Look into the room next to it on the way, then go to bed.'),
            step('ridley_help', HQ, [119, 64], 'Send help', 'Go to the great hall, save, and give the order.'),
            step('big_battle', HQ, [120, 64], 'Send the army out', 'Sleep, then go to the great hall. Save first.'),
            step('message', HQ, [121, 4], 'Hear a message', 'Go down to the entrance hall, then back to the great hall.'),
            step('three_parties', HQ, [122, 1], 'Set the trap', 'You need three full parties of six, one after the other, and yours is the last. See to the weapons, armor and runes of all eighteen. Then say yes.'),
            step('night_attack', 'vd07', [97, 16], 'End it', 'Water runes and medicine for each party. If it comes to a duel, watch what is said before each blow: defend against a desperate attack.'),
            step('after_night', HQ, [122, 64], 'Get well', 'It is over for tonight.'),
        ],
    },
    {
        id: 'peace',
        title: 'An offer of peace',
        steps: [
            step('ship', 'vd01', [123, 4], 'See who has come', 'Go to Kuskus, and to the harbor.'),
            step('offer', HQ, [124, 4], 'Hear the offer', 'Go to the great hall, and say that you will go.'),
            step('chaco', HQ, [124, 16], 'Set out for Muse', 'Bring Chaco to the great hall, for he may be of use. Then go down to the docks.'),
            step('muse_talks', 'vc01', [23, 2], 'Go to the talks', 'Muse is north-east of Coronet. Go up Jowston Hill. Heal first.'),
            step('talks_out', 'vc01', [23, 128], 'Run for the gate', 'Go through the gate that was opened, and out of the city.'),
            step('talks_home', HQ, [125, 2], 'Through your own door', 'Go in, and to the entrance hall.'),
        ],
    },
    {
        id: 'tinto',
        title: 'Trouble in Tinto',
        steps: [
            step('koyu', HQ, [125, 16], 'Hear a request', 'Go outside, and see who shouts there. Then go to the great hall.'),
            step('drakemouth', 'vg06', [190, 4], 'Go to the hills', 'Drakemouth Village is south-west of Two River. Let Koyu deal with the guards.'),
            step('twin_head', 'vg04', [190, 16], 'Find the bandits’ hideout', 'In Twin Head Pass, keep right where the path splits.'),
            step('tigermouth', 'vg07', [190, 32], 'Go on to Tinto', 'Go back to the fork and take the other way, to Tigermouth Village.'),
            step('tinto', 'vg01', [190, 64], 'See Tinto’s mayor', 'Tinto is north-west of Tigermouth Village. Talk to those at the mayor’s door.'),
            step('gustav', 'vg01', [191, 1], 'Promise your help', 'Go to the room at the end of the hall, and agree to fight together.'),
            step('zombies', 'vg01', [191, 32], 'Hold the gate', 'Sleep, then hear the mayor. Go out and down to the gate. Fire runes are a help here.'),
            step('tinto_council', 'vg01', [192, 16], 'Talk it over', 'Go back to the mayor’s house, and hear everybody out.'),
            step('tinto_night', 'vg01', [193, 4], 'Try to sleep', 'Save first. You are asked something in the night, and one answer loses somebody for good.'),
            step('mine_scene', 'vg02', [194, 8], 'Look into the mine', 'In the morning, hear those in the house. Then go after the others, to the mine. If a fight there can’t be won, the story goes on.', { road: 'stayed' }),
            step('crom', 'vg03', [194, 64], 'Rest in Crom', 'You are in Crom. Go outside when you can, and see who has come.', { road: 'stayed' }),
            step('sierra', 'vg07', [195, 1], 'Find somebody to help', 'Tigermouth Village is east of Crom. The one you look for wants to see how strong you are: agree, and heal first.', { road: 'stayed' }),
            step('crom_again', 'vg03', [196, 2], 'Go back to Crom', 'Go to the chief’s house. Sleep, then go down to the others.', { road: 'stayed', or: [201, 2] }),
            step('quiet', 'vg03', [196, 64], 'Go quietly', 'Leave Tinto by the gate. Crom is south-west of Tinto: go in, and to the chief’s house.', { road: 'left' }),
            step('crom_out', 'vg03', [197, 64], 'Go on by night', 'Go outside. Heal first.', { road: 'left' }),
            step('crom_pass', 'vg04', [198, 64], 'Go back over the hills', 'Tigermouth Village is east of Crom. Go through it, and through Twin Head Pass.', { road: 'left' }),
            step('turn_back', 'vg06', [199, 8], 'Make up your mind', 'Talk to the man who helped you, then walk on into Drakemouth Village.', { road: 'left' }),
            step('crom_return', 'vg03', [200, 8], 'Turn round', 'Go back through Twin Head Pass. In Crom, sleep, then go down to the others.', { road: 'left' }),
            step('mine', 'vg02', [201, 2], 'Go in by the mine', 'The Tinto Mine is east of Crom. It is long, and one place near the end lets you save. Bring medicine.'),
            step('tinto_doors', 'vg01', [201, 128], 'Corner him', 'You come out in Tinto. Go up to the church at the back of the town. Heal and save before the last door.'),
            step('neclord', 'vg01', [202, 4], 'Finish it', 'Afterwards walk back down into the town, and hear the thanks. The miners keep something for you, but not for long: talk to them before you go.'),
        ],
    },
    {
        id: 'two_fronts',
        title: 'On two fronts',
        steps: [
            step('tinto_home', HQ, [126, 2], 'Bring the good news', 'Go to the great hall.'),
            step('restless', HQ, [126, 64], 'Go to bed', 'See to your own weapon and armor before you sleep, for you are alone in your room. Take the air on the roof, then go back.'),
            step('choose_army', HQ, [186, 64], 'Choose an army', 'Go to the great hall and give the order. You may go with either army or stay.'),
            step('greenhill_again', 've01', [187, 4], 'Find a way in', 'At Greenhill the gate holds. Say yes to the one who wants to come along.'),
            step('greenhill_woods', 've03', [187, 16], 'Go in through the woods', 'Heal before the end of the path.'),
            step('greenhill_free', 've01', [187, 64], 'Free the town', 'Go through to the square. What stands there is strong: heal first.'),
            step('muse_plan', HQ, [128, 2], 'Decide quickly', 'Go to the great hall, and agree.'),
            step('greenhill_camp', 've01', [188, 2], 'Meet in Greenhill', 'Set out, and hear the plan in the academy.'),
            step('woods_talk', 've03', [188, 8], 'Walk round', 'Go to the woods behind the academy.'),
            step('ready_for_muse', 've01', [188, 16], 'Say that you are ready', 'Go back to the academy, save, and talk to Apple.'),
            step('muse_empty', 'vc01', [22, 128], 'Look into Muse', 'Go to city hall. Heal first. If something there is too strong for you, make for the gate.'),
        ],
    },
    {
        id: 'rockaxe',
        title: 'The banner on the tower',
        steps: [
            step('muse_home', HQ, [129, 1], 'Back from Muse', 'Go in, and to the entrance hall.'),
            step('council', HQ, [130, 128], 'Call the council', 'Talk to Shu upstairs, by your room. If you want all 108 Stars, have them with you before you tell him yes: this is the last moment that counts. Missions says who can join now.'),
            step('farewell', HQ, [131, 4], 'See them off', 'Sleep, then go outside.'),
            step('matilda_march', HQ, [131, 16], 'Begin the battle', 'Go to the great hall. Save first.'),
            step('greenhill_council', 've01', [189, 16], 'Hear the last plan', 'After the battle, the academy in Greenhill is where you meet.', { or: [20, 2] }),
            step('rockaxe_castle', 'vi06', [20, 2], 'Climb to the banner', 'Choose who comes, and see to everybody’s armor first. Open the chests as you pass. Heal before the top, and answer quickly when you are asked.'),
            step('rockaxe_end', 'vi06', [20, 128], 'Take the road home', 'The castle has fallen.'),
        ],
    },
    {
        id: 'last_march',
        title: 'The last march',
        steps: [
            step('sickroom', HQ, [132, 64], 'Wait for the doctor', 'There is nothing you can do but wait.'),
            step('answer', HQ, [132, 2], 'Take your time', 'When you are sure, tell Shu in the great hall that you will go on.'),
            step('own_room', HQ, [132, 4], 'Go upstairs', 'Your own room, by yourself.'),
            step('last_evening', HQ, [132, 16], 'Take a last walk', 'Go out of your room, and listen at the next one. Then go to bed.'),
            step('march', HQ, [133, 2], 'Lead them out', 'Go to the great hall. From here there is little time to come back: see to everybody first.', { or: [98, 128] }),
            step('checkpoint_camp', 'vc07', [98, 128], 'Move on', 'After the battle you camp at the Muse-Highland Checkpoint. You can still change who comes. Then say that you are ready.'),
            step('capital', 'vj01', [95, 128], 'Pick your party', 'L’Renouille is north-east of the Muse-Highland Checkpoint. Choose the strongest, with one or two who can heal.'),
            step('castle_first', 'vj01', [96, 1], 'Go into the castle', 'Climb, and open the chests as you pass.'),
            step('castle_second', 'vj01', [96, 2], 'Go on up', 'If it comes to a duel, defend when the other sounds sure of a great blow.'),
            step('castle_third', 'vj01', [96, 4], 'Go on to the throne', 'Two who stand together fight best together: beat one at a time.'),
            step('castle_last', 'vj01', [220, 2], 'The last fight', 'Heal and save before it. It has several parts, each with a health of its own: bring everybody’s best runes, and keep the party healed first.'),
            step('capital_out', 'vj01', [143, 1], 'Go back down', 'Go back the way you came.'),
        ],
    },
    {
        id: 'peace_at_last',
        title: 'A new country',
        steps: [
            step('last_morning_home', HQ, [134, 1], 'Wake up', 'You are at home.'),
            step('called', HQ, [134, 2], 'Go to the great hall', 'Everybody waits there for you.', { or: [25, 2] }),
            step('last_answer', HQ, [25, 2], 'Say yes or no', 'Yes ends the story here. You can still leave the hall before you say it, and see once more where it all began.'),
        ],
    },
];

export const SUIKODEN2_STEPS: readonly Suikoden2Step[] = SUIKODEN2_STORY.flatMap(chapter => chapter.steps);

const bit = ({ index, mask }: { readonly index: number; readonly mask: number }): Condition => ({ bit: { set: SUIKODEN2_MARKS_SET, index, mask } });
const CLIFF = SUIKODEN2_STORY[0]?.steps.at(-1);
/** What the save says of one step. */
const marked = (one: Suikoden2Step): Condition => {
    if (one.isWiped && CLIFF) return { any: [bit(one), marked(CLIFF)] };
    return one.or ? { any: [bit(one), bit(one.or)] } : bit(one);
};
/** A step of the road not taken holds nothing up. */
const passed = (one: Suikoden2Step, mark: Condition): Condition => (one.road ? { any: [mark, bit(SUIKODEN2_ROADS[one.road === 'left' ? 'stayed' : 'left'])] } : mark);

/** One object for each condition that several places share: the pack tells it once (named-conditions.ts). */
function chapterFrom({ id, title, steps }: Suikoden2Chapter, before: readonly Condition[]): { chapter: Walkthrough['chapters'][number]; over: Condition } {
    const marks = steps.map(marked);
    const all = steps.map((one, i) => passed(one, marks[i] ?? bit(one)));
    /* the app takes a chapter to be behind the player by its last step alone, so that one is over only with all the others */
    const over: Condition = { all };
    /* a step is told once all before it in its chapter are over, and a chapter once the one before is */
    const toldAt = (place: number): { revealWhen?: Condition } => (before.length + place > 0 ? { revealWhen: { all: [...before, ...all.slice(0, place)] } } : {});
    const told = steps.map((one, place) => ({
        id: one.id, title: one.title, text: one.text, locationId: one.at ?? HQ_SHOWN, ...(one.road ? { when: bit(SUIKODEN2_ROADS[one.road]) } : {}),
        ...toldAt(place), done: place === steps.length - 1 ? over : (marks[place] ?? bit(one)),
    }));
    return { chapter: { id: `story_${id}`, title, ...toldAt(0), steps: told }, over };
}
function walkthroughFrom(story: readonly Suikoden2Chapter[]): Walkthrough {
    const chapters: Walkthrough['chapters'][number][] = [];
    let before: readonly Condition[] = [];
    for (const one of story) {
        const { chapter, over } = chapterFrom(one, before);
        chapters.push(chapter);
        before = [over];
    }
    return { chapters };
}
export const SUIKODEN2_WALKTHROUGH: Walkthrough = walkthroughFrom(SUIKODEN2_STORY);
