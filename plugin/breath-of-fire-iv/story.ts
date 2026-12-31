import { guardNotNull, type Condition, type Walkthrough } from '@mabelguide/sdk';
import { bof4MarkSet, type Bof4Mark } from './marks.ts';

/*
 * The story, a step at a time: where to go and the one trick, never what happens there. Each step ends by one mark only,
 * which the game's own scripts set on the way and never take back (story.disc.test.ts holds each to the disc), and is told
 * once the one before it is over. A chapter's last mark is set as the game's own chapter ends, or by what leads out of it,
 * so none is left while something in it is still to do. A step names only whom the player has met, and a place only once the
 * story sends them there.
 */
export interface Bof4Step {
    readonly id: string;
    /** The place its mark is set in, or the one the player is sent to where that is a scene in no place of the Map's. */
    readonly at: string;
    /** The mark that ends it, as the scripts name it: which part, and which bit. */
    readonly mark: Bof4Mark;
    /** For a chapter's last step that can be done before the one in front of it: that one's mark, for which its own waits. */
    readonly after?: Bof4Mark;
    readonly title: string;
    readonly text: string;
}
export interface Bof4Chapter {
    readonly id: string;
    readonly title: string;
    readonly steps: readonly Bof4Step[];
}
const step = (id: string, at: string, part: number, bit: number, title: string, text: string): Bof4Step => ({ id: `step_${id}`, at, mark: [part, bit], title, text });

