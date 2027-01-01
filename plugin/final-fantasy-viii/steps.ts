/*
 * The story in short steps, in our own words: the place, and the one trick worth knowing. Nothing here is the
 * game's text, and no title says how a step turns out. `until` is the story's own count at which the discs'
 * scripts say the step is over (`fields.disc.test.ts` finds each of them set there); `place` is the field it is
 * done in, or the World Map.
 */
export interface Ff8Fight {
    readonly name: string;
    readonly tip: string;
}
export interface Ff8Step {
    /** Never changes once released: a player's own ticks are kept by it. */
    readonly id: `step_${string}`;
    readonly title: string;
    readonly text: string;
    readonly place: number | 'world';
    /** The World Map's own number for the way in to go to while the step is next; none where nobody goes there by it. */
    readonly way?: number;
    /** The story's count once it is over. */
    readonly until: number;
    /** Shown once the player is on the step: a name can tell. */
    readonly fight?: Ff8Fight;
}
export interface Ff8Chapter {
    readonly id: `chapter_${string}`;
    readonly title: string;
    readonly steps: readonly Ff8Step[];
}

const DISC_1: readonly Ff8Chapter[] = [
    {
        id: 'chapter_garden', title: 'The day of the exam',
        steps: [
            { id: 'step_class', title: 'Go to class, and look at your desk', place: 232, until: 17, text: 'After class, use the study panel at your own desk before you leave: your first two Guardian Forces are in it. Junction them in the menu, then leave the room.' },
            { id: 'step_to_cavern', title: 'Meet your teacher at the front gate', place: 136, way: 2, until: 20, text: 'Take the lift down and walk out of the Garden by the front gate. The Fire Cavern is east of it, over the grass.' },
            { id: 'step_cavern', title: 'Go to the bottom of the Fire Cavern', place: 130, way: 2, until: 30, text: 'Pick a time you are sure of: twenty minutes is plenty. Draw Blizzard on the way: you want ice at the bottom.', fight: { name: 'Ifrit', tip: 'Ice hurts it most. Let Shiva do the work, and have no fire about you.' } },
            { id: 'step_uniform', title: 'Change into your uniform', place: 240, way: 0, until: 34, text: 'Go back to the Garden, and to your room in the dormitory.' },
            { id: 'step_exam_team', title: 'Join your team by the directory', place: 175, until: 40, text: 'The others wait in the hall on the first floor. The car stands ready once everybody has been told what to do.' },
            { id: 'step_harbour', title: 'Board the boat in the harbour', place: 123, until: 50, text: 'You can still walk about the town first, and buy Potions. Speak to the man by the boats when you are ready.' },
            { id: 'step_boat', title: 'Hear the orders on the boat', place: 260, until: 60, text: 'When you are asked to look outside, go up on the deck.' },
        ],
    },
    {
        id: 'chapter_dollet', title: 'The exam in Dollet',
        steps: [
            { id: 'step_dollet_square', title: 'Clear the way to the square', place: 344, until: 80, text: 'Go up from the beach through the streets and beat the soldiers on the way. Everything you do here counts for your grade: don’t run from fights, and don’t speak to people.' },
            { id: 'step_dollet_hill', title: 'Go up the mountain path', place: 322, until: 95, text: 'Follow the team’s leader out of the town. Something lives by the path.', fight: { name: 'Anacondaur', tip: 'It is weak to ice.' } },
            { id: 'step_dollet_tower', title: 'Climb the tower on the hill', place: 314, until: 122, text: 'Take the lift up, then the ladder to the top. Heal first: you fight more than once with no rest.', fight: { name: 'Biggs, Wedge and Elvoret', tip: 'Draw Siren from the last of them before you win: she is a Guardian Force. It leaves the first Weapons Monthly you can have.' } },
            { id: 'step_dollet_run', title: 'Run back to the beach', place: 339, until: 135, text: 'You have thirty minutes, and something follows. Knock it down once and run: it always gets up again. Stay out of its way on the bridge and in the square.', fight: { name: 'X-ATM092', tip: 'Thunder hurts it. Once it is down, leave the fight before it has mended itself. It can be beaten for good, but nothing asks you to.' } },
            { id: 'step_results', title: 'Wait for the results at the Garden', place: 170, until: 145, text: 'Drive back, and speak to everyone who stands by the directory. Then walk along the hallway on the second floor until you are called.' },
            { id: 'step_ball', title: 'Dress up for the party', place: 222, until: 155, text: 'First get the Battle Meter from the headmaster. Change in your room and go down to the ballroom with Selphie. There is nothing to win here: speak to whom you like.' },
            { id: 'step_training', title: 'Meet your teacher in the training center', place: 219, until: 175, text: 'Change your clothes first. The way to the secret place goes through the trees, and the big lizard there is best left alone or put to sleep.', fight: { name: 'Granaldo and Raldo', tip: 'Draw Protect and Shell from them. Beat the small ones first.' } },
            { id: 'step_new_room', title: 'Sleep in your new room', place: 246, until: 180, text: 'You have a room of your own now, in the dormitory. Look at the bed’s side for a magazine before you go.' },
            { id: 'step_first_orders', title: 'Report at the front gate', place: 162, until: 205, text: 'Hear what your first job is. The headmaster has something for you when you ask him once more: a lamp. Save before you ever use it.' },
        ],
    },
    {
        id: 'chapter_timber', title: 'Out into the world',
        steps: [
            { id: 'step_train', title: 'Take the train in Balamb', place: 104, way: 1, until: 216, text: 'A ticket costs 3,000 Gil. Go to your cabin once you are aboard.' },
            { id: 'step_wood', title: 'Lead the three soldiers through the wood', place: 820, until: 220, text: 'You are somebody else for a while, with your own magic and Guardian Forces. Check who has what in the menu, and follow the path.' },
            { id: 'step_deling_evening', title: 'Spend the evening in the city', place: 719, until: 228, text: 'Follow the main street past the arch to the hotel, and go down to the club under it. Speak to your friends at the table, and to the waitress.' },
            { id: 'step_hotel_room', title: 'Speak to the clerk upstairs', place: 737, until: 233, text: 'Ask at the hotel’s desk about her room.' },
            { id: 'step_password', title: 'Give the password at Timber station', place: 919, until: 235, text: 'Somebody asks you about the forest as you leave the train. The right answer is the one that says the owls are still there.' },
            { id: 'step_wake_leader', title: 'Fetch the leader from the last cabin', place: 895, until: 245, text: 'She is at the back of the train. A magazine for her dog lies on the bed’s side: take it before you go.' },
            { id: 'step_train_plan', title: 'Learn the plan with the models', place: 893, until: 255, text: 'You can have it told as often as you like. Remember which guard minds noise and which minds a warm body that stands still.' },
            { id: 'step_train_job', title: 'Swap the carriages, then see the president', place: 925, until: 265, text: 'Hang on the rope and put in the code that shows. When the blue guard is close, stand still; when the red one is, keep moving. Go up when both are near: time enough is left for it. Afterwards heal, and give everybody their Guardian Forces back, before you go into his carriage.', fight: { name: 'The Fake President and Gerogero', tip: 'The second is undead: a Phoenix Down or two, an X-Potion or an Elixir ends it.' } },
            { id: 'step_carriage', title: 'Hear what comes next', place: 893, until: 270, text: 'Speak to everybody on the train, and ask what the contract says if you like. You can save before you go.' },
            { id: 'step_timber_screen', title: 'Look at the big screen in the city', place: 926, until: 280, text: 'The way to it goes through the pub. A drunk man blocks the back door: give him the card he lost, or buy him a drink.' },
            { id: 'step_tv_station', title: 'Go into the TV station', place: 915, until: 285, text: 'Go up the stairs beside the big screen.' },
            { id: 'step_leave_timber', title: 'Get out of the city', place: 899, until: 290, text: 'You are taken to a house to hide in. Go down when it is quiet, and take the train from the platform on the east side.' },
        ],
    },
    {
        id: 'chapter_galbadia', title: 'To Deling City',
        steps: [
            { id: 'step_excavation', title: 'Walk through the forest', place: 273, way: 5, until: 310, text: 'From the first stop on the line, a wood lies to the north-west, between two canyon walls. In it you are the three soldiers again. In the caves, take both old keys, loosen the three hatches, and press the red switch, then the blue one: it all matters much later. There is no way back to it.' },
            { id: 'step_forest_out', title: 'Go on through the forest', place: 822, way: 5, until: 315, text: 'You are yourself again. The other Garden is close by, on the far side of the trees.' },
            { id: 'step_ggarden', title: 'Go to the other Garden', place: 712, way: 6, until: 320, text: 'Follow the path up to its front gate.' },
            { id: 'step_reception', title: 'Wait in the reception room', place: 702, until: 322, text: 'It is on the second floor. Speak to everybody there.' },
            { id: 'step_ggarden_leave', title: 'Go back to the front gate', place: 713, until: 345, text: 'Walk about until somebody calls you out. A sharpshooter joins you, and you choose who goes in which team.' },
            { id: 'step_to_deling', title: 'Take the train to the capital', place: 708, way: 7, until: 350, text: 'The station is a short walk south-west of the Garden. The ticket costs 3,000 Gil again.' },
            { id: 'step_find_house', title: 'Find the general’s house', place: 761, until: 351, text: 'A bus goes round the city, and one stop is right before the house. The guard sends you to prove yourself first.' },
            { id: 'step_tomb', title: 'Bring a number from the tomb', place: 783, way: 9, until: 354, text: 'The tomb is north-east of the city. A sword on the ground, a few rooms straight ahead, has the number. Tell it to the guard at the house, the last digit first. Asking for help costs you SeeD points.' },
            { id: 'step_general', title: 'Hear the general’s plan', place: 726, until: 358, text: 'Go in and wait for him.' },
            { id: 'step_walk_round', title: 'Walk the parade’s way with him', place: 728, until: 366, text: 'Follow him through the streets to each place where somebody has a job tonight.' },
            { id: 'step_places', title: 'Take your places', place: 751, until: 376, text: 'Go where you are told with each team. Buy what you need now: the evening is long.' },
            { id: 'step_crates', title: 'Climb into the residence', place: 747, until: 379, text: 'Before you climb the crates, go down the manhole beside them: a magazine lies there. Then go up over the crates and the roof.' },
            { id: 'step_statue', title: 'Find the way out of the house', place: 725, until: 384, text: 'Take the glass from the cupboard and put it into the statue’s hand. A passage opens.' },
            { id: 'step_upstairs', title: 'Look for the one who went in alone', place: 746, until: 388, text: 'You are with the first team again. Go through the window into the room behind.', fight: { name: 'Two Iguions', tip: 'Draw Carbuncle from them: it is a Guardian Force. One wants to stay alive until you have it.' } },
            { id: 'step_sewer', title: 'Cross the sewers to the gate', place: 735, until: 390, text: 'Ride the big wheels over the water, and open the gates as you find them. Save before you climb the last ladder to the arch.' },
            { id: 'step_parade', title: 'Stop the parade', place: 768, until: 392, text: 'Save in the clock tower. There is no rest between the two fights, and no way back to this city for a while.', fight: { name: 'Seifer, then Edea', tip: 'Beat him alone with Squall. For the second, have Shell and Reflect up, and keep a Guardian Force ready to take the blow.' } },
        ],
    },
];

