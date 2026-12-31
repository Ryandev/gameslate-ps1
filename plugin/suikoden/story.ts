/*! Derived from retro-save-docs (CC0-1.0) */
import type { Condition, Walkthrough } from '@mabelguide/sdk';
import { SUIKODEN_MARKS_SET } from './places.js';
import { SUIKODEN_MARKS_FROM, SUIKODEN_MARCH } from './visited.js';

/*
 * The story, a step at a time: where to go and the one trick, never what happens there. Each step ends by a mark that the
 * game's own scripts set and never take back (story.disc.test.ts holds each to the disc), and is told once the one
 * before it is over. A step names only whom the player has met, and a place only once the story sends them there.
 */
export interface SuikodenStep {
    readonly id: string;
    /** The place its mark is set in; the headquarters have a file for each size, so there it is null, and the first is shown. */
    readonly at: string | null;
    /** The place whose name and picture stand by the step, where its own would tell what has become of it. */
    readonly shown?: string;
    /** The mark that ends it: where it is in a save, and which bit. */
    readonly offset: number;
    readonly bit: number;
    readonly title: string;
    readonly text: string;
    /** The scripts of the next step don't ask for this one's mark, only the way there does: it is over with either. */
    readonly orNext?: true;
}
export interface SuikodenChapter {
    readonly id: string;
    readonly title: string;
    readonly steps: readonly SuikodenStep[];
}

const HQ = null;
/** The app takes a step with no place to be where the player stands, and shows its name and picture. */
const HQ_SHOWN = 'headquarters-1';
/** `step` for one whose mark the next step's scripts ask for, `loose` for one that they don't. */
const step = (id: string, at: string | null, [offset, bit]: readonly [number, number], title: string, text: string): SuikodenStep => ({ id: `step_${id}`, at, offset, bit, title, text });
const loose = (id: string, at: string | null, mark: readonly [number, number], title: string, text: string): SuikodenStep => ({ ...step(id, at, mark, title, text), orNext: true });

