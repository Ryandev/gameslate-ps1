/*
 * The story in short steps, in our own words: the place, and the one trick worth knowing. Nothing here is the
 * game's text, and no title says how a step turns out. `until` is the story's own count at which the disc's
 * scripts say the step is over (`fields.disc.test.ts` finds each of them set there); `place` is the field it is
 * done in, or the World Map.
 */
export interface Ff9Fight {
    readonly name: string;
    readonly tip: string;
}
export interface Ff9Step {
    /** Never changes once released: a player's own ticks are kept by it. */
    readonly id: `step_${string}`;
    readonly title: string;
    readonly text: string;
    readonly place: number | 'world';
    /** The World Map's own number for the place to walk to while the step is next; none where nobody walks there. */
    readonly way?: number;
    /** The story's count once it is over. */
    readonly until: number;
    /** Shown once the player is on the step: a name can tell. */
    readonly fight?: Ff9Fight;
    readonly lostAfter?: string;
}
export interface Ff9Chapter {
    readonly id: `chapter_${string}`;
    readonly title: string;
    readonly steps: readonly Ff9Step[];
}

const DISC_1: readonly Ff9Chapter[] = [
    {
        id: 'chapter_alexandria', title: 'The night of the play',
        steps: [
            { id: 'step_ship_meeting', title: 'Join the meeting on the theatre ship', place: 50, until: 1000, text: 'Light the candle in the dark room, and the others come in. The fight that follows is only practice, but it can be lost.', fight: { name: 'Masked Man', tip: 'Steal before you win: he carries a Potion, a Wrist and a Mage Masher.' } },
            { id: 'step_town_ticket', title: 'Take your ticket to the square', place: 103, until: 1150, text: 'Walk up the main street to the ticket booth before the castle. Look behind counters and in corners on the way: much of what lies about is hard to see.' },
            { id: 'step_town_kid', title: 'Go with the boy to the steeple', place: 105, until: 1154, text: 'Speak to the boy in the alley, and keep watch for him while he borrows a ladder. Then climb the steeple after him.' },
            { id: 'step_roofs', title: 'Cross the roofs to the castle', place: 116, until: 1190, text: 'Follow the boy over the planks. After the show starts, press the buttons as they come up in the sword fight: the better it goes, the more Gil.' },
            { id: 'step_find_princess', title: 'Look for the princess in the castle', place: 150, until: 1400, text: 'Get past the guards on the stairs. When you lead the knight, find his men about the castle and send them all out to search before you climb the tower.' },
            { id: 'step_ship_chase', title: 'Get away below the stage', place: 55, until: 1600, text: 'Run through the ship’s lower rooms. There is one way only, and somebody behind you.' },
            { id: 'step_on_stage', title: 'Finish the play', place: 68, until: 1900, text: 'You are on stage in front of everybody. Play your part to the end.' },
        ],
    },
    {
        id: 'chapter_evil_forest', title: 'Evil Forest',
        steps: [
            { id: 'step_forest_first', title: 'Search the trees near the wreck', place: 251, until: 2040, text: 'Follow the only path away from the ship until you meet something in a cage.', fight: { name: 'Prison Cage', tip: 'It is weak to fire. Whoever is inside has health of their own, so win quickly.' } },
            { id: 'step_wreck_talk', title: 'Speak to everyone aboard the wreck', place: 207, until: 2200, text: 'See the sick and the well in the cabins, then the boss in his room. He wants a fight before he lets you go.', fight: { name: 'Baku', tip: 'Steal his Iron Sword before you win.' } },
            { id: 'step_wreck_leave', title: 'Gather a party and leave the ship', place: 204, until: 2280, text: 'Speak to the knight and to Vivi, take what lies in the storage, and go back to the forest.' },
            { id: 'step_forest_nest', title: 'Go down to the heart of the forest', place: 257, until: 2300, text: 'Heal at the spring and save there. The path ends in a pit.', fight: { name: 'Plant Brain', tip: 'It is weak to fire: let Vivi put Fire on Steiner’s sword each turn.' } },
            { id: 'step_forest_run', title: 'Run', place: 261, until: 2400, text: 'Keep moving towards the way out. Win the small fights fast and don’t stop to look about.' },
            { id: 'step_to_ice_cavern', title: 'Walk south to the cave in the cliff', place: 'world', way: 4, until: 2500, text: 'A cave opens in the foot of the cliffs south of the forest. It is the only way up.' },
        ],
    },
    {
        id: 'chapter_ice_and_dali', title: 'Ice Cavern and Dali',
        steps: [
            { id: 'step_ice_cavern', title: 'Climb through the Ice Cavern', place: 301, way: 4, until: 2510, text: 'Vivi can melt walls of thin ice, and chests stand behind some of them.' },
            { id: 'step_ice_waterfall', title: 'Find what makes the cold', place: 309, way: 4, until: 2525, text: 'You go on alone here. Go up to the frozen falls.', fight: { name: 'Black Waltz No. 1 and Sealion', tip: 'The beast is weak to fire, and ice heals it. Beat the caster first.' } },
            { id: 'step_ice_out', title: 'Leave the cave for the village', place: 350, way: 14, until: 2600, text: 'Go up out of the cold. The village is the first thing you see from the top.' },
            { id: 'step_dali_shops', title: 'Look round the village of Dali', place: 354, way: 14, until: 2640, text: 'After the rest at the inn, speak to Dagger in the shop and see the pub. The mayor’s house has a key for the windmill’s locked door.' },
            { id: 'step_dali_windmill', title: 'Find where Vivi went', place: 358, way: 14, until: 2700, text: 'Listen at the back of the windmill, then go inside it. The way down is under the hatch.' },
            { id: 'step_dali_underground', title: 'Go through the rooms under the village', place: 403, way: 14, until: 2790, text: 'Go on past the barrels and the machines. The chests down here are easy to run past.' },
            { id: 'step_dali_mountain', title: 'Bring the captain back from the mountain', place: 457, way: 13, until: 2810, text: 'Steiner looks for a ride at the shack on the mountain. The old man there likes coffee, which pays off later in the game.' },
            { id: 'step_dali_field', title: 'Get to the airship in the field', place: 454, way: 14, until: 2900, text: 'Go up to the ship while it is loading.', fight: { name: 'Black Waltz No. 2', tip: 'He is weak to wind. Steal his Steepled Hat and Leather Plate.' } },
            { id: 'step_cargo_ship', title: 'Take the ship’s wheel', place: 503, until: 2980, text: 'Climb down to the engine, then up to the bridge, and turn the ship round.', fight: { name: 'Black Waltz No. 3', tip: 'He is weak to wind, and carries Silver Gloves and a Linen Cuirass.' } },
        ],
    },
    {
        id: 'chapter_lindblum', title: 'Lindblum',
        steps: [
            { id: 'step_lindblum_regent', title: 'Meet the regent of Lindblum', place: 600, until: 3050, text: 'Go in from the dock and ride the lift to the top.' },
            { id: 'step_lindblum_town', title: 'Spend an evening in the town', place: 571, until: 3110, text: 'Ride the air cab from the castle to the Business District and see the shops and the pub. Then sleep at the inn.' },
            { id: 'step_lindblum_back', title: 'Get back up to the castle’s top', place: 612, until: 3155, text: 'The guard at the lift won’t let you by as you are. One of his fellows sleeps on duty upstairs, and his clothes fit. Look through the telescope on the roof: it names the places about.' },
            { id: 'step_lindblum_hunt', title: 'Hunt in the festival', place: 575, until: 3180, text: 'Choose what each hunter wants for a prize, and that is what the winner gets. Then beat as many beasts in the streets as you can before the clock runs out. The big one in the Business District is worth most.', fight: { name: 'Zaghnol', tip: 'It is weak to water, and thunder does it little harm. Steal its Needle Fork.' }, lostAfter: 'the hunt is held once' },
            { id: 'step_lindblum_leave', title: 'Leave by the castle’s lower gate', place: 618, way: 21, until: 3710, text: 'After the talk upstairs, ride the lift to the Base Level and take the car to the Dragon’s Gate. Qu’s Marsh, on the way north, has somebody who would like to come along, and the forest east of the castle has a chocobo.' },
        ],
    },
    {
        id: 'chapter_burmecia', title: 'Gizamaluke and Burmecia',
        steps: [
            { id: 'step_grotto', title: 'Open the grotto’s doors with bells', place: 703, way: 21, until: 3730, text: 'Each door takes one bell and breaks it. The wounded soldiers hand you theirs, and some lie in chests. The moogles in the side room want a Kupo Nut.' },
            { id: 'step_grotto_master', title: 'Go up to the great bell', place: 705, way: 21, until: 3740, text: 'Save before you go into the last room.', fight: { name: 'Gizamaluke', tip: 'He is weak to thunder and wind. Steal his Magus Hat and Ice Staff.' } },
            { id: 'step_south_gate_first', title: 'Follow those on the other road', place: 801, way: 18, until: 3800, text: 'The knight and his bag are at the gate. Then your own road goes on north to the city in the rain.' },
            { id: 'step_burmecia_houses', title: 'Look for people in the rain', place: 752, way: 18, until: 3850, text: 'Go through the houses on both sides. Some floors give way and some doors are shut, so the way goes up and over the balconies.' },
            { id: 'step_burmecia_bell', title: 'Open the way to the palace', place: 757, way: 18, until: 3880, text: 'The door to the upper town takes a bell. Look for it in the houses on the far side.' },
            { id: 'step_burmecia_palace', title: 'Go up to the palace', place: 768, way: 18, until: 3900, text: 'Save at the well before the stairs.', fight: { name: 'Beatrix', tip: 'She ends the fight herself, so stay alive. Steal her Mythril Sword and Chain Plate.' } },
        ],
    },
];