const DISC_2: readonly Ff8Chapter[] = [
    {
        id: 'chapter_prison', title: 'Behind bars',
        steps: [
            { id: 'step_winhill', title: 'Walk the village rounds', place: 667, until: 420, text: 'You are the soldier again, in a village. Follow the girl’s wishes: go to the shop, look about, and come back.' },
            { id: 'step_prison_cell', title: 'Get out of the cell', place: 804, until: 430, text: 'Wait until the guard comes, and trick him. Your arms are one floor up, so Zell goes alone with his fists.', fight: { name: 'Biggs and Wedge', tip: 'Draw Regen, Haste and the like from them, then win.' } },
            { id: 'step_prison_arm', title: 'Ride down to the bottom floor', place: 812, until: 436, text: 'Go down to the bottom, and see that there is no way out there. Then you climb again in two parties.' },
            { id: 'step_prison_top', title: 'Climb to the top of the prison', place: 815, until: 445, text: 'Each floor has cells with cards, magazines and people to speak to. It is all shut once you are out.', fight: { name: 'Elite Soldier and two GIM52A', tip: 'Beat the soldier first. Thunder works on the machines.' } },
            { id: 'step_prison_out', title: 'Cross the bridge and drive off', place: 814, until: 450, text: 'The bridge goes down under you: hold the D-pad towards the far side until you are over. Two cars stand in the yard.' },
            { id: 'step_desert', title: 'Drive to the crossing in the desert', place: 642, until: 455, text: 'Choose who goes where: one team goes home, the other to the missile base. Give both of them Guardian Forces. Zell in the first gets you a better present at home.' },
        ],
    },
    {
        id: 'chapter_missiles', title: 'Behind the desert fence',
        steps: [
            { id: 'step_base_in', title: 'Drive into the base', place: 774, way: 11, until: 456, text: 'You are with the other team now. Drive up in the car, and say as little as you can.' },
            { id: 'step_base_look', title: 'Look about as soldiers', place: 779, until: 464, text: 'Run no errand twice, and salute when you are spoken to. Two men by a door want help with a message: carry it for them, and follow them about.' },
            { id: 'step_base_aim', title: 'Spoil the aim', place: 782, until: 470, text: 'Push the launcher with the others. At the panel, move the error ratio up as far as it goes, then upload the data.' },
            { id: 'step_base_blow', title: 'Set the base to blow up, and leave', place: 776, until: 483, text: 'Choose how long you need: ten minutes is enough, and a short time is better for your SeeD level. Then run for the gate.', fight: { name: 'BGH251F2', tip: 'Thunder works well, and so does blinding it. It leaves a Weapons Monthly.' } },
        ],
    },
    {
        id: 'chapter_garden_war', title: 'Trouble at home',
        steps: [
            { id: 'step_home', title: 'Ride home to the Garden', place: 159, way: 0, until: 494, text: 'The train stops near Balamb. The man at the gate asks whose side you are on: choose the headmaster’s.' },
            { id: 'step_wings', title: 'Help in every wing', place: 143, until: 514, text: 'Go round the hall and into each wing, and beat what the students can’t. You are given things for it. Then look by the directory, and on the second floor.' },
            { id: 'step_headmaster', title: 'Warn the headmaster', place: 251, until: 522, text: 'Take the lift to the third floor.' },
            { id: 'step_md_level', title: 'Go down below the Garden', place: 209, until: 554, text: 'The key lets the lift go lower. If the lift stops, look at its panel, then at the floor. Turn the big wheel with your friends’ help, and keep climbing down.', fight: { name: 'Two Oilboyles', tip: 'They are weak to fire.' } },
            { id: 'step_bridge_first', title: 'Get back up to the light', place: 258, until: 570, text: 'Climb out, and do what comes to mind when everything is shaking.' },
            { id: 'step_master', title: 'See the Garden’s master', place: 189, until: 610, text: 'Rest in your room, then follow the men in the hall down to his room.', fight: { name: 'NORG', tip: 'Draw Leviathan from him: it is a Guardian Force. Hit the two orbs until they are blue again, or he uses strong magic.' } },
            { id: 'step_infirmary', title: 'Go and see the headmaster', place: 179, until: 612, text: 'He is in the infirmary. Ask him everything he will answer.' },
            { id: 'step_visitors', title: 'Meet the ship from the deck', place: 604, until: 616, text: 'Go to the deck on the second floor when you are told of a ship.' },
            { id: 'step_library', title: 'Look for the girl in the library', place: 150, until: 618, text: 'She sits at the back, among the shelves.' },
        ],
    },
    {
        id: 'chapter_fh', title: 'The town on the long bridge',
        steps: [
            { id: 'step_fh_rest', title: 'Rest until something happens', place: 245, until: 632, text: 'Go to your room, and wait.' },
            { id: 'step_fh_deck', title: 'Go down to the town on the sea', place: 601, until: 640, text: 'Leave by the deck on the second floor.' },
            { id: 'step_fh_mayor', title: 'Visit the mayor', place: 637, until: 641, text: 'His house stands in the middle, on the great round mirror. Take the lift down and walk along the rails.' },
            { id: 'step_fh_soldiers', title: 'Deal with the visitors', place: 629, until: 651, text: 'Go back to the town’s edge, where the mayor speaks to them.', fight: { name: 'BGH251F2', tip: 'Thunder, as the last time. It has less strength than it had.' } },
            { id: 'step_selphie', title: 'Look for Selphie in the quad', place: 184, until: 659, text: 'She is back at the Garden, by the stage.' },
            { id: 'step_band', title: 'Choose the players for the concert', place: 633, until: 700, text: 'Give each a part of the same song. Guitar, violin, flute and tap make a merry one; the four others make a slow one.' },
            { id: 'step_concert', title: 'Listen to the concert', place: 618, until: 740, text: 'Rest in your room until somebody fetches you. A magazine lies on the way to the stage: go and see it with her.' },
            { id: 'step_can_steer', title: 'Take the Garden out to sea', place: 257, until: 750, text: 'Go up to the bridge on the third floor. From now on you can steer it over sea and flat land.' },
        ],
    },
    {
        id: 'chapter_two_gardens', title: 'Two Gardens',
        steps: [
            { id: 'step_balamb_hotel', title: 'Free the town of Balamb', place: 109, way: 1, until: 760, text: 'Take Zell. Ask about the captain at the hotel, by the dog at the harbour, at Zell’s house and at the station, then at the harbour again. Look at the dog and follow it.', fight: { name: 'Raijin, then Fujin and Raijin', tip: 'Draw Pandemona from her: it is a Guardian Force. Wind heals her, and thunder heals him.' } },
            { id: 'step_trabia', title: 'Go to the Garden in the snow', place: 880, way: 19, until: 774, text: 'It is on the north continent, among mountains. A magazine lies inside the gate. Find your friends by the grave stones and the stage.' },
            { id: 'step_court', title: 'Talk on the basketball court', place: 881, until: 800, text: 'Speak to each of them until everybody has said what they remember.' },
            { id: 'step_orphanage_sea', title: 'Sail to the south', place: 'world', until: 850, text: 'Go to the house by the sea on the south continent. Get everything ready before you sail: the way is shut until the battle is over.' },
            { id: 'step_battle_orders', title: 'Give the orders for the battle', place: 185, until: 862, text: 'Then go down to the quad, where the others wait for you.' },
            { id: 'step_battle_class', title: 'Guard the children on the second floor', place: 233, until: 882, text: 'Fight through the hall and go up. Then speak to them, and go on.' },
            { id: 'step_battle_cross', title: 'Find a way across', place: 140, until: 892, text: 'Speak to the headmaster on the bridge. When you are held against the wall, look for another option each time, down to the emergency exit. In the air, block until the strong blow can be chosen.' },
            { id: 'step_gg_keys', title: 'Find three card keys', place: 715, until: 895, text: 'Students in the other Garden have them, and each opens some doors. A great dog guards the hall: it is a Guardian Force, and you may fight it or walk round it. The last key opens the way to the master’s room.', fight: { name: 'Seifer', tip: 'Draw Haste from him. One of his blows hits everybody.' } },
            { id: 'step_auditorium', title: 'Go down to the auditorium', place: 689, until: 900, text: 'Put your best magic back in place, and save. There are two fights.', fight: { name: 'Seifer, then Edea', tip: 'Draw Alexander from her: it is a Guardian Force. Put Reflect on yourselves, and use Triple if you have it.' } },
        ],
    },
];