export const SUIKODEN_STORY: readonly SuikodenChapter[] = [
    {
        id: 'capital',
        title: 'In the Emperor’s service',
        steps: [
            step('audience', 'vaa', [0x414, 6], 'See the Emperor', 'Talk to your father. He stands beside you as the game opens.'),
            step('report', 'vaa', [0x414, 4], 'Report to your commander', 'Go down to the ground floor of the palace. Kraze’s room is on the left.'),
            loose('home', 'va1', [0x414, 5], 'Go home', 'Talk to your father again and leave the palace. Then go into your house.'),
            step('supper', 'va1', [0x428, 2], 'Supper at home', 'Go up to your own room. When you are called to eat, go down to the table and sit beside your father.'),
            step('set_out', 'va1', [0x415, 6], 'Start your first day', 'Go downstairs, meet the others by the door and go out with them.'),
            step('first_orders', 'vaa', [0x415, 7], 'Get your first orders', 'Go back to the palace and talk to Kraze.'),
            loose('dragon', 'vaa', [0x428, 5], 'Find the dragon', 'It waits outside, east of the palace doors. Buy medicine in the city first, then talk to its rider.'),
            step('island', 'va4', [0x416, 2], 'Climb to the seer', 'You are here for the Astral Conclusions. One path leads up to the seer’s house. A big fight bars it near the top, so heal just before. Then talk to everyone in the house.'),
            loose('deliver', 'vaa', [0x416, 6], 'Give Kraze what he sent you for', 'You are set down in Gregminster again. Take the Conclusions to Kraze’s room.'),
            step('taxes', 'va2', [0x417, 5], 'Ask about the taxes', 'Rockland is east of Gregminster. Go into the big house at the north end.'),
            step('bandits', 'va7', [0x418, 0], 'Climb Mt. Seifu', 'Mt. Seifu is east of Rockland. If a fight on the way is too much for you, defend: it ends by itself. Heal before the top.'),
            step('hand_over', 'va2', [0x418, 1], 'Hand over the bandits', 'Go back into the big house in Rockland.'),
            step('return', 'va1', [0x417, 4], 'Go back to Gregminster', 'Gregminster is west of Rockland. Go in by the gate.'),
            step('wait_at_home', 'va1', [0x419, 5], 'Wait at home', 'Go to your house. Talk to everyone in it, upstairs too, until something happens.'),
            loose('inn', 'va1', [0x41a, 1], 'Get off the street', 'Go to the inn. Talk to the two who are with you, then try to leave the room.'),
            step('leave_city', 'va1', [0x41a, 3], 'Get out of the city', 'Go outside and north, after the man from the inn. Talk to him and take his help. Then go to the city gate.'),
        ],
    },
    {
        id: 'on_the_run',
        title: 'On the run',
        steps: [
            loose('lenankamp', 'va3', [0x41a, 5], 'Keep your promise', 'Lenankamp is south of Gregminster. Put Viktor in the front row, for he hits only what is near. Stay the night at the inn.'),
            step('hideout', 'va3', [0x41b, 0], 'Follow your guide', 'Look behind the clock in the inn, and go down.'),
            loose('grady_door', 'va2', [0x41b, 2], 'Get into Grady’s house', 'Go back to Rockland. Speak with the guard at the door of the big house.'),
            step('prisoners', 'va2', [0x41b, 5], 'Free the prisoners', 'Go in and to the left, through the rooms and down to the dungeon. Then go back out through the town.'),
            loose('odessa_asks', 'va3', [0x41c, 0], 'Report to the hideout', 'Go back to the inn in Lenankamp, down behind the clock, and talk to Odessa.'),
            step('tigerwolf', 'va8', [0x41c, 6], 'Cross Mt. Tigerwolf', 'The way up Mt. Tigerwolf is west of Gregminster. Stop at the inn half way. In the night, talk to whoever is still awake.'),
            step('sarady', 'va5', [0x41d, 4], 'Stay in Sarady', 'Sarady is north of where the mountain path ends. Sleep at the inn there.'),
            step('back_to_hideout', 'va3', [0x41e, 2], 'Go back to Lenankamp', 'Cross the mountain again. Heal and see to your weapons, then go to the inn, down behind the clock and on to the far end.'),
            loose('kwaba', 'va6', [0x41e, 4], 'Get through Kwaba', 'The Fortress of Kwaba is south of Lenankamp. Any of the names will do. Then walk on to the south gate.'),
        ],
    },
    {
        id: 'new_leader',
        title: 'The earring',
        steps: [
            step('mathiu', 'vb1', [0x41e, 7], 'Deliver the earring', 'Seika is south of Kwaba. Mathiu is the man outside. Talk to him, follow him to the house in the north-east and talk to him again. Then walk back into the village.'),
            step('help_mathiu', 'vb1', [0x41f, 3], 'Go back to the house', 'Go into his house again and choose to help. When the fight is over, talk to him.'),
            loose('tavern', 'vb2', [0x41f, 4], 'Look for a boat', 'Kaku is south-west of Seika. Ask in the tavern, on the south side.'),
            loose('dice', 'vb2', [0x41f, 6], 'Win the boat', 'Tai Ho is downstairs from the tavern. Save at the inn, then beat him once at dice.'),
            loose('sail', 'vb5', [0x420, 5], 'Cross the lake', 'Tai Ho waits at the docks. Talk to him.'),
            step('castle', 'vb5g', [0x420, 7], 'Take the castle', 'Go down through the caves to the end. Fire hurts what lives there most, so give somebody a Fire Crystal at a rune shop first, and bring medicine. The caves are shut afterwards: open every chest.'),
            loose('first_plan', HQ, [0x437, 2], 'Hear the first plan', 'This is your headquarters now. Talk to Mathiu.'),
        ],
    },
    {
        id: 'kouan',
        title: 'The master of Kouan',
        steps: [
            step('call_on_lepant', 'vb3', [0x421, 0], 'Call at the mansion', 'Kouan is south of Kaku. Lepant lives in the big house on the west side. Talk to the man at its door.'),
            loose('bold_plan', 'vb3', [0x421, 2], 'Hear a bolder plan', 'Somebody by the inn has another way in. Talk to him and let him explain.'),
            step('kirinji', 'vb3', [0x421, 4], 'Fetch the sword', 'Talk to him again outside to be let into the mansion. Pass the guards while they look away. The big wheel stops by chance, so step on until it sets you down on the far side.'),
            loose('kirinji_out', 'vb3', [0x421, 6], 'Get out with the sword', 'Go back the way you came, and on to the inn.'),
            step('eileen', 'vb3', [0x422, 4], 'Follow the master of the house', 'Go out and north after Lepant, into the mansion by the front. Fight through to the room on the right, and talk to everybody there before you leave.'),
            loose('banquet', HQ, [0x428, 0], 'Bring everyone home', 'Go back to your headquarters, talk to those who wait there and agree to the banquet. Heal everybody first.'),
            step('swimmer', HQ, [0x423, 3], 'Look at the docks', 'Go down to the docks of your headquarters.'),
        ],
    },
    {
        id: 'forest',
        title: 'Into the woods',
        steps: [
            loose('forest_village', 'vb6', [0x423, 4], 'Go to the forest', 'The Great Forest is south-east of Kouan. Its village is at the edge. Go in, and towards the trees on the east side.'),
            step('kobolds', 'vb6', [0x424, 0], 'Go through the forest', 'One path leads on, with a few dead ends that hold chests. It ends at another village. Look round it.'),
            step('elves', 'vc4', [0x426, 0], 'Speak to the elves', 'The Village of the Elves is south of the forest’s end. Climb up, and talk to the elder in the north.'),
            step('elves_out', 'vc4', [0x424, 1], 'Wait, then leave', 'Talk to the others in the cell until somebody comes. When you are free, go down out of the village.'),
            loose('dwarves', 'vc2', [0x424, 3], 'Ask the dwarves', 'The Dwarf Trail is east of the Village of the Elves, and comes out by the dwarves’ village. Talk to their chief in the house at the top right, and take up his challenge.'),
            step('vault', 'vc3', [0x424, 5], 'Break into the vault', 'The vault is north of the dwarves’ village. Where two plates lie in the floor, step on the left, right, right, left, left, left, right, right. Heal before the last stairs down, and fight there with wind.'),
            step('vault_shown', 'vc2', [0x424, 6], 'Take your prize to the chief', 'Take what you found to the chief of the dwarves.'),
            { ...step('elves_again', 'vc5', [0x425, 1], 'Go back to the elves', 'Go back through the Dwarf Trail, and into the Village of the Elves.'), shown: 'vc4' },
            step('kobolds_again', 'vb6', [0x426, 3], 'Go back to the Kobold Village', 'It is north of the Village of the Elves. Heal first.'),
            loose('first_battle', 'vc6', [0x426, 6], 'Win the first battle', 'A charge beats bows, bows beat magic, and magic beats a charge. Send thieves first, who find out what the enemy will do.'),
            step('pannu_yakuta', 'vc6', [0x427, 3], 'Climb the castle', 'Rest in the room on the right. The middle door leads up. What guards the top is weak to wind. In the duel, attack beats defend, defend beats a desperate attack, and that beats attack. Afterwards don’t strike him down, and ask him to join.'),
            loose('forest_won', 'vc6', [0x427, 0], 'Go back to your people', 'Walk down through the castle and out by the front.'),
        ],
    },
    {
        id: 'flowers',
        title: 'The way west',
        steps: [
            step('flik', HQ, [0x4fa, 2], 'Call a meeting', 'Go back to your headquarters, and into the meeting room.'),
            step('flik_in_kaku', 'vb2', [0x4fa, 3], 'Go after who walked out', 'Flik is in a house in Kaku, in the south-west of the town.'),
            loose('west_plan', HQ, [0x4fa, 4], 'Decide where to go', 'Talk to those in the meeting room of your headquarters, and choose to set out.'),
            step('garan', 'vb4', [0x4da, 1], 'Take Garan', 'Win the battle for the fortress as you won the first. If a battle goes against you whatever you do, let it: the story goes on.'),
            step('rapids', 'vd3', [0x4d5, 4], 'Try the river', 'Look round the towns first: Teien is west of Garan, and Rikon is south of Teien. Then take the boat at Rikon’s docks and steer south, as far as it goes.'),
            step('boat_builder', 'vd2', [0x4d4, 5], 'Get a better boat', 'Talk to the boat builder in Teien, in the north-east. Then go with him to the house next door.'),
            step('new_boat', 'vd3', [0x4d5, 3], 'Try the new boat', 'Go back to Rikon. Sleep at the inn, then go to the docks and get into the boat.'),
            step('hermit', 'vd4', [0x4d6, 0], 'Find the hermit', 'Steer south again, through the rapids. Get out at the lonely house and talk to the old man.'),
            step('letter', HQ, [0x4fa, 6], 'Ask for advice', 'Go back to your headquarters and talk to Mathiu.'),
            step('forgers', 'vd1', [0x4d7, 3], 'Deliver the letter', 'Antei is west of Teien. Kimberly lives behind the inn, and Tesla in the house behind hers. Talk to both.'),
            step('papers', HQ, [0x4fa, 7], 'Fetch the papers', 'Talk to Mathiu in your headquarters.'),
            step('soniere', 'vd5', [0x4d8, 1], 'Free the doctor', 'Soniere is west of Rikon. With the papers you walk in by the front. Liukan is in the last cell, at the bottom.'),
            step('soniere_out', 'vd5', [0x4d8, 2], 'Get out of Soniere', 'Go back up the way you came.'),
            loose('flower_order', HQ, [0x4fb, 0], 'Call the troops', 'Go to the meeting room of your headquarters and talk to Mathiu. He asks until you agree.'),
            step('scarleticia', 'vd6', [0x4d9, 2], 'Win the battle for Scarleticia', 'A charge beats bows, bows beat magic, and magic beats a charge. Then choose who goes in with you.'),
            step('flower_general', 'vd6', [0x4d9, 0], 'Burn the flowers', 'Go up to the next floor and out on its south side. Whatever the others say then, tell them he isn’t at fault: he can join you.'),
        ],
    },
    {
        id: 'cavalry',
        title: 'To arms',
        steps: [
            step('bad_news', HQ, [0x4fb, 7], 'Talk it over at home', 'See to everybody first, those you seldom use too: a sharp weapon, good armor and a few levels. Then talk to Mathiu in your headquarters and go to the docks.'),
            step('skirmish', HQ, [0x4fb, 3], 'Stand against the army', 'Go to the meeting room and give the order. You needn’t win this battle: the story goes on either way. In a duel, attack beats defend, defend beats a desperate attack, and that beats attack. Then sleep in your own room.'),
            step('flik_idea', HQ, [0x4fb, 4], 'Hear a new idea', 'Talk to Flik in the meeting room.'),
            loose('fast_boat', HQ, [0x4fb, 5], 'Take the fast boat', 'Put Tai Ho in the party. Then go to the docks and get into the boat.'),
            step('factory', 'vg3', [0x4db, 5], 'Find the Fire Spears', 'Cross the lake to Kirov, north-west of your headquarters. Kalekka is north of Kirov, and the Secret Factory is north of Kalekka. Talk to the man in charge inside.'),
            step('boats', 'vg1', [0x4dc, 1], 'Get the spears away', 'Keep Tai Ho with you. In Kirov, talk to Kun To in the big house by the harbor.'),
            loose('cavalry_order', HQ, [0x4fc, 1], 'Order the attack', 'Heal, and see to your own weapon and armor. Then talk to Mathiu in your headquarters and give the order.'),
            loose('cavalry_beaten', 'vb7d', [0x436, 2], 'Use the spears', 'Charge every turn, now that you have the spears. In a duel, attack beats defend, defend beats a desperate attack, and that beats attack.'),
        ],
    },
    {
        id: 'lorimar',
        title: 'On to the south-west',
        steps: [
            step('lorimar_order', HQ, [0x4fc, 4], 'Hear a daring plan', 'Talk to Lepant in the meeting room and agree to his plan.'),
            step('lorimar', 've4', [0x4de, 1], 'Look into Lorimar', 'Walk about the fortress, then choose who scouts on with you.'),
            step('warriors', 've1', [0x4df, 4], 'Go to the next village', 'The Warriors’ Village is south-west of Lorimar. In the big house in the north, talk to the chief and to everyone else, then rest.'),
            step('morning', 've1', [0x4df, 7], 'Go out in the morning', 'Go outside. If a fight there is too much for you, defend: you needn’t win it. Then talk to those in the house.'),
            step('qlon', 've2', [0x4e1, 0], 'Look for a weapon', 'Qlon is west of the Warriors’ Village. Talk to the priest in the temple.'),
            step('cave', 've2', [0x4e1, 2], 'Go through the cave', 'It is behind the temple, and long. Bring medicine and an Escape Talisman. Go to the very end and touch what stands there.'),
            step('hidden_village', 'vi1', [0x4e7, 5], 'Look round this village', 'Follow the boy and talk to him. Then go to the chief’s house, in the north-east, and talk to him.'),
            step('chief_again', 'vi1', [0x4e7, 7], 'Go back to the chief', 'Go outside and look round the village. Then go into the chief’s house again.'),
            step('sword', 've2', [0x4e1, 4], 'Follow the light', 'Leave by the back of the chief’s house and walk into the light. Answer as you like.'),
            step('sword_shown', 've1', [0x4e0, 0], 'Show the chief the sword', 'The Escape Talisman takes you out of the cave. Go back to the Warriors’ Village and talk to the chief.'),
            step('neclord_gate', 've6', [0x4e2, 0], 'Go to Neclord’s Castle', 'Neclord’s Castle is south-west of the Warriors’ Village. Walk up to the gate.'),
            loose('neclord', 've3', [0x4e2, 4], 'Find the way up', 'In the room of the four paintings, count from the left and touch the third, the second, the fourth and then the first. A door opens. The way on goes round the outer wall. Heal before the top.'),
            step('neclord_out', 've6', [0x4e2, 2], 'Bring the news', 'Walk back down through the castle and out by the gate.'),
        ],
    },
    {
        id: 'dragons',
        title: 'Allies in the west',
        steps: [
            loose('dragon_plan', HQ, [0x4fc, 2], 'Plan the next move', 'Talk to Mathiu in the meeting room, and agree to go. Flik and Humphrey come with you: see to their weapons first.'),
            step('den_gate', 'vf1', [0x4e3, 1], 'Go to the Dragon’s Den', 'The Dragon’s Den is north-west of Antei. Speak with the guard at the gate.'),
            step('noble', 'vd1', [0x4d7, 4], 'Ask in Antei', 'Two people quarrel outside in Antei, over a breakfast. Talk to them.'),
            loose('den', 'vf1', [0x4e3, 3], 'Get past the guard', 'Speak with the guard at the Dragon’s Den again. Then go through the cave to its end.'),
            step('joshua', 'vf3', [0x4e4, 3], 'Meet the commander', 'The Dragon Knights’ Fortress is west of the Dragon’s Den. Joshua is upstairs. He needs Dr. Liukan: put Liukan in the party at your headquarters, and talk to Joshua again.'),
            step('dragons_seen', 'vf1', [0x4e3, 4], 'Let the doctor look', 'Go to the dragons where they sleep, with Liukan.'),
            step('moonlight_weed', 'vf4', [0x4e5, 1], 'Fetch the moonlight weed', 'The dragon outside the fortress carries you to Seek Valley. Where the path splits in three, the middle way leads on. What guards the weed is weak to earth.'),
            step('weed_brought', 'vf3', [0x4e4, 4], 'Bring back the weed', 'Go back to where the dragon set you down, fly to the fortress and talk to Joshua.'),
            step('garden', 'va9', [0x4e6, 3], 'Pick the black orchid', 'You walk as the boy now. Go south to the first withered plant and touch it. Then go back to the dragon.'),
            loose('dragons_awake', 'vf3', [0x4e4, 7], 'Make the alliance', 'Go out and see to the dragons. Then talk to Joshua upstairs.'),
            step('messenger', HQ, [0x431, 0], 'Return with the news', 'Go back to your headquarters, and up to the meeting room.'),
        ],
    },
    {
        id: 'north',
        title: 'The north',
        steps: [
            step('north_order', HQ, [0x431, 2], 'Give the order to march', 'Sleep in your own room. Then talk to Mathiu and tell him you are ready.'),
            loose('checkpoint', 'vd7', [0x431, 4], 'Take the Northern Checkpoint', 'You have far more troops, so this battle is an easy one. Afterwards take their leader in: he can join you.'),
            loose('moravia', 'vh1', [0x42c, 1], 'Get into Moravia', 'Moravia is north of the Northern Checkpoint. Kasumi and Krin go with you, so see to their weapons first. The prison is on the top floor. Somebody on the way up, on the right, lets you rest and save.'),
            step('moravia_hall', 'vh1', [0x42c, 2], 'Go back down', 'Go down again, the way you came.'),
            step('water_or_land', HQ, [0x432, 4], 'Choose the next target', 'Talk to Mathiu in your headquarters, and agree. The evening that follows goes by itself.'),
            step('boats_ready', HQ, [0x4fc, 6], 'Give the order to sail', 'Talk to Mathiu, and tell him to go.'),
        ],
    },
    {
        id: 'last_marches',
        title: 'The road to the capital',
        steps: [
            step('floodgate', 'vs2', [0x4ea, 2], 'Close the floodgate', 'It is at the far end of the fortress. What guards it is weak to lightning and earth.'),
            step('fire', 'vs2', [0x4ea, 5], 'Get out of the fortress', 'Heal, then go back the way you came.'),
            loose('fire_out', 'vs2', [0x4ea, 4], 'Find the others', 'Go on to where you came in.'),
            step('march', HQ, SUIKODEN_MARCH, 'Order the last march', 'If you want all 108 Stars, have them with you before you tell Mathiu to march: they are counted that same night, and nobody can join after it. Somebody may still wait to be asked in your own headquarters, so look there too. Missions says who can join now.'),
            step('last_order', HQ, [0x434, 7], 'Give the last order', 'Talk to Mathiu when you are ready.'),
            loose('last_battle', 'vaad', [0x435, 6], 'Win the last battle', 'Send thieves or ninja first, to learn what the enemy will do, and answer with what beats it.'),
            step('palace_gate', 'vac', [0x42d, 3], 'Go to the palace', 'Buy medicine in the city, and the best armor. Heal before you walk up to the palace.'),
            step('palace', 'vad', [0x42e, 3], 'Climb to the garden', 'One way leads up. You can go back out to rest, for the fights you have won stay won. The last place to save is just before the end. There, beat what is on the left first: it heals the rest.'),
        ],
    },
];