const DISC_2: readonly Ff9Chapter[] = [
    {
        id: 'chapter_treno', title: 'South Gate and Treno',
        steps: [
            { id: 'step_summit_station', title: 'Take the cable car over the mountains', place: 809, until: 4230, text: 'Speak to everyone in the rest stop while you wait, then board.', fight: { name: 'Black Waltz No. 3', tip: 'He has little health left this time. Steal his Steepled Hat and staves.' } },
            { id: 'step_to_treno', title: 'Go on to the city of night', place: 'world', way: 6, until: 4400, text: 'Get off at the gate to the south, and walk east to Treno.' },
            { id: 'step_treno_alone', title: 'Find the princess in Treno', place: 904, way: 6, until: 4430, text: 'Look in the knight’s house and at the auction. Her purse is gone, and the thief is not far.' },
            { id: 'step_treno_dock', title: 'Do the job by night at the dock', place: 916, way: 6, until: 4450, text: 'Meet the others in the pub, and say you are ready when you are.' },
            { id: 'step_treno_tower', title: 'See the teacher in his tower', place: 914, way: 6, until: 4500, text: 'He knows a quick road to Alexandria, under the tower.' },
            { id: 'step_gargan_roo', title: 'Ride the gargant to Alexandria', place: 953, until: 4600, text: 'Pull the lever that sends a gargant to your side, and give it the flower it likes.', fight: { name: 'Ralvurahva', tip: 'It is weak to ice. Steal its Mythril Fork and Bone Wrist.' } },
        ],
    },
    {
        id: 'chapter_cleyra', title: 'Cleyra',
        steps: [
            { id: 'step_cleyra_climb', title: 'Climb the great tree', place: 1000, way: 19, until: 4700, text: 'The holes in the walls hold levers and gifts. Where the sand runs like a river, get off at the edges before it takes you down.' },
            { id: 'step_cleyra_town', title: 'Look round the settlement', place: 1055, way: 19, until: 4720, text: 'Take the walk round the town, then go up to the cathedral.' },
            { id: 'step_cleyra_antlion', title: 'Help at the sand pit', place: 1052, way: 19, until: 4730, text: 'Run back down to the entrance.', fight: { name: 'Antlion', tip: 'It is weak to ice, and water heals it. Steal its Gold Helm and Mythril Vest.' } },
            { id: 'step_cleyra_soldiers', title: 'Get the people up to the cathedral', place: 1108, way: 19, until: 4980, text: 'At each fork, choose the way that keeps clear of the soldiers. Those you bring home safely thank you with gifts in the cathedral.', fight: { name: 'Beatrix', tip: 'As before, she ends the fight herself. Steal her Ice Brand and Thunder Gloves.' }, lostAfter: 'this is the last time in Cleyra' },
            { id: 'step_red_rose', title: 'Follow them aboard the warship', place: 1150, until: 5030, text: 'Listen on deck, then use the way in the cabin that brought the black mages.' },
        ],
    },
    {
        id: 'chapter_castle_rescue', title: 'Back to the castle',
        steps: [
            { id: 'step_dungeon', title: 'Get out of the castle’s dungeon', place: 1208, until: 5050, text: 'Swing the cage to and fro in time until it reaches the ledge. You then have thirty minutes for all that follows.' },
            { id: 'step_castle_princess', title: 'Reach the chapel before the time is up', place: 1205, until: 5100, text: 'Light the candle in the Queen’s room to open the stairs behind the wall.', fight: { name: 'Zorn and Thorn', tip: 'One gives the other his power before a big spell. Hit the one who has it, and it is lost.' } },
            { id: 'step_castle_beatrix', title: 'Fight in the Queen’s room', place: 1223, until: 5120, text: 'Heal before you go upstairs again.', fight: { name: 'Beatrix', tip: 'The same as before: last until she stops. Steal her Survival Vest and Ice Brand.' } },
            { id: 'step_castle_out', title: 'Leave through the cellars', place: 955, until: 5300, text: 'Go down while others hold the way behind you.', fight: { name: 'Ralvuimago', tip: 'It is weak to ice. Steal its Adaman Vest and Oak Staff.' } },
            { id: 'step_pinnacle_rocks', title: 'Find the old man’s five stories', place: 1251, until: 5590, text: 'Five shades stand among the rocks, and each tells a piece. Told in order they are Beginning, Cooperation, Silence, then Hero or Human. Both endings are right.' },
            { id: 'step_lindblum_ruins', title: 'Go down into Lindblum', place: 1300, way: 25, until: 5690, text: 'Walk through the town to the castle. The shops have new things.' },
        ],
    },
    {
        id: 'chapter_outer_continent', title: 'The other continent',
        steps: [
            { id: 'step_marsh_tunnel', title: 'Find the old mine in Qu’s Marsh', place: 1422, way: 22, until: 5900, text: 'Go into the marsh north of the castle and through its tall grass to the hole at the back.' },
            { id: 'step_fossil_roo', title: 'Cross Fossil Roo on the gargants', place: 1424, until: 5990, text: 'Something heavy runs after you at the start: keep going. The levers further in turn the gargants’ tracks, and at the mining site you can dig for treasure.', fight: { name: 'Lani', tip: 'Steal her Coral Sword and Gladius.' } },
            { id: 'step_conde_petie', title: 'Pass the village on the bridge', place: 1501, way: 33, until: 6130, text: 'The villagers let you by once you greet them their way. Ask about somebody who looks like Vivi.' },
            { id: 'step_dead_forest', title: 'Find the village in the wood', place: 1463, way: 31, until: 6207, text: 'In a wood south-east of the bridge village the paths go round in circles. The signs tell where owls live, and those you look for live where there are none.' },
            { id: 'step_mage_village', title: 'Stay the night with the mages', place: 1454, way: 31, until: 6240, text: 'See the graveyard and the shops, then go to the inn.' },
            { id: 'step_wedding', title: 'Earn the right to the holy road', place: 1505, way: 33, until: 6300, text: 'Only the newly wed may take the road beyond the bridge village. Speak to the priest.' },
            { id: 'step_mountain_path', title: 'Climb the holy road', place: 1555, way: 36, until: 6600, text: 'Four coloured stones lie along the way. Take each of them to the big stone figure in the middle for a gift.', fight: { name: 'Hilgigars', tip: 'It heals itself when it is hurt, so save your strongest blows for then. Steal its Fairy Flute and Mythril Fork.' } },
        ],
    },
    {
        id: 'chapter_iifa_tree', title: 'Madain Sari and the Iifa Tree',
        steps: [
            { id: 'step_madain_sari', title: 'Be a guest in Madain Sari', place: 1601, way: 34, until: 6622, text: 'Look at the wall at the back of the ruins. In the kitchen, choose who digs and who fishes, and cook for everybody who is there, the small ones too.' },
            { id: 'step_madain_evening', title: 'Have dinner and go on', place: 1606, way: 37, until: 6700, text: 'After the night, meet the others at the way out.' },
            { id: 'step_iifa_inside', title: 'Go down inside the Iifa Tree', place: 1756, way: 37, until: 6730, text: 'Ride the leaf down, and speak to everyone when it stops. The dead who walk here are weak to holy magic.', fight: { name: 'Soulcage', tip: 'It is weak to fire and holy magic. Steal its Brigandine, Magician Cloak and Oak Staff.' } },
            { id: 'step_iifa_out', title: 'Leave the tree', place: 1757, until: 6795, text: 'Go up again, and answer the call from Madain Sari.' },
            { id: 'step_madain_theft', title: 'Go back to Madain Sari', place: 1605, way: 34, until: 6840, text: 'Something was taken. Go to the wall at the back.', fight: { name: 'Scarlet Hair', tip: 'You are alone. Steal his Poison Knuckles, and keep your health above half.' } },
            { id: 'step_madain_leave', title: 'Set out for the tree again', place: 1600, until: 6890, text: 'Speak to everyone, then choose who comes along.' },
            { id: 'step_iifa_battle', title: 'Get to the shore below the tree', place: 1663, way: 37, until: 7010, text: 'Climb down along the roots.' },
        ],
    },
];