const DISC_3: readonly Ff8Chapter[] = [
    {
        id: 'chapter_search', title: 'Looking for help',
        steps: [
            { id: 'step_infirmary_again', title: 'Visit the infirmary', place: 180, until: 912, text: 'Go there from your room, then up to the bridge.' },
            { id: 'step_house', title: 'Go to the house by the sea', place: 499, way: 18, until: 1104, text: 'It is on the south continent’s west coast. Speak to the headmaster first, then to the one behind the house.' },
            { id: 'step_bedside', title: 'Go back to the infirmary', place: 180, until: 1200, text: 'Tell the others on the bridge what you have heard first.' },
            { id: 'step_canyon', title: 'Act for the camera', place: 947, until: 1300, text: 'You are the soldier again, in the north. In the last scene of the film you can only guard and strike. When you are asked afterwards, hold on first, and put your magic in place.', fight: { name: 'Ruby Dragon', tip: 'It uses strong magic, so put Reflect on all three. It is weak to ice and holy.' } },
            { id: 'step_white_ship', title: 'Find the white ship', place: 857, way: 17, until: 1450, text: 'Ask at the house by the sea for a letter. The ship lies straight north of the house and a little east, in a bay among mountains. Speak to its leader, then to everyone aboard.' },
            { id: 'step_fh_again', title: 'Go back to the town on the sea', place: 602, way: 12, until: 1575, text: 'Steer the Garden there, and go to the infirmary. Then leave alone, by the deck.' },
            { id: 'step_bridge_walk', title: 'Walk over the long bridge', place: 624, until: 1600, text: 'Go east along the rails. It is far, but nothing is lost: you can’t miss the way.' },
            { id: 'step_seaside', title: 'Rest at the station', place: 547, way: 24, until: 1650, text: 'The others are there before you.' },
        ],
    },
    {
        id: 'chapter_esthar', title: 'Across the salt lake',
        steps: [
            { id: 'step_salt_lake', title: 'Cross the white plain', place: 518, way: 25, until: 1730, text: 'Go up over the great skeleton, over the stone bridge, and jump down from the ledge. Below, a save point is to the right and the way on is to the left.', fight: { name: 'Abadon', tip: 'It is undead: a Phoenix Down or an Elixir can end it at once.' } },
            { id: 'step_strange_door', title: 'Find the way in', place: 549, until: 1750, text: 'Climb the ladder that isn’t quite there, and go through the hatch.' },
            { id: 'step_soldier_works', title: 'Win the right to go upstairs', place: 523, until: 1900, text: 'You are the soldier again, at work. Speak to the man at the top and to the guards, and go down again. At the glass wall, work the panel until the door is unlocked.' },
            { id: 'step_palace', title: 'Meet the city’s people', place: 534, until: 2000, text: 'Hear them out, and say where you want to go.' },
            { id: 'step_lunar_gate', title: 'Drive to the Lunar Gate', place: 545, way: 29, until: 2145, text: 'It is east of the city, a long way over the plain. The shrine south of it is worth a visit first: a ring lies at its end. Zell stays here with others, so leave him somebody strong.' },
            { id: 'step_odine', title: 'Ask the doctor in the city', place: 524, way: 26, until: 2300, text: 'The other team drives back to the laboratory and hears about the thing in the sky.' },
            { id: 'step_board', title: 'Board it as it passes the city', place: 420, way: 26, until: 2502, text: 'It touches three places in the city, one after another. The first is the easiest: be there while the clock is between 15:00 and 12:00, and wait if you are early. Inside is a maze, and you are not in it for long.' },
        ],
    },
    {
        id: 'chapter_moon', title: 'Far above',
        steps: [
            { id: 'step_base_medical', title: 'Follow the staff of the base', place: 868, until: 2512, text: 'Carry her to the medical room, and speak to the man in charge.' },
            { id: 'step_base_control', title: 'See the control room', place: 862, until: 2534, text: 'Look at the screen there, then go and see who is in the room upstairs.' },
            { id: 'step_base_dock', title: 'Follow her to the dock', place: 875, until: 2546, text: 'She can’t be stopped. Put on a suit in the locker room when you are told to.' },
            { id: 'step_base_pod', title: 'Get to the escape pod', place: 871, until: 2560, text: 'Go back through the control room and run. Take what lies about on the way: nobody comes back here.' },
            { id: 'step_space', title: 'Catch her in space', place: 877, until: 2562, text: 'Use the D-pad to keep her in the middle of the picture. If you miss, you try again.' },
            { id: 'step_red_ship', title: 'Clear the red ship', place: 844, until: 3007, text: 'Eight of them walk about, two of each colour. Beat both of one colour, one straight after the other, or the first comes back to life.', fight: { name: 'Propagators', tip: 'Purple, then green, red and yellow by turns, always in pairs. Have somebody strong with a plain attack.' } },
            { id: 'step_red_ship_bridge', title: 'Go up to the cockpit', place: 828, until: 3100, text: 'Listen to the voice there, and choose to land.' },
            { id: 'step_landing', title: 'Talk aboard the ship', place: 827, until: 3167, text: 'Find each of the others in the ship. Then go to the cockpit.' },
        ],
    },
    {
        id: 'chapter_ship', title: 'Adrift',
        steps: [
            { id: 'step_memorial', title: 'Fly to the memorial', place: 489, way: 30, until: 3300, text: 'It is the round building on the plain east of the city. Go in and don’t mind the guards.' },
            { id: 'step_flowers', title: 'Fly to the house by the sea', place: 506, way: 18, until: 3500, text: 'Walk past the house to the field of flowers behind it.' },
            { id: 'step_flowers_back', title: 'Go back to the ship', place: 505, until: 3600, text: 'Leave by the house.' },
            { id: 'step_president', title: 'Meet the president', place: 539, way: 27, until: 3606, text: 'Land at the city’s airstation, just north of the middle. Ask everything there is to ask.' },
            { id: 'step_everything', title: 'Get ready, then talk aboard', place: 834, until: 3790, text: 'Much of the world shuts soon, so do now what you want to do: towns, cards, magazines. Then speak to the others in the ship and tell the pilot where to go.' },
            { id: 'step_ram', title: 'Fly at the pillar', place: 'world', until: 3800, text: 'It hangs in the air over the shrine in the south-east. Fly right into it.' },
            { id: 'step_pandora_first', title: 'Climb through the pillar', place: 369, until: 3810, text: 'Take the tube that leaves the big one to the left, then lift 03 down and lift 01 up. If you found both old keys and the switches long ago, more lies about here.', fight: { name: 'Fujin and Raijin, then Mobile Type 8', tip: 'The machine is weak to thunder. When its parts come loose, heal: a blow that leaves everybody with 1 HP comes next.' } },
            { id: 'step_pandora_top', title: 'Go up to the last room', place: 352, until: 3855, text: 'Save at the last point before the lift.', fight: { name: 'Seifer', tip: 'If you ever had Odin, this is the last time you see him: somebody else takes his place.' } },
        ],
    },
];