export const SUIKODEN_STEPS: readonly SuikodenStep[] = SUIKODEN_STORY.flatMap(chapter => chapter.steps);

const markOf = ({ offset, bit }: SuikodenStep): Condition => ({ bit: { set: SUIKODEN_MARKS_SET, index: offset - SUIKODEN_MARKS_FROM, mask: 1 << bit } });
/** The marks of the steps before the story first comes to a place, which are set whenever anybody is there. */
export function suikodenMarksBefore(place: string): ReadonlySet<string> {
    const first = SUIKODEN_STEPS.findIndex(step => step.at === place);
    return new Set(SUIKODEN_STEPS.slice(0, Math.max(first, 0)).map(({ offset, bit }) => `${offset - SUIKODEN_MARKS_FROM} ${1 << bit}`));
}
const neighbour = (one: SuikodenStep, by: number): SuikodenStep | undefined => SUIKODEN_STEPS[SUIKODEN_STEPS.indexOf(one) + by];

function over(one: SuikodenStep): Condition {
    const next = one.orNext ? neighbour(one, 1) : undefined;
    return next ? { any: [markOf(one), markOf(next)] } : markOf(one);
}

/** A step and its chapter are told once the step before is over; the first is open from the start. */
function told(one: SuikodenStep | undefined): { revealWhen?: Condition } {
    const last = one && neighbour(one, -1);
    return last ? { revealWhen: over(last) } : {};
}

export const SUIKODEN_WALKTHROUGH: Walkthrough = {
    chapters: SUIKODEN_STORY.map(({ id, title, steps }) => ({
        id: `story_${id}`,
        title,
        ...told(steps[0]),
        steps: steps.map(one => ({ id: one.id, title: one.title, text: one.text, locationId: one.shown ?? one.at ?? HQ_SHOWN, ...told(one), done: over(one) })),
    })),
};