export const BOF4_STORY: readonly Bof4Chapter[] = [
    {
        id: 'desert',
        title: 'Lost in the desert',
        steps: [
            step('wreck', 'crash', 0, 0, 'See what is left', 'Look round the wreck and talk to Cray.'),
            step('crater', 'near-crash', 2, 0, 'Set out for a town', 'Leave the wreck and go on over the World Map. Something lies in your way: walk up to it.'),
            step('ledge', 'cliff', 2, 4, 'Get along the cliff', 'Where the path breaks off, walk on at the edge or press Cross, and you jump. Look behind the rocks for chests.'),
            step('tomb', 'tomb-first', 2, 9, 'Walk out of the tomb', 'You play somebody else for a while. Follow the one way out and talk to whoever stands on it.'),
            step('burning', 'near-tomb-first', 2, 12, 'Get through the woods', 'The way back is held, so go on. What stops you takes in fire and is weak to water. If it wears you down, change into a dragon.'),
            step('morning', 'cliff', 2, 14, 'Go on in the morning', 'You are back at the camp by the cliff. Walk on along the path to its end.'),
        ],
    },
    {
        id: 'sarai',
        title: 'Parts for the ship',
        steps: [
            step('look_for_parts', 'sarai', 4, 0, 'Look round the town', 'Sarai is the town ahead. Go in and look at the shops.'),
            step('password', 'road', 4, 10, 'Find out who sells them', 'A man near the inn sells what he knows, and an old man eating in the tavern has seen a good deal. The merchant they mean has left town: go out by the east road and stop where a “?” shows.'),
            step('black_market', 'sarai', 4, 14, 'Go below the tavern', 'Say the password in the tavern, go down, and talk to the one who builds ships.'),
            step('valley', 'valley', 4, 19, 'Fetch the material', 'The Valley is south of Sarai. At its shed you can hire a shovel or a dog for 25 zenny each: the dog finds the spot, and the shovel digs there.'),
            step('back_to_tavern', 'sarai', 4, 25, 'Take it back', 'The tavern is in Sarai. Heal before you go in, for there is a fight: fire and wind work best.'),
            step('another_road', 'near-valley', 4, 26, 'Look for another road', 'The highway is shut to you. Go towards the Valley again and stop at the “?” before it.'),
        ],
    },
    {
        id: 'chamba',
        title: 'Through the mist',
        steps: [
            step('chamba', 'chamba', 3, 1, 'Ask your way through', 'Chamba is to the north. Talk to the workers there, their boss too, about crossing the closed part of the town.'),
            step('guide', 'chamba', 3, 4, 'Find somebody to guide you', 'Look in the house where the workers sleep, and ask who can go into the mist unharmed.'),
            step('containers', 'north-chamba', 3, 9, 'Clear the way', 'You have two groups: SELECT changes from one to the other. A container sinks while somebody stands on it, so one group holds it down and the other walks over.'),
            step('mist', 'north-chamba', 3, 14, 'Go on to the far side', 'Only Ershin and Ryu can walk in the mist. What lives at the bottom is weak to fire and to holy magic, and earth hardly hurts it.'),
            step('repair', 'crash', 3, 15, 'Bring the parts back', 'You are out of the town on the desert’s side. Go back to the wreck.'),
        ],
    },
    {
        id: 'dam',
        title: 'Stuck in the mud',
        steps: [
            step('sluice', 'dam', 1, 4, 'Shut the sluice', 'Rhoppe, on the near side of the Dam, gives you the key. In the control room turn the flywheel slowly at first, then faster and faster, and throw the switch while it runs.'),
            step('lift', 'dam', 1, 9, 'Get over the Dam', 'Cross by the top of the sluice. Empty the three chests first: with the key handed in, the World Map lets nobody in here again. Then ask for the lift.'),
            step('mud', 'near-dam', 1, 15, 'See what is in the mud', 'Go on beyond the Dam and stop at the “?”.'),
            step('trapped_town', 'kyria', 1, 11, 'Ask about the way through', 'Kyria lies ahead. Its people love traps, so look where you tread. You need the mayor’s leave to go on: go to the mayor’s house.'),
            step('mayor', 'woods', 1, 13, 'Go after the mayor', 'A man at the edge of the Woods gives you bait. Put it on the tree stump, hide, and follow what comes for it. Its big mate is weak to fire.'),
            step('night', 'kyria', 1, 21, 'Rest in Kyria', 'Go back to the mayor’s house. In the night you play the other traveller for a while: talk to the man of the hut, then go out.'),
            step('passage', 'kyria', 1, 14, 'Take the passage', 'The way is open now. It begins up the road in Kyria. Walk through to the far end.'),
        ],
    },
    {
        id: 'synesta',
        title: 'The town of children',
        steps: [
            step('synesta', 'synesta', 5, 1, 'Ask for news', 'Synesta is the town ahead. Go to the big house with the children and talk to the Sister.'),
            step('chase', 'synesta', 5, 2, 'Catch the boy', 'Chino runs when you come near. Go round the other way to meet him, or drive him into a corner.'),
            step('ask_chino', 'synesta', 5, 5, 'Ask him', 'Go back to the house and talk to him. He wants another game first.'),
            step('hide_and_seek', 'synesta', 5, 13, 'Find the children', 'Each one you find tells you where the next is. The last got past the guard at the stairs while he was drinking: another way leads there from the town wall.'),
            step('cellars', 'synesta', 5, 16, 'Search below the town', 'Go down into the cellars and through to the far end.'),
            step('told', 'synesta', 5, 17, 'Hear what he saw', 'Go back to the house of the children.'),
            step('wealthy_man', 'synesta', 5, 21, 'Call on the merchant', 'Go to Marlok’s house. The man at the door wants a fight: he has no weak side, so heal first and keep somebody free to heal.'),
            step('thief', 'hideout', 5, 25, 'Get his goods back', 'The Hideout is a short way off. Close in on the thief and press Cross to catch him. Stand your people in the passages to shut them off.'),
            step('stolen_goods', 'synesta', 5, 24, 'Report to the merchant', 'Go back to Marlok. He has work for you before he helps.'),
            step('jars', 'wharf', 5, 27, 'Work at the Wharf', 'Put Cray in front, who can push what others can’t. Jars go to the north, barrels to the south. Break the old barrels that are in the way.'),
            step('crane', 'wharf', 7, 6, 'Work the crane', 'Lower the hook over a crate and set it down where it belongs. A quick job earns more.'),
        ],
    },
    {
        id: 'astana',
        title: 'Over the border',
        steps: [
            step('ambush', 'hut', 7, 12, 'Leave the hut', 'You play the other traveller again. Talk to the man of the hut and go out. What stands in the path takes in fire and is weak to water.'),
            step('causeway', 'kyoin', 7, 3, 'Get into the Causeway', 'You are in Kyoin. When nobody looks, go in among the crates and on to the great gate.'),
            step('ymechaf', 'west-gate', 7, 4, 'Go through the gate', 'Swords, arrows and earth do little to the one who stops you, so use magic of any other kind.'),
            step('town_of_soldiers', 'astana', 7, 8, 'Find a way into the fort', 'Astana is the town ahead. The fort’s water comes by the Aqueduct: get somebody to talk about it.'),
            step('gondola', 'aqueduct', 7, 9, 'Follow the water in', 'The guard at the Aqueduct is waiting for somebody to mend it. Let him think that is you.'),
            step('search_fort', 'astana', 7, 2, 'Search the fort', 'Go up through the building, look into every room, and save at the diary.'),
        ],
    },
    {
        id: 'ludia',
        title: 'Far from help',
        steps: [
            step('held', 'ludia', 6, 12, 'Wait to be heard', 'Talk to everybody in the room until you are sent for.'),
            step('castle_gate', 'ludia', 6, 14, 'Go out of the castle', 'Walk down and leave Ludia.'),
            step('chief_wanted', 'worent', 6, 23, 'Go to Worent', 'Go through Wychwood, the forest near Ludia, and on to Worent by the Plains. Talk to the elders in the big house there.'),
            step('camp', 'camp', 6, 15, 'Find the camp', 'The Plains are too big to cross on foot: ask by the pen in Worent, and try the whelk when no horse will do. Ride east to the big stone, then north-east from it, towards the smoke.'),
            { ...step('smith', 'mt-glom', 6, 24, 'Climb Mt. Glom', 'Ask in Worent how one gets there: ride east to the big stone, then south. Climb to the top and talk to the smith.'), after: [6, 15] },
        ],
    },
    {
        id: 'dreams',
        title: 'The Land of Dreams',
        steps: [
            step('faeries_again', 'wychwood', 8, 0, 'Look for faeries', 'Go to Wychwood and shake the tree a bird sits in. Somebody has to fight alone there: wind works, and blades and earth hardly do.'),
            step('dream', 'wychwood', 8, 10, 'Wake from the dream', 'Do what the faeries ask, one small helper after another. What sleeps at the end is very weak to holy magic.'),
            step('smith_again', 'mt-glom', 8, 11, 'Take the smith his dewdrop', 'Climb Mt. Glom again and talk to the smith.'),
            step('back_to_ludia', 'ludia', 8, 13, 'Bring it to Ludia', 'Go to the castle in Ludia and talk to those who hold Cray. Heal first and learn what combos you can.'),
            step('nursed', 'sonne', 8, 26, 'Rest in the farmhouse', 'You play the other traveller. Talk to the woman of the house and look round.'),
            step('night_escape', 'ludia-night', 8, 25, 'Get out by night', 'Keep out of the guards’ sight. If one sees you, you have a single turn before they call for help: they are weak to magic, so put spells together in a combo.'),
        ],
    },
    {
        id: 'wyndia',
        title: 'The city of the wind',
        steps: [
            step('camp_again', 'camp', 9, 0, 'Go back to the camp', 'Over the Plains to the camp again: from the big stone, north-east.'),
            step('key', 'camp', 9, 3, 'Ask what to do next', 'Talk to everybody by the fire until you are given a key.'),
            step('ruins', 'shrine', 9, 7, 'Go through the ruins', 'The ruins lie to the east. The key opens a hidden door by the altar, and the way goes on through Ahm Fen.'),
            step('king', 'wyndia', 10, 0, 'Speak to the king', 'Go up through Wyndia to the castle. The lift runs on the windmills.'),
            step('oracle', 'kasq-woods', 10, 1, 'Find the Oracle', 'Kasq Wds is the forest to the east. On a log you ride: lean against the way it turns, and jump where the path goes on.'),
            step('relic', 'wyndia', 10, 3, 'Fetch the relic', 'It lies in the caves below the castle. When the wind blows, wait in a hollow, and run on when it drops.'),
            step('tower', 'pungtap', 10, 8, 'Climb the tower', 'Pung’tap is the tower in the wind. Jump when the wind blows your way, and it carries you across. The soldiers who come can’t be beaten: hold out.'),
            step('tower_top', 'pungtap', 10, 10, 'Come round', 'Talk to everybody.'),
        ],
    },
    {
        id: 'chek',
        title: 'The hidden village',
        steps: [
            step('snow', 'near-ice-peak', 10, 4, 'Go towards the snow', 'Go on over the World Map and stop at the “?” before Ice Peak.'),
            step('ice_peak', 'chek', 11, 0, 'Cross Ice Peak', 'Roll a snowball to make it grow, and push it into a gap to fill it. Chek lies on the far side: talk to the Abbess.'),
            step('spirit_way', 'chek', 11, 4, 'Go where you are sent', 'Talk to the Abbess and to Ershin, and let them send you on.'),
            step('four_pillars', 'beyond-chek', 11, 27, 'Beat the four', 'Each of the four takes in one element and is very weak to its opposite. Water beats fire, and fire water. Earth beats wind, and wind earth.'),
            step('hall', 'chek', 11, 12, 'Hear the answer', 'Back in Chek, talk to everybody with the Abbess. Then go out of the house and talk to those outside.'),
            step('mountain_god', 'sonne', 11, 17, 'See to the beast', 'You play the other traveller again. Leave the farmhouse and follow the noise in the village.'),
            step('dream_talk', 'beyond-chek', 11, 20, 'Ask in a dream', 'Back in Chek, sleep, then talk to the one with all the answers.'),
            step('eye', 'chek', 11, 21, 'Hear what to do', 'Talk to the Abbess and to Ershin in the Abbess’ room.'),
            step('calling', 'near-sinchon', 11, 22, 'Go to call the dragons', 'Sinchon is out in the wilds beyond Chek. Stop at the “?” before it.'),
        ],
    },
    {
        id: 'sinchon',
        title: 'The meeting',
        steps: [
            step('stone_ring', 'sinchon', 12, 0, 'Go to the top of Sinchon', 'Walk up through the ruins and out to the open place.'),
            step('leave_farm', 'sonne', 12, 21, 'Leave the farmhouse', 'You play the other traveller. Talk to the woman of the house, and go out.'),
            step('mt_yogy', 'mt-yogy', 12, 6, 'Climb Mt. Yogy', 'The path goes up from Sonne. Earth hurts what lives at the top, and wind hardly does.'),
            step('dragons_word', 'sinchon', 12, 7, 'Hear them out', 'Listen to the end, and talk to everybody.'),
            step('woken', 'chek', 12, 17, 'Go back to Chek', 'Talk to everybody in Chek until you have a plan.'),
            step('night_plains', 'plains-night', 12, 23, 'Camp on the way', 'Go on over the World Map to the Plains, and talk to everybody by the fire.'),
            step('wait_there', 'plains', 12, 26, 'Cross the Plains', 'Go on over the Plains.'),
        ],
    },
    {
        id: 'prisoner',
        title: 'The empty village',
        steps: [
            step('captain', 'empty-village', 13, 0, 'Face the captain', 'The first of them can’t be hurt, whatever you do: hold out and heal.'),
            step('barn', 'empty-village-later', 13, 3, 'Get everybody free', 'Talk to the others until something gives, then look for the way out.'),
            step('mountain_path', 'sonne', 13, 6, 'Go over the mountain', 'You play the other traveller. Take the path out of Sonne.'),
            step('sanctum', 'sanctum', 13, 7, 'Go through the Sanctum', 'Walk to the inner room. A dragon’s crystal lies there: take it, for it gives you another shape.'),
            step('soma', 'soma', 13, 9, 'Go on to Soma', 'Soma is the town ahead. A chest stands outside it, and you reach it from the town only: take it first, for nobody comes back here.'),
            step('chek_again', 'chek', 13, 4, 'See how they are in Chek', 'Talk to those who wait in Chek.'),
            step('new_friend', 'chek-later', 13, 5, 'Talk it over', 'Talk to everybody, and decide where to go.'),
            step('raft', 'mt-ryft', 13, 12, 'Go down the river', 'Climb Mt. Ryft to the raft. Steer it with left and right: each time it touches the bank it loses a piece.'),
        ],
    },
    {
        id: 'sea',
        title: 'The way to the sea',
        steps: [
            step('sandflier', 'shyde', 14, 2, 'Ask for a passage', 'Go to Shyde and talk to the one in charge of the ships. They cost too much, so ask the merchants if one will take you. Shop in Kyoin before you do: the stalls there go for good, and no other shop sells the Scramasax, the Magic Wand, the Steel Bat and the Chain Cap.'),
            step('kyoin_again', 'kyoin', 14, 3, 'Try the Causeway', 'You are in Kyoin again. Ask at the great gate.'),
            step('marlok', 'kyoin', 14, 6, 'Find another way', 'A merchant you know is among the crates. Talk to him.'),
            step('put_off', 'near-mt-giga', 14, 7, 'Go on by foot', 'Look round, then set out over Mt. Giga.'),
            step('wagons', 'checkpoint', 14, 9, 'Get past the Chkpoint', 'Wait for the dark. Then push the wagons together, up to the gate, and climb over.'),
            step('sailors', 'shikk', 14, 11, 'Ask for a ship', 'Shikk is the harbour beyond, and its sailors sit in the pub.'),
            step('blessing', 'fane', 14, 15, 'Get the blessing', 'The Fane is by the sea, near Shikk. Throw something into the water to wake what lives there. Then show the sailors what you were given.'),
            step('mast', 'shikk', 14, 20, 'Show what you can do', 'Up on the mast, jump on the others’ heads to throw them down. Then talk to the captain.'),
            step('stowaway', 'aboard', 14, 23, 'Look below deck', 'Search the ship to the bottom, then go up and tell the captain.'),
            step('no_wind', 'aboard', 14, 25, 'Ask for the boat', 'The wind is gone. Talk to the captain about the island, and to Iggy, who rows you there.'),
            step('cove', 'cove', 14, 27, 'Look round the island', 'Go through the Cove to the end. Fire and earth hurt the two who live there.'),
            step('sail', 'at-sea', 14, 29, 'Sail on', 'Raise the sails when the wind blows your way. When it turns against you, take them in and drop the anchor. You can row too, but everything uses up supplies.'),
            step('ashore', 'lyp', 14, 30, 'Go ashore', 'Talk to the captain in Lyp.'),
        ],
    },
    {
        id: 'pabpab',
        title: 'What will be, will be',
        steps: [
            step('pabpab', 'pabpab', 15, 7, 'Find their village', 'Somebody lies on the path near Lyp. Give them food, then more food, then medicine. Then follow them to Pabpab, south of Lyp.'),
            step('sick', 'pabpab', 15, 10, 'Ask for the way over', 'Talk to the man from the mainland, then look in on the one who is ill.'),
            step('herb', 'at-sea', 15, 12, 'Fetch the herb', 'Ask in Lyp where it grows: on an island to the east. Borrow the ship there and sail. Row out to the island in the small boat to search it.'),
            step('medicine', 'pabpab', 15, 13, 'Bring the herb', 'Take it to the one who is ill, in Pabpab.'),
            step('dance', 'pabpab', 15, 16, 'Hear how they are', 'Talk to the man from the mainland, then look in on the one who was ill.'),
            { ...step('tide', 'pabpab', 15, 17, 'Wait for the tide', 'Talk to those outside when you are ready to leave.'), after: [15, 16] },
        ],
    },
    {
        id: 'saldine',
        title: 'Lost in the marsh',
        steps: [
            step('flats', 'saldine', 15, 19, 'Cross the flats', 'Follow your guides over the mud while the tide is out.'),
            step('marsh_night', 'saldine', 15, 22, 'Look for a way', 'Try each path. When none goes on, go back to the others.'),
            step('capital_gate', 'chedo', 15, 24, 'Ask about the city', 'You play the other traveller. Talk to the man on the road.'),
            step('marsh_search', 'saldine', 15, 28, 'Look for the one who is gone', 'Follow the only new path, and press on to its end.'),
            step('marsh_talk', 'saldine', 16, 5, 'Talk by the fire', 'Go back and talk to everybody.'),
            step('old_castle', 'castle', 16, 9, 'Walk up to the castle', 'You play the other traveller. Go up to the gates, and past the one who guards them.'),
            step('throne', 'castle-inside', 16, 22, 'Go to the throne', 'Go through the halls towards the throne. Two stop you one after the other: water hurts both, and fire heals them. The three at the end shrug off fire, water, wind and earth, so use blows.'),
            step('out_of_marsh', 'saldine', 16, 19, 'Get out of Saldine', 'Follow the newly found path, and take the chests here on your way.'),
        ],
    },
    {
        id: 'west',
        title: 'The road to the capital',
        steps: [
            step('fu', 'chiqua', 17, 1, 'Ask in Chiqua', 'Chiqua is the first village. The man with the white face can help you up the river, if you bring him something rare to sell.'),
            step('rare_thing', 'chiqua', 17, 2, 'Bring him something rare', 'Koshka, by the Shan River, makes jars: order one, and come back later for it. A Salmon or a Sea Bream will do too, if you fish. En Jhou, the ruins east of the river, is worth a look on the way: weak walls break there.'),
            step('chickens', 'pauk', 17, 16, 'Do them a good turn', 'Go up the River: its gates open only when the valve before them is shut, and floating boxes make a bridge. In Pauk an old man’s bird is lost. It is near Pauk: chase it into the coop, then talk to him.'),
        ],
    },
    {
        id: 'highway',
        title: 'What the capital hides',
        steps: [
            step('emperors_tomb', 'tomb', 18, 2, 'Go through the Tomb', 'The gate at Kwanso is shut, but Pauk knows of a road through the Emperor’s Tomb, to the north-east. Its guard is weak to fire and hardly feels blades. Each shut way has its key in a side room. Of the pair inside, one is hurt by blows only, the other by magic only.'),
            step('highway', 'highway', 18, 7, 'Try the Highway', 'There is a camp before it where you can rest. The Highway’s soldiers let nobody by: talk to them.'),
            step('general', 'astana', 18, 9, 'Ask for the general', 'Go back to Astana, to the big building, and ask the soldiers.'),
            step('fort_again', 'astana', 18, 13, 'Look below the fort', 'Go down past the monsters to the far end. No blade you have cuts what is in the way.'),
            step('courtier', 'kwanso', 18, 15, 'Find the one with the sword', 'The people at Kwanso know where he went. Talk to everybody there, twice.'),
            step('cut', 'astana', 18, 17, 'Go back with the sword', 'Go to where the way was shut, below the fort in Astana.'),
            step('found', 'astana', 18, 21, 'See who is there', 'Talk to everybody, and go in where they let you.'),
            step('farewell', 'astana', 18, 27, 'Do as you are asked', 'Go in once more, and stay to the end.'),
        ],
    },
    {
        id: 'chedo',
        title: 'The gates of Chedo',
        steps: [
            step('ruined_town', 'astana', 19, 1, 'See what is left of it', 'Walk to its end. Two things lie in the hall here, a bag and a chest: take them on your way.'),
            step('to_chedo', 'plains', 19, 4, 'Set out for Chedo', 'Talk to everybody by the fire, and sleep. See to your weapons first.'),
            step('chedo', 'chedo', 19, 6, 'Go into the city', 'Chedo is at the end of the Highway. The beast there takes little from blows and is weak to magic.'),
            step('general_again', 'chedo', 19, 8, 'Hear the general', 'Go up to the palace gates.'),
        ],
    },
    {
        id: 'castle',
        title: 'The last way',
        steps: [
            step('last_castle', 'castle-inside', 22, 0, 'Go to the castle', 'It lies beyond Chedo. From here you can still go back to every place you know: SELECT on the World Map takes you there.'),
            step('seals', 'castle-inside', 22, 7, 'Open the seals', 'Each door with a coloured seal needs its key. The night watch keeps one key in its own room, and the others lie on the upper floors. A strong beast keeps one of them: fire and wind hurt it, blades and earth hardly do.'),
            step('throne_again', 'castle-later', 22, 5, 'Go up to the throne', 'Go on through the sealed doors to the top. Heal and save on the way.'),
            step('last_stairs', 'castle-later', 23, 1, 'Finish it', 'Save at the last diary. What waits first is weak to magic and hardly feels blows. Bring everything that heals, and keep all six ready to change places.'),
        ],
    },
];