const DISC_4: readonly Ff8Chapter[] = [
    {
        id: 'chapter_last', title: 'The last journey',
        steps: [
            { id: 'step_before_last', title: 'Go in to the last fight here', place: 350, until: 4000, text: 'Put Aura and Triple where they do most, and keep some strength: this is not the last fight before you can rest.', fight: { name: 'Adel', tip: 'She holds Rinoa and draws from her. Use nothing that hits both: no Guardian Force and no Meteor. Keep Rinoa alive with Regen and Cura.' } },
            { id: 'step_wilderness', title: 'Walk to the shore', place: 597, until: 4005, text: 'Somebody waits in the strange room, one after another. When it is over, go out by the back of the old house, and down to the beach.', fight: { name: 'The sorceresses', tip: 'Each is a little stronger than the one before. The last counts down and then casts Ultima: win before that, or have everybody at full HP.' } },
            { id: 'step_chain', title: 'Climb the chain to the castle', place: 596, until: 4020, text: 'Three gates float beside it on the left: jump into one if you want to go back to the World Map. The middle one is the best way to the red ship, with a chocobo from the forest in the north of that land.' },
            { id: 'step_castle_door', title: 'Go into the hall', place: 569, until: 4050, text: 'Everything but plain attacks is sealed as you go in. Each guardian you beat in the castle lets you have one thing back.', fight: { name: 'Sphinxaur', tip: 'Plain blows are enough. Take Draw back first if you miss a Guardian Force, for the guardians here carry the ones you left behind.' } },
            { id: 'step_castle_top', title: 'Climb to the master of the castle', place: 595, until: 5000, text: 'Two parties can work together: one stands on a green sign while the other goes on. Win back what is sealed first, then climb the clock tower.', fight: { name: 'Ultimecia', tip: 'Four fights follow each other, and the party is picked for you: junction all six. Aura, Meltdown and Triple are what you want.' } },
        ],
    },
];

export const FF8_CHAPTERS: readonly Ff8Chapter[] = [...DISC_1, ...DISC_2, ...DISC_3, ...DISC_4];
export const FF8_STEPS: readonly Ff8Step[] = FF8_CHAPTERS.flatMap(c => c.steps);
/** The scripts ask whether the story is past this and never set it: nothing comes after the last step. */
export const FF8_STORY_END = 5000;
/** Once the story is this far the towns are shut for good: what is left of the game is on disc 4, without them. */
export const FF8_TOWNS_SHUT = 3855;