const DISC_3: readonly Ff9Chapter[] = [
    {
        id: 'chapter_coronation', title: 'Alexandria and Treno again',
        steps: [
            { id: 'step_alexandria_pub', title: 'See how everyone is doing', place: 1861, until: 7100, text: 'Vivi goes through the town to the theatre and then to the castle.' },
            { id: 'step_alexandria_castle', title: 'Say your goodbyes at the castle', place: 1816, until: 7300, text: 'Take the boat over from the dock. The neptune statue in the castle’s yard hides something.' },
            { id: 'step_treno_cards', title: 'Play in the card tournament', place: 1903, until: 8000, text: 'You need five cards to enter the stadium, and win one card with each game. Somebody by the door sells them.' },
            { id: 'step_alexandria_night', title: 'Do what you can for the city', place: 2050, until: 8800, text: 'Send the knights where they are needed: each goes best with a job that fits him. Then hold out in the streets and climb to the altar.' },
            { id: 'step_lindblum_recover', title: 'Find the others in Lindblum', place: 2161, until: 9300, text: 'Speak to everybody in the castle, then go to the meeting. If a friend of yours speaks no word, leave it for now.' },
            { id: 'step_three_potions', title: 'Bring the three potions', place: 2107, until: 9330, text: 'Ask on the square of the Business District, in the painter’s studio and in the street of the Theater District. One potion is at each.' },
            { id: 'step_take_ship', title: 'Take the ship that runs without Mist', place: 2169, until: 9400, text: 'Go from the meeting to the lift, down to the Base Level, and out to the harbour. The ship sails the sea and lands on beaches.' },
        ],
    },
    {
        id: 'chapter_desert_palace', title: 'The Desert Palace',
        steps: [
            { id: 'step_mages_again', title: 'Ask the black mages', place: 1450, way: 31, until: 9450, text: 'Sail to the other continent and walk to their village. Those who stayed know where the desert is that you want, and a ship is the way to it.' },
            { id: 'step_quicksand', title: 'Let the desert take you', place: 'world', until: 9510, text: 'East on the same continent is a desert with whirling pits. Step into the one with no beast in it.' },
            { id: 'step_choose_oeilvert', title: 'Choose who doesn’t need magic', place: 2200, until: 9605, text: 'Zidane goes to a place where no magic works. Take the ones who fight with weapons, and leave the casters: they need their magic here soon.' },
            { id: 'step_oeilvert', title: 'Fetch the stone from Oeilvert', place: 2260, way: 42, until: 9760, text: 'Oeilvert lies on the Forgotten Continent, where the ship can land. Look at everything on the way through.', fight: { name: 'Ark', tip: 'It is weak to wind, and earth doesn’t touch it. Steal its Holy Lance and Power Vest.' } },
            { id: 'step_palace_escape', title: 'Free the others in the palace', place: 2201, until: 9825, text: 'You now lead those who stayed. Light every candle you pass: they open the doors and stairs, and the small statues hide things.' },
            { id: 'step_palace_lights', title: 'Go up through the palace', place: 2222, until: 9850, text: 'Lights on the floor carry you on once all the candles of a room are lit.', fight: { name: 'Valia Pira', tip: 'It is weak to wind. Put out the red stones on the way first, and it is much weaker.' } },
            { id: 'step_palace_out', title: 'Follow the airship', place: 2212, until: 9910, text: 'Go back to your ship and sail for the snow in the north.' },
        ],
    },
    {
        id: 'chapter_gulug', title: 'Esto Gaza and Mount Gulug',
        steps: [
            { id: 'step_esto_gaza', title: 'Climb to the temple in the snow', place: 2301, way: 48, until: 9950, text: 'Esto Gaza stands on the Lost Continent. The way into the mountain is behind its shop.' },
            { id: 'step_gulug', title: 'Go down into the volcano', place: 2363, way: 48, until: 9990, text: 'Ropes and wells lead down through the old mole town. Pull a well’s rope more than once.', fight: { name: 'Meltigemini', tip: 'It is weak to fire and holy magic. Steal its Demon’s Vest and Golden Hairpin.' } },
            { id: 'step_lindblum_airship', title: 'See the regent about his ship', place: 2150, until: 10100, text: 'Speak to everybody in the castle and the town again, then sit down at the meeting.' },
            { id: 'step_alexandria_tomb', title: 'Find who is missing in Alexandria', place: 1800, way: 2, until: 10400, text: 'Fly to Alexandria and look by the water.' },
        ],
    },
    {
        id: 'chapter_ipsen', title: 'Ipsen’s Castle and the four shrines',
        steps: [
            { id: 'step_to_ipsen', title: 'Fly to the castle that stands on its head', place: 2500, way: 45, until: 10520, text: 'Ipsen’s Castle is on the Forgotten Continent. Weapons work the wrong way round inside: the weaker they are, the harder they hit. Put on the oldest you have, or buy them in Daguerreo.' },
            { id: 'step_ipsen_mirrors', title: 'Take the four mirrors', place: 2510, way: 45, until: 10570, text: 'They hang in the room at the top.', fight: { name: 'Taharka', tip: 'It is weak to fire and wind. Steal its Orichalcon and Mythril Claws.' } },
            { id: 'step_ipsen_look', title: 'Look for who stayed behind', place: 2505, way: 45, until: 10600, text: 'Go in again, and see the room that hangs upside down.' },
            { id: 'step_shrines', title: 'Put a mirror in each of the four shrines', place: 2553, until: 10700, text: 'What is written on the mirrors names the places. Fly to each of the four and leave two people there. Dress Zidane and his companion well: theirs is the only fight.', fight: { name: 'Earth Guardian', tip: 'It is weak to wind and holy magic, and earth heals it. Steal its Avenger and Rubber Suit.' } },
            { id: 'step_shimmering_island', title: 'Fly into the shining island', place: 'world', until: 10830, text: 'It lies in the sea by the Lost Continent. What waits is a long way with no road back, so shop and save first.', lostAfter: 'after this many places on the World Map are shut for good' },
        ],
    },
    {
        id: 'chapter_other_side', title: 'The other side',
        steps: [
            { id: 'step_terra_road', title: 'Follow the girl through the blue wood', place: 2604, until: 10900, text: 'The path goes down, over the bridges and through the great tree. Its chests are off to the sides.' },
            { id: 'step_bran_bal', title: 'Look round the quiet village', place: 2654, until: 10925, text: 'Speak to the ones who live here, then search the houses for the others. The storeroom has a moogle and the last shop for a while.' },
            { id: 'step_pandemonium', title: 'Go up to the hall', place: 2706, until: 10960, text: 'You go on alone at first, and fight beside one friend after another.' },
            { id: 'step_pandemonium_lift', title: 'Set the lift in the control room', place: 2711, until: 10980, text: 'The lights on the floors catch you if you stand in them as they turn. In the control room, set the lift’s height to the ledge you want to reach.' },
            { id: 'step_pandemonium_top', title: 'Climb to the platform at the top', place: 2716, until: 10995, text: 'Save at the foot of the last path. Three fights follow, with no moogle between them.', fight: { name: 'Silver Dragon, Garland and Kuja', tip: 'The first is weak to ice and wind. Steal the Dragon Mail and Kaiser Knuckles, then the Ninja Gear and Dark Gear, then the Light Robe.' } },
            { id: 'step_leave_other_side', title: 'Get everyone aboard', place: 2660, until: 11100, text: 'Run back to the village on the hill.' },
        ],
    },
];

