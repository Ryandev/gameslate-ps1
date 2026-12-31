import type { Condition } from '@mabelguide/sdk';
import { srBeen, srGateLit, srHas, type SrPower } from '../marks.js';

/*
 * The story as steps, in our own words from three public guides. Each step has a mark of the game's own: a power, a warp gate that is
 * lit, or a place he has been to. Nobody is named whom the game hasn't brought on by then but Kain, who is in its title.
 */
export interface SrStep {
    readonly id: string;
    readonly title: string;
    readonly text: string;
    /** The place's id. */
    readonly at: string;
    /** Absent for the last fight: nothing the game keeps says it is over. */
    readonly mark?: Condition;
    /** The pin of a warp gate, where the step starts or ends at one. */
    readonly pin?: string;
}
export interface SrChapter {
    readonly id: string;
    readonly title: string;
    /** The power he brings to it, and the one he leaves it with. */
    readonly after?: SrPower;
    readonly gives?: SrPower;
    readonly steps: readonly SrStep[];
}

export const SR_STORY: readonly SrChapter[] = [
    {
        id: 'first_steps',
        title: 'Out of the Underworld',
        gives: 'phase',
        steps: [
            { id: 'leave_underworld', title: 'Find the way up', text: 'Underworld, past the warp gate. Step on its mark, which also opens the way on, then drink souls until your health is full.', at: 'underworld', mark: srBeen('caves') },
            { id: 'reach_lake', title: 'Get out to the lake', text: 'The caves past the Underworld, through the portal in the round room. Two vampires wait beyond it. With both gone, shove the block to the wall as a step.', at: 'caves', mark: srBeen('lake') },
            { id: 'cross_lake', title: 'Cross the chasm to the west', text: 'Lake of the Dead, over the bridge to the first pillar. Glide from there to the cave on its left.', at: 'lake', mark: srBeen('stronghold') },
            { id: 'through_stronghold', title: 'Get through the old halls', text: 'The halls past the lake. The switch at the top of the tower lets down a bridge.', at: 'stronghold', mark: srBeen('necropolis') },
            { id: 'reach_lair', title: 'Cross the green lake', text: 'Necropolis, down the winding stairs and out past the warp gate. Jump from stone to stone.', at: 'necropolis', mark: srBeen('lair') },
            { id: 'reach_pit', title: 'Bring down the floor', text: 'The lair past the Necropolis, below the lift. What holds the floor up burns: bring the fiery blocks to it, and then to the corners.', at: 'lair', mark: srBeen('pit') },
            { id: 'beat_pit', title: 'Beat the beast in the pit', text: 'The lair past the Necropolis, at its bottom. Hold a side gate open until it is halfway through and let go, once on each side. Then lure it into the cage and turn the crank outside.', at: 'lair', mark: srHas('phase') },
        ],
    },
    {
        id: 'sanctuary',
        title: 'Past the bars',
        after: 'phase',
        gives: 'reaver',
        steps: [
            { id: 'enter_sanctuary', title: 'Get into the great hall by the lake', text: 'The caves past the Underworld, at the great door with the flags. Walk through the bars on its right, on the spectral side.', at: 'caves', mark: srBeen('sanctuary') },
            { id: 'face_kain', title: 'Stand up to Kain', text: 'Sanctuary of the Clans, over the bridge and past two sets of bars. He is open only while he gathers power. Three hits end it.', at: 'sanctuary', mark: srHas('reaver') },
        ],
    },
    {
        id: 'cathedral',
        title: 'The cathedral',
        after: 'reaver',
        gives: 'climb',
        steps: [
            { id: 'reach_cathedral', title: 'Reach the cathedral', text: 'The caves past the Underworld, through the bars beside the first portal. Strike the round door over the moat with the Soul Reaver.', at: 'caves', mark: srBeen('cathedral') },
            { id: 'open_pipes', title: 'Get the air blowing up the tower', text: 'Silenced Cathedral, above the first updraft. Turn the three valves beyond the room of pipes, then ride the air up to the warp gate.', at: 'cathedral', mark: srGateLit('cathy62'), pin: 'warpg_255' },
            { id: 'beat_cathedral', title: 'Beat what fills the tower', text: 'Silenced Cathedral, up the passage from the high warp gate. Strike a leg when it sticks in the floor. Light the egg it drops at the flame by the door, and throw it back. Three times.', at: 'cathedral', mark: srHas('climb') },
        ],
    },
    {
        id: 'tomb',
        title: 'The tomb',
        after: 'climb',
        gives: 'force',
        steps: [
            { id: 'reach_tomb', title: 'Climb out behind the Sanctuary', text: 'Sanctuary of the Clans, in the hall of the pillars. As you come in, the wall on your right can be climbed.', at: 'sanctuary', mark: srBeen('tomb') },
            { id: 'beat_guardian', title: 'Beat the tomb’s guardian', text: 'The tomb past the Sanctuary. Pull out the block that shuts it. Inside, change to the spectral side and the floor lets you down. Stun the guardian and throw it into the water.', at: 'tomb', mark: srHas('force') },
        ],
    },
    {
        id: 'abbey',
        title: 'The abbey in the water',
        after: 'force',
        gives: 'swim',
        steps: [
            { id: 'reach_abbey', title: 'Shoot open the way from the tomb', text: 'The tomb past the Sanctuary, where you fought the guardian. Shoot the target across from the bars until the wall gives, then go on to the ship.', at: 'tomb', mark: srBeen('abbey') },
            { id: 'reach_bell', title: 'Ring the bell', text: 'Drowned Abbey, across the beams and out of the window at their end. Jump along the spouts to the bell and pull its chain: a door opens at the foot of the stairs.', at: 'abbey', mark: srBeen('bellTower') },
            { id: 'beat_abbey', title: 'Let the sun in', text: 'Drowned Abbey, in the round hall under the bell. Shoot out its stained windows, one after another, until the light is on all the water.', at: 'abbey', mark: srHas('swim') },
        ],
    },
    {
        id: 'ruins',
        title: 'North from the lake',
        after: 'swim',
        gives: 'constrict',
        steps: [
            { id: 'reach_canyon', title: 'Go north over the chasm', text: 'Lake of the Dead, in the water below the second pillar of the bridge. Swim to the way ahead and leap out onto it.', at: 'lake', mark: srBeen('canyon') },
            { id: 'reach_ruins', title: 'Get into the ruins', text: 'The canyon past the lake. Light its warp gate, then climb the tall pillar beside it and glide over the castle wall.', at: 'canyon', mark: srBeen('ruins'), pin: 'warpg_327' },
            { id: 'reach_throne', title: 'Find who is chained there', text: 'The ruins past the canyon, up to the hall at their heart.', at: 'ruins', mark: srBeen('throne') },
            { id: 'beat_throne', title: 'Lure him into the furnace', text: 'The ruins past the canyon. Pull out the three spears and run, with him behind you, to the round furnace. Once he is in it, turn on the gas and light it.', at: 'ruins', mark: srHas('constrict') },
        ],
    },
    {
        id: 'last',
        title: 'The last way',
        after: 'constrict',
        steps: [
            { id: 'reach_far_caves', title: 'Turn the dial in the snow', text: 'The canyon past the lake, in the snow. Run round the great dial until its door opens.', at: 'canyon', mark: srBeen('far-caves') },
            { id: 'through_far_caves', title: 'Get through the caves', text: 'The caves past the canyon. Room after room opens by its own puzzle: look for what turns when you circle it.', at: 'far-caves', mark: srBeen('far-halls') },
            { id: 'face_kain_again', title: 'Face Kain at the end', text: 'The halls past the caves, at their very end. Strike him as he gathers power, before he lets it go. Three times, each higher up.', at: 'far-halls' },
        ],
    },
];
