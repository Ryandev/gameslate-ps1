import type { Condition, Walkthrough, WalkthroughStep } from '@mabelguide/sdk';
import { VS_ROOMS_SET, vsBit } from './checklists.js';
import { vsFoundFlag } from './items.js';

/*
 * What to do from the manor to the last fight (VS-24 to VS-27). A step is done by what this game's
 * own values say: the story and route values its scripts set, a room entered, a fight won, a sigil
 * found or a key held. Every one stays true for the rest of the game, and starts again in New Game+.
 */

const story = (gte: number): Condition => ({ counter: 'storyProgress', gte });
const route = (gte: number): Condition => ({ counter: 'routeProgress', gte });
/** Ashley has been in the room (its number on the disc). */
const entered = (room: number): Condition => vsBit(VS_ROOMS_SET, room);
const won = (flag: string): Condition => ({ flag });
/** A sigil found, in hand or used up on its door: "held" would come undone. */
const found = (sigil: string): Condition => ({ flag: vsFoundFlag(`sigil_${sigil}`) });
/** The first way, or a later value of the story for a player who took another way round. */
const orPast = (own: Condition, later: Condition): Condition => ({ any: [own, later] });

interface Step {
    readonly id: string;
    /** the area it sends the player to; none for the manor, which is no area of the game's map */
    readonly in?: string;
    readonly title: string;
    readonly text: string;
    /** none for the last fight: its scripts mark the first half won, never the second */
    readonly done?: Condition;
}

interface Chapter {
    readonly id: string;
    readonly title: string;
    readonly steps: readonly Step[];
}