const DISC_4: readonly Ff9Chapter[] = [
    {
        id: 'chapter_memoria', title: 'The last road',
        steps: [
            { id: 'step_last_errands', title: 'Finish what you want to finish', place: 'world', until: 11200, text: 'The World Map is open one last time, though many places on it are shut. The chocobo’s treasures, the coins for the queen in Treno and the friendly monsters all wait for you. Then fly into the light over the Iifa Tree.', fight: { name: 'Nova Dragon', tip: 'It is weak to ice and wind. Steal its Grand Armor and Dragon Wrist.' } },
            { id: 'step_memoria_gate', title: 'Get in over the great tree', place: 2904, until: 11620, text: 'Save at the first round stone, which also takes you back out.', fight: { name: 'Maliris', tip: 'It is weak to ice, and fire heals it. Steal its Masamune, Ultima Sword and Genji Armor.' } },
            { id: 'step_memoria_climb', title: 'Climb through the memories', place: 2908, until: 11670, text: 'Each floor looks like a place you have been or heard of. Save at the round stones.', fight: { name: 'Tiamat', tip: 'It is weak to ice, and wind heals it. Steal its Grand Helm, Feather Boots and Blood Sword.' } },
            { id: 'step_memoria_sea', title: 'Go on through the oldest memories', place: 2915, until: 11710, text: 'Look about well: strong things lie here that no shop has. There is a place in the ruins where somebody will fight you for a shop of his own.', fight: { name: 'Kraken', tip: 'It is weak to thunder, and water heals it. Steal its Glutton’s Robe, Wizard Rod and Genji Helmet.' } },
            { id: 'step_memoria_space', title: 'Reach the end of the stairs', place: 2919, until: 11765, text: 'The last guardian stands before the end of the stairs.', fight: { name: 'Lich', tip: 'It is weak to fire, wind and holy magic, and earth heals it. Steal its Black Robe, Siren’s Flute and Genji Gloves.' } },
            { id: 'step_crystal_world', title: 'Go down to the crystal', place: 2922, until: 11770, text: 'Save at the last stone and put on what keeps you from sickness and death. There is no turning back.' },
            { id: 'step_last_fight', title: 'Win the last fight', place: 2926, until: 12000, text: 'The four you choose fight first. Heal every other turn, and wake the fallen at once.', fight: { name: 'Deathguise', tip: 'It is weak to ice and wind, and earth doesn’t touch it. Steal its Duel Claws and Black Belt.' } },
        ],
    },
];

export const FF9_CHAPTERS: readonly Ff9Chapter[] = [...DISC_1, ...DISC_2, ...DISC_3, ...DISC_4];
export const FF9_STEPS: readonly Ff9Step[] = FF9_CHAPTERS.flatMap(c => c.steps);
