import type { MgsChapter } from './shape.js';

/* From the water's edge to the far side of the canyon. */
export const HANGAR_CHAPTERS: readonly MgsChapter[] = [
    {
        id: 'chapter_way_in',
        title: 'Getting inside',
        steps: [
            {
                id: 'step_dock',
                title: 'Ride the lift up from the water',
                text: 'Keep out of the guards’ sight until the lift at the far end comes down with one more of them, then slip past him and ride it up.',
                at: 'loading_dock',
            },
            {
                id: 'step_socom',
                title: 'Look in the back of the truck',
                text: 'It stands in the middle of the yard, with a SOCOM in it. Cross behind the searchlights, not in front of them. The shots are loud, so save them for now.',
                at: 'heliport',
                optional: true,
            },
            {
                id: 'step_inside',
                title: 'Crawl in through an air duct',
                text: 'There are two, and both lead in: one on the ground in the north-west corner, under a camera, and one up the stairs on the east side.',
                at: 'heliport',
            },
        ],
    },
    {
        id: 'chapter_hostages',
        title: 'The two hostages',
        steps: [
            {
                id: 'step_chief',
                title: 'Reach the DARPA Chief’s cell',
                text: 'Take the lift in the Tank Hangar to B1. The corridor ends at a ladder into a duct that runs over the cells. Crawl to its last grating and drop through.',
                at: 'holding_cells',
            },
            {
                id: 'step_guards',
                title: 'Get out of the cell block',
                text: 'Guards come through the one door, a few at a time. Wait beside it, not in front of it, and move when something is thrown in. The room has more SOCOM ammo.',
                at: 'holding_cells',
            },
            {
                id: 'step_c4',
                title: 'Take the C4 from the Armory',
                text: 'Your first ID card opens the middle room on the north side. Put the card in your hand to use it. Parts of the floor between the rooms give way, and Thermal goggles show which.',
                at: 'armory',
                spot: 'B2',
            },
            {
                id: 'step_wall',
                title: 'Blow a hole in the Armory’s wall',
                text: 'In the south-west corner the wall is of another shade. Set C4 on it, back off and set it off. There are more walls like it behind, and they lead to a room in the middle.',
                at: 'armory',
                spot: 'the south-west corner',
            },
            {
                id: 'step_ocelot',
                title: 'Win the duel round the ArmsTech President',
                text: 'Wires run from him to the pillars. Touch one and the game is over, so stay on the outside.',
                at: 'armory_south',
                fight: {
                    name: 'Revolver Ocelot',
                    tip: 'He has six shots, then he must reload, and that is when to close in with the SOCOM. His bullets bounce, so a pillar won’t hide you: keep running. A Stun grenade holds him still for a moment.',
                },
            },
            {
                id: 'step_fa_mas',
                title: 'Fetch a rifle for the bigger fights',
                text: 'The south-east room of the Armory opens to your new card and has the FA-MAS. Crawl under the beams on its floor. Grenades are in the south-west room, and you will want them soon.',
                at: 'armory',
                spot: 'the south-east room',
                optional: true,
            },
            {
                id: 'step_call',
                title: 'Call Meryl on the Codec',
                text: 'Her frequency is on the back of the case the game was sold in: look at the small pictures there for one of a Codec call. With no case, look at the list of frequencies in the game’s digital booklet. Dial it by hand, from anywhere in this building.',
                at: 'armory',
            },
        ],
    },
    {
        id: 'chapter_canyon',
        title: 'Across the canyon',
        steps: [
            {
                id: 'step_door',
                title: 'Have the big door opened',
                text: 'It is in the north wall, on the ground floor. Wait near it for Meryl’s call, or call her. Beams cross the passage behind it, and touching one fills the place with gas, so crawl beneath them.',
                at: 'tank_hangar',
                spot: 'the ground floor',
            },
            {
                id: 'step_canyon',
                title: 'Cross the minefield',
                text: 'The mines are under the snow, and Thermal goggles or the Mine detector show where. Crawl over one and it is yours, as a Claymore.',
                at: 'canyon',
            },
            {
                id: 'step_tank',
                title: 'Stop the tank',
                text: 'Bullets do nothing to it. Grenades do.',
                at: 'canyon',
                fight: {
                    name: 'The tank',
                    tip: 'Run right up to it, where the long gun can’t reach, and throw Grenades into the open hatch on top. A Chaff grenade silences the long gun for a while. There are more Grenades at the north end if you run out.',
                },
            },
        ],
    },
];
