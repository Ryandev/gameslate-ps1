import type { GuideChapter } from './shape.js';

/*
 * Disc 2. Who leads the party changes twice, and one friend is gone from its first minute. A title
 * or a text here never says so: it speaks of "you" and "the party", and the rest is a `spoiler`.
 */
export const DISC2_CHAPTERS: readonly GuideChapter[] = [
    {
        id: 'chapter_north',
        title: 'Into the north',
        disc: 2,
        steps: [
            {
                id: 'step_shell_climb',
                title: 'Climb out of the city by the great shell',
                text: 'The way north is through the top of a giant spiral shell, on the road north-east of the house in the Forgotten Capital. Look round the foot of the shell before you climb it, for a Viper Halberd.',
                place: 'Forgotten Capital, Coral Valley',
                doneWhen: 'the party is inside the cave past the shell',
            },
            {
                id: 'step_valley_cave',
                title: 'Climb the crack in the cave',
                text: 'You leave this cave at the top, and tall cracks in the rock are the way up. Where a ledge is near, you can jump off to it, which is how you reach the chests on both sides. A Magic Plus materia lies low down, by the foot of the ladder.',
                place: 'Coral Valley cave',
                doneWhen: 'the party comes out on the world map',
            },
            {
                id: 'step_icicle_inn',
                title: 'Get ready at Icicle Inn',
                text: 'Walk west over the snow to Icicle Inn. In the south-eastern house, take the Glacier Map off the wall. Then try the north exit, where someone stops you. Dodge the punch or take it, it changes nothing. Then visit the boy who was hurt, in the house at the village’s centre, and take his snowboard.',
                place: 'Icicle Inn',
                doneWhen: 'the snowboard is held',
            },
            {
                id: 'step_snowboard',
                title: 'Ride down the slope',
                text: 'With the snowboard, go out by Icicle Inn’s north exit and ride down. Where the slope splits decides where you land on the glacier.',
                place: 'Icicle Inn, the slope',
                doneWhen: 'the ride is over and the party is on the Great Glacier',
            },
        ],
    },
    {
        id: 'chapter_glacier',
        title: 'The glacier and the cliff',
        disc: 2,
        steps: [
            {
                id: 'step_great_glacier',
                title: 'Cross the Great Glacier',
                text: 'Work your way north over the glacier with the map open. It hides an All, an Added Cut and the Alexander materia, a Mind Source, a Safety Bit and an Elixir. For Alexander, touch the hot spring first, then visit the cave in the east. If you walk for too long, you faint and wake up in the hut at the far end, which does no harm.',
                place: 'Great Glacier',
                doneWhen: 'the party is in the hut at the foot of the cliff',
            },
            {
                id: 'step_holzoff',
                title: 'Hear the climber out',
                text: 'In the hut north of the glacier, listen to the old climber. He explains how to stay warm on the cliff. Rest and save, and then go on north.',
                place: 'Holzoff’s hut',
                doneWhen: 'the climber has explained the cliff and the party goes north',
            },
            {
                id: 'step_gaea_lower',
                title: 'Climb the lower cliff',
                text: 'What beats people on Gaea’s Cliff is the cold: get too cold, and you start again from the hut. So on each ledge, tap Square until you are warm, and only then climb on. Red flags mark the way. In the first cave, a boulder can be pushed to clear the path, and there are a Ribbon and a Javelin to find.',
                place: 'Gaea’s Cliff',
                doneWhen: 'the party has passed the boulder and is back on the outer wall',
                missable: [
                    { what: 'The Ribbon and the Javelin in the first cave', until: 'you go on into the crater past the cliff.' },
                ],
            },
            {
                id: 'step_gaea_upper',
                title: 'Break the icicles and reach the top',
                text: 'The caves higher up Gaea’s Cliff are hung with big icicles. Each one you touch fights you, and falls when you win, which makes a path below. An Enhance Sword, a Megalixir and a Speed Source are up here. The spring in the last cave heals you, and you can save beside it. Do both, for a fight is just ahead.',
                place: 'Gaea’s Cliff, the upper caves',
                doneWhen: 'the fight past the save point is won',
                fight: {
                    name: 'Schizo',
                    tip: 'One head uses fire and the other ice, and each is healed by its own element. Steal the Protect Ring before you win.',
                },
            },
        ],
    },
    {
        id: 'chapter_crater_rim',
        title: 'The whirling winds',
        disc: 2,
        steps: [
            {
                id: 'step_crater_path',
                title: 'Go down into the crater',
                text: 'The people in black robes are all making for the middle of the crater, and so are you: the path goes down. If Tifa isn’t with you, she joins you now. At the first save point, look on the ground for a Neo Bahamut materia.',
                place: 'Whirlwind Maze',
                doneWhen: 'the party reaches the first wall of wind',
                missable: [{ what: 'The Neo Bahamut materia', until: 'you finish the crater.' }],
            },
            {
                id: 'step_crater_wind',
                title: 'Cross when the wind drops',
                text: 'In the crater, wait at each wall of wind until it dies down, and then run. If it catches you, you have to fight. A chest after the first one has a Kaiser Knuckle.',
                place: 'Whirlwind Maze',
                doneWhen: 'the fight half-way is won',
                fight: {
                    name: 'Jenova DEATH',
                    tip: 'It attacks with fire and little else. A Fire Ring or Fire Armlet takes care of most of it.',
                },
                missable: [{ what: 'The MP Turbo materia it leaves behind', until: 'you finish the crater.' }],
            },
            {
                id: 'step_crater_centre',
                title: 'Go on to the middle of the crater',
                text: 'The middle of the crater is close, behind the last walls of wind. Look round the place where you fought before you leave it: an MP Turbo materia and a Poison Ring are there to be found. Further on you are asked who should keep something safe. Choose anyone, for it changes nothing.',
                place: 'Whirlwind Maze, the centre',
                doneWhen: 'the long scene in the crater ends and the story moves on to Junon',
                missable: [{ what: 'The MP Turbo materia and the Poison Ring', until: 'you finish the crater.' }],
                spoiler:
                    'You hold the Black Materia only for a moment. Sephiroth tells Cloud that his memories are not his own, Cloud hands the materia over, and the crater falls in. Meteor is called and the Weapons wake.',
            },
        ],
    },
    {
        id: 'chapter_airship',
        title: 'Out of Junon',
        disc: 2,
        steps: [
            {
                id: 'step_junon_wake',
                title: 'Follow the guards in Junon',
                text: 'You are in Junon with only one friend beside you. Listen to what you are told, then follow the soldiers to the press room. Put good equipment on Barret while you have the chance.',
                place: 'Junon',
                doneWhen: 'the alarm goes off in the press room',
                spoiler: 'A week has gone by. Cloud is missing, and Tifa and Barret are to be put to death on television.',
            },
            {
                id: 'step_junon_chamber',
                title: 'Break out of the sealed room',
                text: 'Once Barret has beaten the guards, he can’t get the door open, so it is up to whoever is inside. The key is on the floor by the chair. Each face button moves one part of the body, and two at once move two. When your hands are free, find the switch for the gas. The door won’t open for you either, but try it.',
                place: 'Junon, the gas chamber',
                doneWhen: 'there is a hole in the wall of the room',
            },
            {
                id: 'step_junon_cannon',
                title: 'Climb out along the cannon',
                text: 'Climb out through the hole in Junon and run along the barrel of the great cannon. When someone blocks your way at the end, trade slaps with her, and then run for the tip.',
                place: 'Junon, the cannon',
                doneWhen: 'the party is on board the Highwind',
            },
            {
                id: 'step_highwind',
                title: 'Talk to the crew of the Highwind',
                text: 'The pilot takes the airship up whenever you ask, now and later. First, though, he waits for you to talk to everyone on the bridge and choose a party in the operation room.',
                place: 'Highwind',
                doneWhen: 'you can fly the Highwind yourself',
            },
            {
                id: 'step_mideel_first',
                title: 'Fly to Mideel in the far south-east',
                text: 'Land by the forest town of Mideel in the far south-east. Walk past the small dog and listen to the people in the street, and then go into the clinic.',
                place: 'Mideel',
                doneWhen: 'the party has left the clinic and is back on the airship',
                missable: [
                    {
                        what: 'The Elemental materia in Tifa’s piano at Nibelheim, if you played it in the memory at Kalm',
                        until: 'you go to Mideel. Fly to Nibelheim first.',
                    },
                ],
                spoiler: 'Cloud is in the clinic, alive but unable to speak. Tifa stays with him, and Cid leads the party for now.',
            },
        ],
    },
    {
        id: 'chapter_huge_materia_one',
        title: 'The first two Huge Materia',
        disc: 2,
        steps: [
            {
                id: 'step_corel_train',
                title: 'Stop the train at Mt. Corel',
                text: 'This is a race to stop a train before it reaches North Corel, and you have ten minutes. It begins when you beat the two guards at the reactor, back over the bridges, so save outside the town first. Work the levers in turn, Up and then Triangle, to catch up. Then fight your way forward to the engine, and stop it with both levers together, first one way and then the other.',
                place: 'Mt. Corel, the reactor and the train',
                doneWhen: 'the train has stopped, or has gone through the town',
                missable: [
                    { what: 'The first Huge Materia and a free Ultima materia', until: 'the train reaches the town.' },
                    {
                        what: 'The Warrior Bangle, an armour stolen from the fourth fight on the train',
                        until: 'that fight ends.',
                    },
                ],
            },
            {
                id: 'step_corel_thanks',
                title: 'Talk to the people of North Corel',
                text: 'North Corel is grateful. A boy has an Ultima materia for you, and the inn costs nothing. Barret’s last limit break is in the house just below it: ask the woman there in the morning.',
                place: 'North Corel',
                doneWhen: 'the Catastrophe manual is held',
                optional: true,
            },
            {
                id: 'step_fort_condor_last',
                title: 'Hold Fort Condor one last time',
                text: 'There are two ways to win the last battle for Fort Condor. Pay for troops and keep the enemy off, or let them come and beat their leader yourself at the hut, which also wins you an Imperial Guard. It begins at the lookout. Afterwards there is a Phoenix materia out on the roof, and the old man at the table has what you came for.',
                place: 'Fort Condor',
                doneWhen: 'the battle is over and the Huge Materia from Fort Condor is held',
                missable: [
                    { what: 'The second Huge Materia', until: 'you lose the battle for good.' },
                    { what: 'An Imperial Guard, for beating the leader in person', until: 'the battle is won with troops.' },
                ],
            },
        ],
    },
    {
        id: 'chapter_mideel_again',
        title: 'Back to Mideel',
        disc: 2,
        steps: [
            {
                id: 'step_mideel_return',
                title: 'Visit the clinic again',
                text: 'Before you go back to Mideel’s clinic, get the Contain materia and the Curse Ring if you want them. Then go in. The ground shakes, and you have to fight outside.',
                place: 'Mideel',
                doneWhen: 'the enemy has flown off and the ground gives way',
                fight: {
                    name: 'Ultimate Weapon',
                    tip: 'Just stay alive until it leaves. Big Guard helps, and it carries a Curse Ring you can steal.',
                },
                missable: [
                    {
                        what: 'The Curse Ring from the weapon shop’s locked door',
                        until: 'you visit the clinic. The town is wrecked after that.',
                    },
                ],
            },
            {
                id: 'step_lifestream',
                title: 'Look for the truth among the memories',
                text: 'In the strange place you wake up in, talk to each of the shadows round the middle, and then to the one in the centre. Each path leads to a memory. Keep speaking to whoever is there until it moves on.',
                place: 'The Lifestream',
                doneWhen: 'the party is back on the Highwind and complete',
                spoiler:
                    'Cloud was never in SOLDIER. He was one of the guards who came to Nibelheim, and he remembers it all now. He is himself again and leads the party from here.',
            },
        ],
    },
    {
        id: 'chapter_huge_materia_two',
        title: 'Under the sea and into the sky',
        disc: 2,
        steps: [
            {
                id: 'step_junon_reactor',
                title: 'Go down to the Underwater Reactor',
                text: 'The Underwater Reactor is below Junon, past a glass tunnel, and a hard fight waits at its dock. The lift up from the village costs 10 Gil. In the town, follow the soldiers who are drilling, and they show you the lift that goes down. After the fight, open the chests before you go aboard the submarine and beat its crew.',
                place: 'Junon, the Underwater Reactor',
                doneWhen: 'the fight aboard the submarine is won',
                fight: {
                    name: 'Carry Armor',
                    tip: 'It is weak to lightning. It grabs people out of the fight, and you get them back by destroying the arm that holds them.',
                },
                missable: [
                    {
                        what: 'The Battle Trumpet, the Scimitar and the Leviathan Scales, in chests at the dock. The scales open a cave at Wutai.',
                        until: 'you leave in the submarine.',
                    },
                ],
            },
            {
                id: 'step_red_submarine',
                title: 'Sink the red submarine',
                text: 'The red submarine starts close to you, so this can be over in a moment. Get behind it with Triangle, which speeds you up, and don’t stop firing with Square. X slows you down.',
                place: 'The sea near Junon',
                doneWhen: 'the red submarine is sunk and yours comes up',
                missable: [{ what: 'The third Huge Materia', until: 'time runs out and the red submarine gets away.' }],
            },
            {
                id: 'step_seabed_huge_materia',
                title: 'Pick up the Huge Materia from the seabed',
                text: 'The red submarine went down south of Junon, and what it carried is still in the wreck. Take your own submarine under and sail up to it. If the red one got away, there is no wreck: go to Junon’s airfield instead, and from there to Rocket Town. Stay well away from the big green shape that swims about down there.',
                place: 'The seabed',
                doneWhen: 'the Huge Materia from the red submarine is held',
            },
            {
                id: 'step_junon_airport',
                title: 'Look in at Junon’s airfield',
                text: 'Go back up to the airfield at Junon. You come too late to stop the plane there, and someone tells you where it is going.',
                place: 'Junon, the airfield',
                doneWhen: 'the plane has left for Rocket Town',
                optional: true,
            },
            {
                id: 'step_rocket_launch',
                title: 'Fight your way up to the rocket',
                text: 'Fly to Rocket Town and climb up to the rocket past the soldiers. Cid joins if he isn’t with you already. Inside, go up to the Huge Materia and enter the code: Circle, Square, X, X.',
                place: 'Rocket Town, the rocket',
                doneWhen: 'the code is entered, or the time for it is up',
                fight: { name: 'Rude', tip: 'Steal the Ziedrich armour from him before you win. Beat his soldiers first.' },
                missable: [{ what: 'The fourth Huge Materia', until: 'the three minutes for the code run out.' }],
            },
            {
                id: 'step_rocket_pod',
                title: 'Go down to the escape pod',
                text: 'In the rocket, go back down and follow the passage to the escape pod. Back on the airship, hear what your friends want to do next.',
                place: 'The rocket, then the Highwind',
                doneWhen: 'the party is back on the Highwind and Cosmo Canyon has been suggested',
                spoiler: 'An oxygen tank bursts and traps Cid, and Shera, who hid on board, helps free him. The rocket hits Meteor and does not stop it.',
            },
        ],
    },
    {
        id: 'chapter_last_hope',
        title: 'The key and the city',
        disc: 2,
        steps: [
            {
                id: 'step_cosmo_huge_materia',
                title: 'Take the Huge Materia to Bugenhagen',
                text: 'Bugenhagen will look after the Huge Materia, up in his observatory in Cosmo Canyon. If you stop at Rocket Town on the way, the old man who used to watch the rocket gives you the Venus Gospel, Cid’s best weapon. Talk to him three times.',
                place: 'Cosmo Canyon, the observatory',
                doneWhen: 'Bugenhagen is on the Highwind',
            },
            {
                id: 'step_capital_return',
                title: 'Take Bugenhagen to the Forgotten Capital',
                text: 'Bugenhagen wants to see the crystal in the Forgotten Capital, where the left road ends. The airship can land right outside. If you own Bahamut and Neo Bahamut and saved all four Huge Materia, there is a Bahamut ZERO for you too: look at the blue one in his observatory.',
                place: 'Forgotten Capital, the crystal room',
                doneWhen: 'Bugenhagen has asked for the key',
            },
            {
                id: 'step_ancient_key',
                title: 'Find the Key to the Ancients',
                text: 'Take the submarine under the northern continent, near Bone Village. A tunnel in the rock there has the key at its end.',
                place: 'The seabed',
                doneWhen: 'the party has the key',
            },
            {
                id: 'step_key_to_crystal',
                title: 'Bring the key to the crystal',
                text: 'Go back to Bugenhagen, by the crystal in the Forgotten Capital, with the key in hand.',
                place: 'Forgotten Capital, the crystal room',
                doneWhen: 'the key is used and the scene at the crystal is over',
                spoiler: 'The water shows Aeris’ last prayer. Holy, the one thing that can stop Meteor, was already called, and Sephiroth is holding it back.',
            },
            {
                id: 'step_diamond_weapon',
                title: 'Meet the giant on the shore',
                text: 'Something huge has come out of the sea, and it is on its way to Midgar. You have to meet it before the city does. Land on the shore nearby and stand in its way.',
                place: 'World map, the shore by Midgar',
                doneWhen: 'the fight is over and the scene in Midgar has played',
                fight: {
                    name: 'Diamond Weapon',
                    tip: 'Plain attacks do nothing at first, so use magic, lightning best of all. Steal the Rising Sun from it.',
                },
                missable: [
                    { what: 'Yuffie’s Rising Sun, stolen here', until: 'the fight ends.' },
                ],
            },
            {
                id: 'step_crater_flyover',
                title: 'Look at the crater, then fly over Midgar',
                text: 'Fly the Highwind to the great crater in the north and see what has changed. When you are ready for a long stretch without coming back, fly over Midgar.',
                place: 'World map, the Northern Crater and Midgar',
                doneWhen: 'the party jumps out over Midgar',
                missable: [
                    {
                        what: 'The Wutai side quest, with the MP Absorb and HP Absorb materia',
                        until: 'you drop into Midgar. Finish it before then.',
                    },
                ],
            },
        ],
    },
    {
        id: 'chapter_midgar_raid',
        title: 'Return to Midgar',
        disc: 2,
        steps: [
            {
                id: 'step_raid_landing',
                title: 'Search the pipes under Sector 8',
                text: 'There is a bridge below Sector 8 that falls once you have run over it, so look round first. The Aegis Armlet, up the long ladder to the left of the bridge, is found nowhere else. Two side paths near the place you landed have an Elixir and a Megalixir.',
                place: 'Midgar, Sector 8',
                doneWhen: 'the bridge has fallen behind the party',
                missable: [{ what: 'The Aegis Armlet', until: 'you run over the bridge on the right.' }],
            },
            {
                id: 'step_raid_ducts',
                title: 'Find the way into the tunnels',
                text: 'You want the railway tunnels, down past the save point. Ladders and ducts join the platforms of Sector 8 in a tangle, so if you come out somewhere new, look round. A Starlight Phone and a Max Ray are up there, each on a platform of its own.',
                place: 'Midgar, Sector 8',
                doneWhen: 'the party is in the railway tunnels',
                missable: [{ what: 'The Starlight Phone and the Max Ray', until: 'you finish the raid.' }],
            },
            {
                id: 'step_raid_tunnels',
                title: 'Walk the tunnels, south and then north',
                text: 'In the tunnels, go south first, away from your goal, for four sources and, where the line stops, the W-Item materia. Then turn round and go north. Three old acquaintances are waiting, and players who helped Yuffie in Wutai may leave without fighting them.',
                place: 'Midgar, the railway tunnels',
                doneWhen: 'the meeting in the tunnels is over',
                fight: { name: 'Reno, Rude and Elena', tip: 'Beat any one of them and all three go. Steal from each first, as this is the last chance.' },
            },
            {
                id: 'step_raid_hq',
                title: 'Visit the Shinra building once more',
                text: 'The tunnel to the right is your last way into the Shinra building. The HP Shout, in a locker on floor 64, matters most, since it is Cait Sith’s best weapon. There are more weapons on floors 2 and 63 and on the side stairs. If you never read the flyer in the lobby, do it now.',
                place: 'Shinra building',
                doneWhen: 'the HP Shout is held, or the party takes the left tunnel',
                optional: true,
                missable: [
                    {
                        what: 'Everything in the Shinra building: HP Shout (Cait Sith’s best weapon), Grow Lance, Pile Bunker, Master Fist, Behemoth Horn and the second flyer',
                        until: 'you take the left tunnel.',
                    },
                ],
            },
            {
                id: 'step_raid_left',
                title: 'Take the left tunnel up to the street',
                text: 'The left tunnel is the way to the cannon. Once you are up in the street, you can’t come back down. The right side leads to the Shinra building, so go there first if you still want something from it. Heal and save before you climb.',
                place: 'Midgar, Sector 8 streets',
                doneWhen: 'the fight in the street is won',
                fight: {
                    name: 'Proud Clod',
                    tip: 'It has a great deal of health and hits with heavy guns and beams. Keep Barrier or Big Guard up and use your best attacks.',
                },
            },
            {
                id: 'step_raid_cannon',
                title: 'Climb to the great cannon',
                text: 'Is Barret with you? His best weapon lies on the stairs ahead, but only if he is in the party, and you can still fetch him at the save point past the street. The two chests near it have a Mystile and an Elixir. The stairs end at the controls of the cannon.',
                place: 'Midgar, the cannon',
                doneWhen: 'the fight at the controls is won and the game asks for disc 3',
                fight: {
                    name: 'Hojo',
                    tip: 'He changes twice. Put Ribbons on, since the later forms cause every bad status, and save your summons for the last.',
                },
                missable: [
                    { what: 'The Missing Score, Barret’s best weapon', until: 'you climb past its chest, or go up without Barret.' },
                    { what: 'The Mystile and Elixir by the save point', until: 'you finish the raid.' },
                ],
            },
        ],
    },
    {
        id: 'chapter_final_crater',
        title: 'The Northern Crater',
        disc: 3,
        steps: [
            {
                id: 'step_disc3_prepare',
                title: 'Finish what you still want to do',
                text: 'You have the airship and all the time you want. Take Red XIII to Cosmo Canyon for his best weapon, and look through the side quests for anything you have left. Then talk to the pilot and fly to the crater in the north.',
                place: 'Highwind',
                doneWhen: 'the party climbs down from the Highwind into the crater',
                optional: true,
            },
            {
                id: 'step_final_descent',
                title: 'Climb down into the crater',
                text: 'You climb down over ledges on the left and the right, and there are sources on both sides. The left one also has an HP Absorb materia. The Save Crystal in the first chest makes a single save point, wherever you like in here. A cave high up takes you back to the airship.',
                place: 'Northern Crater, the upper ledges',
                doneWhen: 'the party reaches the place where it splits up',
            },
            {
                id: 'step_final_split',
                title: 'Share out the paths',
                text: 'Everyone takes a path of their own for a while, and picks up what lies on it. You decide who goes left or right, and then who goes up or down. Look for the W-Magic, Counter and Shield materia in the swamp, a Mystile on the bone path, and Mega All and Magic Counter among the rocks.',
                place: 'Northern Crater, the forks',
                doneWhen: 'the party meets again at the bottom',
            },
            {
                id: 'step_final_meeting',
                title: 'Meet at the bottom and make ready',
                text: 'Once you are down, talk to every friend to get what they found. You can still climb back up from here, even to the airship. Once you say you are ready to go on, you can’t.',
                place: 'Northern Crater, the bottom',
                doneWhen: 'you have agreed to go on',
                missable: [
                    {
                        what: 'Every side quest and every item still out in the world',
                        until: 'you agree to go on from the bottom of the crater. Don’t save over your only file after that.',
                    },
                ],
            },
            {
                id: 'step_final_platforms',
                title: 'Jump down to the centre',
                text: 'Hop down from stone to stone, with fights along the way. You can still open the menu, so heal before the last stone in the middle.',
                place: 'Northern Crater, the depths',
                doneWhen: 'the fight in the middle is won',
                fight: {
                    name: 'Jenova SYNTHESIS',
                    tip: 'Watch for a countdown. When it ends, Ultima hits everyone, so finish the fight before that.',
                },
            },
            {
                id: 'step_final_battle',
                title: 'Face what waits below',
                text: 'Give your strongest three everything you have: barriers, Ribbons, and healing for the whole party. You may have to form more than one party. The fights follow each other with no chance to save.',
                place: 'The Planet’s core',
                doneWhen: 'the ending begins',
                fight: {
                    name: 'Bizarro Sephiroth, then Safer Sephiroth',
                    tip: 'In the first fight, destroy the parts beside the body before the core, or it goes on healing. In the second, heal everyone fully after his biggest attack, which hurts badly but can’t kill.',
                },
                spoiler: 'One more duel follows between Cloud and Sephiroth alone. Cloud’s limit gauge is full: use Omnislash. You can’t lose it.',
            },
        ],
    },
];