const CHAPTERS: readonly Chapter[] = [
    {
        id: 'manor',
        title: 'The Manor',
        steps: [
            {
                id: 'step_manor',
                title: 'Win the Fight at the Manor',
                text: 'Draw your weapon and stay close: from far off, the winged beast breathes fire. Strike whichever part the game gives you the best odds on. The story then moves on by itself.',
                done: story(1),
            },
        ],
    },
    {
        id: 'wine_cellar',
        title: 'Wine Cellar',
        steps: [
            {
                id: 'step_cellar_halls',
                in: 'wine-cellar',
                title: 'Find a Way Through the Cellar',
                text: 'Go north through the Worker’s Breakroom and the Hall of Struggle to Smokebarrel Stair. The sealed door there has to wait for its sigil, so take the other way up to the Wine Guild Hall, where you can save. Carry on north until you reach the Chamber of Fear.',
                done: story(5),
            },
            {
                id: 'step_cellar_lever',
                in: 'wine-cellar',
                title: 'Open the Door With the Lever',
                text: 'Two rooms on, the north door in The Rich Drown in Wine won’t open by hand. Put a crate beside the platform, climb up and pull the lever. The door soon shuts again, so run straight through it.',
                done: story(8),
            },
            {
                id: 'step_cellar_beast',
                in: 'wine-cellar',
                title: 'Win the Fight in The Gallows',
                text: 'Save in the Blackmarket of Wines first; The Gallows is the next room north. Strike at the beast’s head from its left side, close by the arm with the mace. It leaves the Chamomile Sigil.',
                done: route(2),
            },
            {
                id: 'step_cellar_chamomile',
                in: 'wine-cellar',
                title: 'Open the Chamomile Door',
                text: 'Go back to Smokebarrel Stair. The Chamomile Sigil opens the sealed door at its north end.',
                done: entered(10),
            },
            {
                id: 'step_cellar_winehall',
                in: 'wine-cellar',
                title: 'Win the Fight in The Hero’s Winehall',
                text: 'Keep north through the two wine rooms and The Greedy One’s Den. The armoured foe in the hall is weakest at its middle. Keep the broken column between you when it casts, then come round behind it.',
                done: route(3),
            },
            {
                id: 'step_cellar_down',
                in: 'catacombs',
                title: 'Leave by the Winehall’s North Door',
                text: 'Open the chest at the back of The Hero’s Winehall, then take the north door. It leads down to the Catacombs.',
                done: route(4),
            },
        ],
    },
    {
        id: 'catacombs',
        title: 'Catacombs',
        steps: [
            {
                id: 'step_catacombs_shrine',
                in: 'catacombs',
                title: 'Reach the Shrine to the Martyrs',
                text: 'Save where you came in, then keep north through The Last Blessing, The Weeping Corridor and Persecution Hall. The shrine’s north door is rusted shut for now.',
                done: entered(34),
            },
            {
                id: 'step_catacombs_ghost',
                in: 'catacombs',
                title: 'Clear the Room East of the Shrine',
                text: 'Take the shrine’s east door into The Lamenting Mother and beat what appears there. It fades if you are slow: leave and come back to try again. Then return to the shrine, and the north door will open.',
                done: won('shrine_open'),
            },
            {
                id: 'step_catacombs_spring',
                in: 'catacombs',
                title: 'Go On to The Withered Spring',
                text: 'North of the shrine, climb to the high east door in the Hall of Dying Hope and go through The Bloody Hallway. In Faith Overcame Fear, stack the crates to reach the exit. The spring has a place to save and a workshop.',
                done: entered(40),
            },
            {
                id: 'step_catacombs_lily',
                in: 'catacombs',
                title: 'Win the Lily Sigil',
                text: 'From The Withered Spring, keep south until you reach The Beast’s Domain. Two foes drop from its ceiling, and one of them leaves the Lily Sigil.',
                done: route(6),
            },
            {
                id: 'step_catacombs_lily_door',
                in: 'sanctum',
                title: 'Open the Lily Door',
                text: 'Go back to The Withered Spring. The Lily Sigil opens its east door, the way into the Sanctum.',
                done: entered(47),
            },
        ],
    },
    {
        id: 'sanctum',
        title: 'Sanctum',
        steps: [
            {
                id: 'step_sanctum_stone',
                in: 'sanctum',
                title: 'Win the Fight in the Hall of Sacrilege',
                text: 'From the Corridor of the Clerics go south, through The Academia Corridor, the Shrine of the Martyrs and Hallowed Hope. The foe in the hall is made of stone and hits very hard. Strike at its arms and legs.',
                done: route(7),
            },
            {
                id: 'step_sanctum_river',
                in: 'sanctum',
                title: 'Cross the Underground River',
                text: 'Go back to the Corridor of the Clerics and take its north door to Advent Ground. The river is too wide to jump, so ride the floating stone in the room to the east. Save on the far side before you go north.',
                done: entered(61),
            },
            {
                id: 'step_sanctum_dragon',
                in: 'sanctum',
                title: 'Win the Fight in The Cleansing Chantry',
                text: 'Close in under its jaws at once and stay there: from further off it breathes fire. A long, piercing weapon reaches the neck and head.',
                done: route(8),
            },
            {
                id: 'step_sanctum_up',
                in: 'town-center-west',
                title: 'Climb Up to the Daylight',
                text: 'Leave the chantry by its north door. The Stairway to the Light goes up to the streets.',
                done: route(9),
            },
        ],
    },
    {
        id: 'town_center_west',
        title: 'Town Center West',
        steps: [
            {
                id: 'step_town_scout',
                in: 'town-center-west',
                title: 'Look for a Way Across Town',
                text: 'The west door in Rue Vermillion wants a key you don’t have. Take the northeast way instead, along The Rene Coastroad past the workshop to Rue Mal Fallde.',
                done: story(32),
            },
            {
                id: 'step_town_crimson',
                in: 'town-center-west',
                title: 'Win the Crimson Key at Tircolas Flow',
                text: 'That way is blocked. Return to Rue Vermillion and leave by the south. Three foes wait there: stay at the foot of the slope, and the one who casts holds back until the other two are down.',
                done: story(33),
            },
            {
                id: 'step_town_crimson_door',
                in: 'city-walls-west',
                title: 'Open the Crimson Door',
                text: 'The Crimson Key opens the west door in Rue Vermillion.',
                done: route(10),
            },
            {
                id: 'step_town_mines',
                in: 'abandoned-mines-b1',
                title: 'Go Down Into the Mines',
                text: 'Follow the city wall south to its last room, Where the Master Fell. The way down is at its south end.',
                done: route(11),
            },
        ],
    },
    {
        id: 'mines_b1',
        title: 'Abandoned Mines B1',
        steps: [
            {
                id: 'step_mines_wyvern',
                in: 'abandoned-mines-b1',
                title: 'Win the Fight South of The Crossing',
                text: 'Save in The Crossing, then go south through The Suicide King. A stronger kin of the beast from the manor waits. Keep moving round to its tail. It leaves the Hyacinth Sigil.',
                done: route(12),
            },
            {
                id: 'step_mines_fern',
                in: 'abandoned-mines-b1',
                title: 'Fetch the Fern Sigil',
                text: 'It lies in a chest in Coal Mine Storage, off the high east side of The Earthquake’s Mark. Reach that ledge from The Crossing, going east through Conflict and Accord and The End of the Line. Mind the poison trap in front of the chest.',
                done: found('fern'),
            },
            {
                id: 'step_mines_hyacinth',
                in: 'abandoned-mines-b1',
                title: 'Open the Hyacinth Door',
                text: 'The Hyacinth Sigil opens the door in the lower part of The Earthquake’s Mark. Beyond it a second door opens for a few seconds only, so run through both rooms to The Dark Tunnel, where you can save.',
                done: entered(273),
            },
            {
                id: 'step_mines_fire',
                in: 'abandoned-mines-b1',
                title: 'Win the Fight in The Smeltry',
                text: 'It is south of The Dark Tunnel. Wear what guards best against fire, and strike with water if you can. Go back and save afterwards.',
                done: route(13),
            },
            {
                id: 'step_mines_fern_door',
                in: 'abandoned-mines-b1',
                title: 'Open the Fern Door',
                text: 'Past The Smeltry, cross the gap in Clash of Hyaenas and go east to Live Long and Prosper. Win the fight there, then use the Fern Sigil on the far door.',
                done: entered(281),
            },
            {
                id: 'step_mines_ogre',
                in: 'abandoned-mines-b1',
                title: 'Win the Fight in Traitor’s Parting',
                text: 'Rest until your HP and MP are full, then go on north. The giant there can end you in a few blows. Strike once at its head or right arm, step back, and strike again.',
                done: route(16),
            },
            {
                id: 'step_mines_out',
                in: 'town-center-west',
                title: 'Take the Escapeway Up to Town',
                text: 'The north door of Traitor’s Parting leads to the way out. It comes up in Rue Bouquet, where you can save.',
                done: route(17),
            },
        ],
    },
    {
        id: 'town_again',
        title: 'Town Center West Again',
        steps: [
            {
                id: 'step_town_villeport',
                in: 'town-center-west',
                title: 'Head South to Villeport Way',
                text: 'Go west from Rue Bouquet into the Glacialdra Kirk Ruins, then south through Rue Sant D’alsa.',
                done: story(38),
            },
            {
                id: 'step_town_over',
                in: 'undercity-west',
                title: 'Climb Round the Gate in Villeport Way',
                text: 'The gate won’t open from this side. Go back to Rue Sant D’alsa, jump from the mound to the high ledge and go inside. Dinas Walk brings you out behind the gate; take the stairs down to the north.',
                done: route(18),
            },
        ],
    },
    {
        id: 'undercity_west',
        title: 'Undercity West',
        steps: [
            {
                id: 'step_undercity_crab',
                in: 'undercity-west',
                title: 'Win the Fight in the Fishmarket',
                text: 'Go through Way of the Mother Lode and south to the Underdark Fishmarket. The shelled beast there hates fire, and its mouth is the softest part. Keep your HP high, for its rush hurts.',
                done: route(19),
            },
            {
                id: 'step_undercity_out',
                in: 'snowfly-forest',
                title: 'Go On to the Forest',
                text: 'Save in The Sunless Way. Its south door wants a key for later, so go west, then south through Where the Hunter Climbed.',
                done: route(20),
            },
        ],
    },
    {
        id: 'snowfly_forest',
        title: 'Snowfly Forest',
        steps: [
            {
                id: 'step_forest_south',
                in: 'snowfly-forest',
                title: 'Find the Clearing in the Forest',
                text: 'From The Faerie Circle keep south until you are in Traces of the Beast. There go west to Fluttering Hope, then south. If you lose your way, a mossy tree can turn you to face south.',
                done: entered(201),
            },
            {
                id: 'step_forest_dragon',
                in: 'snowfly-forest',
                title: 'Win the Fight in Return to the Land',
                text: 'Its breath can kill in one go. Run in on a curve, shield up, and stay under its head. It leaves the Bronze Key.',
                done: route(21),
            },
            {
                id: 'step_forest_river',
                in: 'snowfly-forest',
                title: 'Reach the Forest River',
                text: 'Go back to Fluttering Hope, then east twice to The Yellow Wood. From there it is south, and south again. You can save by the river.',
                done: entered(202),
            },
            {
                id: 'step_forest_hewn',
                in: 'snowfly-forest',
                title: 'Win the Fight in Hewn from Nature',
                text: 'Jump the logs to the river’s far bank and leave by the east. Go north, then east, then north twice; rest before the last step. Strike down the one who casts lightning first, keeping close to him.',
                done: route(22),
            },
            {
                id: 'step_forest_out',
                in: 'city-walls-south',
                title: 'Leave the Forest',
                text: 'Go north. Save at The Wood Gate, and go on up into the city wall.',
                done: route(23),
            },
        ],
    },
    {
        id: 'city_walls_south',
        title: 'City Walls South',
        steps: [
            {
                id: 'step_walls_south',
                in: 'the-keep',
                title: 'Follow the City Wall East',
                text: 'Keep east through all five rooms of the wall. The Boy’s Training Room, the last one, leads into The Keep.',
                done: orPast(entered(126), story(51)),
            },
        ],
    },
    {
        id: 'the_keep',
        title: 'The Keep',
        steps: [
            {
                id: 'step_keep_cross',
                in: 'the-keep',
                title: 'Cross The Keep to The Warrior’s Rest',
                text: 'Go straight east from room to room. The marked doors to the north and south are for later. The Warrior’s Rest has a place to save and a workshop.',
                done: entered(124),
            },
            {
                id: 'step_keep_duel',
                in: 'the-keep',
                title: 'Win the Fight in The Warrior’s Rest',
                text: 'Save, then try to leave by the north door. Stay close to the man who stops you: out of reach, he heals himself.',
                done: story(53),
            },
        ],
    },
    {
        id: 'town_center_south',
        title: 'Town Center South',
        steps: [
            {
                id: 'step_town_bronze',
                in: 'abandoned-mines-b2',
                title: 'Open the Bronze Door in Rue Morgue',
                text: 'In Forcas Rise, climb the stairs in the northeast and cross the rooftops to Rue Faltes. Rue Morgue leads off it, and the Bronze Key opens the gate there.',
                done: orPast(entered(410), route(24)),
            },
        ],
    },
    {
        id: 'mines_b2',
        title: 'Abandoned Mines B2',
        steps: [
            {
                id: 'step_mines2_treaty',
                in: 'abandoned-mines-b2',
                title: 'Save in the Treaty Room',
                text: 'Keep on through the Revelation Shaft and Gambler’s Passage. The Miner’s End has a fight that shuts its doors, and the Treaty Room is south of it. Be sure to save: what comes next is against the clock.',
                done: orPast(entered(285), route(24)),
            },
            {
                id: 'step_mines2_clock',
                in: 'abandoned-mines-b2',
                title: 'Beat the Clock to Bandits’ Hollow',
                text: 'You have two minutes from the Treaty Room, and are sent back there if they run out. Go south, then east to Senses Lost, north to the Crossing of Blood and east again. The north door there leads to one more fight, then the way out.',
                done: route(24),
            },
            {
                id: 'step_mines2_dragon',
                in: 'abandoned-mines-b2',
                title: 'Win the Fight in Dining in Darkness',
                text: 'Climb to the top of Bandits’ Hollow, where you can save. If a crate bars the climb, knock it away with a long weapon. Beyond the northwest door, get under the beast’s head and stay there.',
                done: story(56),
            },
            {
                id: 'step_mines2_out',
                in: 'undercity-west',
                title: 'Climb Out of the Mines',
                text: 'Go north and cross the gap in Subtellurian Horrors. The stairs beyond lead to The Crumbling Market, where you can save.',
                done: route(26),
            },
            {
                id: 'step_mines2_street',
                in: 'town-center-east',
                title: 'Go East to the Street',
                text: 'Leave The Crumbling Market by the southeast door and go straight on through the next room.',
                done: route(27),
            },
        ],
    },
    {
        id: 'town_center_east',
        title: 'Town Center East',
        steps: [
            {
                id: 'step_town_park',
                in: 'undercity-east',
                title: 'Open the Bronze Door in Shasras Hill Park',
                text: 'From Rue Lejour go north to Kesch Bridge and jump the posts over the river. Rue Crimnade and Rue Fisserano follow, with the park to their west. The Bronze Key opens the gate at the park’s far end.',
                done: entered(247),
            },
        ],
    },
    {
        id: 'undercity_east',
        title: 'Undercity East',
        steps: [
            {
                id: 'step_east_bazaar',
                in: 'undercity-east',
                title: 'Win the Fight in the Bazaar of the Bizarre',
                text: 'Keep south; the room before it locks you in until its own fight is won. The foe in the bazaar vanishes and comes back somewhere else. Wait in the middle, then rush it. It leaves the Eulelia Sigil.',
                done: route(28),
            },
            {
                id: 'step_east_iron_key',
                in: 'undercity-east',
                title: 'Take the Iron Key',
                text: 'Go south, then west into Weapons Not Allowed. The Iron Key is in the chest at the back.',
                done: { has: 'key_iron' },
            },
            {
                id: 'step_east_melissa',
                in: 'undercity-east',
                title: 'Win the Melissa Sigil',
                text: 'The Iron Key opens the east door of Noble Gold and Silk. Go on and turn south to the Gemsword Blackmarket. The suit of armour there is weakest at its middle, and leaves the Melissa Sigil.',
                done: found('melissa'),
            },
        ],
    },
    {
        id: 'two_sigils',
        title: 'Two Sigils to Find',
        steps: [
            {
                id: 'step_sigils_clematis',
                in: 'undercity-west',
                title: 'Fetch the Clematis Sigil',
                text: 'For some MP, a circle of magic can now send you to another you have used. Pick Undercity West, then The Sunless Way. Go west one room; the Iron Key opens the door in its northwest corner. The sigil is in the chest behind it.',
                done: found('clematis'),
            },
            {
                id: 'step_sigils_aster',
                in: 'undercity-east',
                title: 'Fetch the Aster Sigil',
                text: 'Send yourself to Kesch Bridge and take its northeast door. The Clematis Sigil opens the north door just inside. Keep north to the end, where the Aster Sigil is in the chest of the Catspaw Blackmarket.',
                done: found('aster'),
            },
            {
                id: 'step_sigils_ambush',
                in: 'undercity-east',
                title: 'Fight Your Way Back Out',
                text: 'Heal before you go back up The Greengrocer’s Stair, for you won’t get out unopposed. Two foes come at you together: put the slow one between you and the quick one.',
                done: story(61),
            },
        ],
    },
    {
        id: 'limestone_quarry',
        title: 'Limestone Quarry',
        steps: [
            {
                id: 'step_quarry_door',
                in: 'limestone-quarry',
                title: 'Open the Iron Door in The Sunless Way',
                text: 'Send yourself to The Sunless Way and save. The Iron Key opens the south door, down to the quarry.',
                done: route(29),
            },
            {
                id: 'step_quarry_water',
                in: 'limestone-quarry',
                title: 'Win the Fight in Dream of the Holy Land',
                text: 'It is the second room, just south of the stairs. Guard against water, and strike with fire.',
                done: route(30),
            },
            {
                id: 'step_quarry_aster',
                in: 'limestone-quarry',
                title: 'Open the Aster Door',
                text: 'The Aster Sigil opens the south door of the same room. You can save in The Ore Road behind it.',
                done: entered(313),
            },
            {
                id: 'step_quarry_eulelia',
                in: 'limestone-quarry',
                title: 'Open the Eulelia Door',
                text: 'Go east or west from The Ore Road: both ways come round to The Dreamer’s Climb. Stack its cubes to climb to the high north door. The Eulelia Sigil opens it.',
                done: entered(324),
            },
            {
                id: 'step_quarry_melissa',
                in: 'limestone-quarry',
                title: 'Open the Melissa Door',
                text: 'Go on to The Auction Block and save. In The Laborer’s Bonfire, to the southwest, stack the cubes to reach the high south door. The Melissa Sigil opens it.',
                done: entered(334),
            },
            {
                id: 'step_quarry_ogre',
                in: 'limestone-quarry',
                title: 'Win the Fight in Torture Without End',
                text: 'The giant here also casts spells. Weaken it with a spell of your own first, then strike a little at a time to keep your RISK low.',
                done: won('won_ogre_lord'),
            },
            {
                id: 'step_quarry_dragon',
                in: 'limestone-quarry',
                title: 'Win the Fight in the Hall of the Wage-Paying',
                text: 'Save in Way Down and go on south to Dust Shall Eat the Days, where you time your jump off the moving stone. In the hall, run in under the beast’s head with your shield up, and strike with fire.',
                done: won('won_snow_dragon'),
            },
            {
                id: 'step_quarry_out',
                in: 'temple-of-kiltia',
                title: 'Climb Out of the Quarry',
                text: 'Go north through the Tunnel of the Heartless and slide its cubes together to make a way up. You can save on the other side.',
                done: route(33),
            },
        ],
    },
    {
        id: 'temple_of_kiltia',
        title: 'Temple of Kiltia',
        steps: [
            {
                id: 'step_temple_hall',
                in: 'temple-of-kiltia',
                title: 'Win the Fight in the Hall of Prayer',
                text: 'The hall is up the western ledges of The Dark Coast. The doors lock behind you. Spells that weaken armour help most here; then strike at the middle.',
                done: route(34),
            },
            {
                id: 'step_temple_silver',
                in: 'temple-of-kiltia',
                title: 'Win the Silver Key',
                text: 'Take the hall’s east door, climb the broken column and jump the gap. Beat the beast in The Chapel of Meschaunce with blows to its head. The Silver Key is in the chest behind it.',
                done: { has: 'key_silver' },
            },
            {
                id: 'step_temple_silver_door',
                in: 'temple-of-kiltia',
                title: 'Open the Silver Door',
                text: 'Go back to the Hall of Prayer and take its west door. Solve the cubes in The Resentful Ones to reach the high north door. The Silver Key opens it.',
                done: entered(144),
            },
            {
                id: 'step_temple_kali',
                in: 'temple-of-kiltia',
                title: 'Win the Fight in the Chamber of Reason',
                text: 'Raise your strength and guard with spells, then run in while your foe is still getting ready. Long chains of blows do the most.',
                done: route(36),
            },
            {
                id: 'step_temple_up',
                in: 'town-center-east',
                title: 'Ride Up to the City',
                text: 'Go north and ride the floating stone up to Plateia Lumitar. You can save there.',
                done: route(37),
            },
            {
                id: 'step_temple_cathedral',
                in: 'great-cathedral-l1',
                title: 'Go In by the Great Doors',
                text: 'The way in is west across the square. Fetch what you want from the workshops first, for a hard climb is ahead.',
                done: route(38),
            },
        ],
    },
    {
        id: 'great_cathedral',
        title: 'Great Cathedral',
        steps: [
            {
                id: 'step_cathedral_water',
                in: 'great-cathedral-b1',
                title: 'Win the Fight in Order and Chaos',
                text: 'The northwest stairs lead down to Struggle for the Soul. Its southwest door is across the channel, a jump away. Guard against water, and strike with fire.',
                done: won('won_marid'),
            },
            {
                id: 'step_cathedral_fire',
                in: 'great-cathedral-b1',
                title: 'Win the Fight in Truth and Lies',
                text: 'Go back to Struggle for the Soul and take its northwest door. This time guard against fire, and strike with water.',
                done: won('won_ifrit'),
            },
            {
                id: 'step_cathedral_flame',
                in: 'great-cathedral-l2',
                title: 'Win the Calla Sigil',
                text: 'Leave by the northeast door and ride the stones up through Cracked Pleasures. South of Free from Base Desires, jump the gap at a slant to the west door, into The Hall of Broken Vows. Stay under the beast’s head; it leaves the Calla Sigil.',
                done: won('won_flame_dragon'),
            },
            {
                id: 'step_cathedral_laurel',
                in: 'great-cathedral-l1',
                title: 'Win the Laurel Sigil',
                text: 'Go west into He Screams for Mercy, then south. In The Acolyte’s Weakness, follow the wall round to the south door and go down. The caster in Monk’s Leap leaves the Laurel Sigil.',
                done: found('laurel'),
            },
            {
                id: 'step_cathedral_acacia',
                in: 'great-cathedral-l1',
                title: 'Open the Laurel Door',
                text: 'Go all the way back down to Order and Chaos, then south and up to Sin and Punishment, where you can save. Ride the stone west; the Laurel Sigil opens the door at the north end of The Poisoned Chapel. What is behind it leaves the Acacia Sigil.',
                done: won('won_arch_dragon'),
            },
            {
                id: 'step_cathedral_lever',
                in: 'great-cathedral-l2',
                title: 'Pull the Lever Upstairs',
                text: 'Return to The Hall of Broken Vows and take its north door to Light and Dark Wage War. The lever is up along the western ledges. It frees a door on the floor above.',
                done: won('lever_pulled'),
            },
            {
                id: 'step_cathedral_dao',
                in: 'great-cathedral-l3',
                title: 'Open the Calla Door',
                text: 'The floating stone in the southeast of Free from Base Desires goes up to Level 3. Cross The Heretics’ Story over the moving stones; the Calla Sigil opens its west door. Strike with air in the fight beyond, which wins the Palm Sigil.',
                done: won('won_dao'),
            },
            {
                id: 'step_cathedral_nightmare',
                in: 'great-cathedral-l2',
                title: 'Open the Acacia and Palm Doors',
                text: 'From The Hall of Broken Vows go south, through the door for the Acacia Sigil. Cross the cubes in The Melodics of Madness, and use the Palm Sigil on the far door. One more fight waits behind it.',
                done: won('won_nightmare'),
            },
            {
                id: 'step_cathedral_atrium',
                in: 'great-cathedral-l4',
                title: 'Ride Up to The Atrium',
                text: 'Ride the stone up from Despair of the Fallen and go north through The Heretics’ Story, where the lever has freed the door. The stone in Where the Soul Rots goes up to The Atrium.',
                done: entered(99),
            },
            {
                id: 'step_last_fight',
                in: 'great-cathedral-l4',
                title: 'Climb the Last Stairs',
                text: 'Save first, and rest until everything is full: there is no way back down. Two fights follow, one after the other. Keep your magic guard up, and begin each attack with RISK at 0.',
            },
        ],
    },
];

const stepOf = ({ in: locationId, done, ...rest }: Step): WalkthroughStep => ({
    ...rest,
    ...(locationId ? { locationId } : {}),
    ...(done ? { done } : {}),
});

export const VS_WALKTHROUGH: Walkthrough = {
    chapters: CHAPTERS.map(c => ({ ...c, steps: c.steps.map(stepOf) })),
};