export const BOF4_STEPS: readonly Bof4Step[] = BOF4_STORY.flatMap(chapter => chapter.steps);

/** The steps that end by somebody who stands in one spot, or by a spot one comes to: they have a mark on the Map (goals.ts). The others end by a scene, or by code. */
export const BOF4_GOALS: ReadonlySet<string> = new Set([
    'crater', 'tomb', 'look_for_parts', 'black_market', 'back_to_tavern', 'another_road', 'guide', 'ask_chino', 'castle_gate', 'chief_wanted', 'camp', 'smith', 'smith_again',
    'nursed', 'key', 'ruins', 'oracle', 'spirit_way', 'hall', 'mountain_god', 'calling', 'stone_ring', 'dragons_word', 'night_plains', 'wait_there', 'mountain_path', 'sanctum',
    'sandflier', 'put_off', 'blessing', 'mast', 'medicine', 'dance', 'fu', 'highway', 'courtier', 'found',
].map(id => `step_${id}`));
export const bof4GoalPin = (step: string): string => `goal_${step}`;

/** Next leaves a chapter once its last step is over, so one that can be done early waits for the step before it. */
const over = ({ mark, after }: Bof4Step): Condition => (after ? { all: [bof4MarkSet(after), bof4MarkSet(mark)] } : bof4MarkSet(mark));

/** A step and its chapter are told once the step before is over; the first is open from the start. */
function told(one: Bof4Step | undefined): { revealWhen?: Condition } {
    const last = one && BOF4_STEPS[BOF4_STEPS.indexOf(one) - 1];
    return last ? { revealWhen: over(last) } : {};
}

export const BOF4_WALKTHROUGH: Walkthrough = {
    chapters: BOF4_STORY.map(({ id, title, steps }) => ({
        id: `story_${id}`,
        title,
        ...told(steps[0]),
        steps: steps.map(one => ({ id: one.id, title: one.title, text: one.text, locationId: one.at, ...(BOF4_GOALS.has(one.id) ? { pinId: bof4GoalPin(one.id) } : {}), ...told(one), done: over(one) })),
    })),
};

/** A step, by its short name. */
export function bof4StepNamed(id: string): Bof4Step {
    const step = BOF4_STEPS.find(s => s.id === `step_${id}`);
    guardNotNull(step, () => `no step ${id}`);
    return step;
}
/** Whether the story is past a step, by the rule Next has. */
export const bof4Over = (id: string): Condition => over(bof4StepNamed(id));
