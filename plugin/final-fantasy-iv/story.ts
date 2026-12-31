import type { Condition, Walkthrough } from '@mabelguide/sdk';
import { ffivAnyOf } from './marks.js';
import { FFIV_WORLDS } from './places.js';
import { FFIV_SAFE_TO_NAME } from './things.js';
import { findFfivWayIn } from './ways-in.js';

/*
 * The story in our own words: what to do and where, never what comes of it. Each step ends with a mark the game's own
 * scripts set, as story.disc.test.ts holds them to. Names wait until the game has said them.
 */
export interface FfivFight {
    readonly name: string;
    readonly tip: string;
}
export interface FfivStep {
    /** Never changes once released. */
    readonly id: string;
    readonly at: string;
    /** The mark that says it is over. More than one where the story takes the first away again later. */
    readonly marks: readonly number[];
    readonly title: string;
    readonly text: string;
    /** Over too once the next one is: the game lets the player pass it by. */
    readonly orNext?: true;
    readonly fights?: readonly FfivFight[];
}
export interface FfivChapter {
    readonly id: string;
    readonly title: string;
    readonly steps: readonly FfivStep[];
}

const step = (id: string, at: string, marks: number | readonly number[], title: string, text: string): FfivStep => ({ id, at, marks: typeof marks === 'number' ? [marks] : marks, title, text });
const loose = (id: string, at: string, mark: number, title: string, text: string): FfivStep => ({ ...step(id, at, mark, title, text), orNext: true });
const fight = (one: FfivStep, ...fights: readonly (readonly [name: string, tip: string])[]): FfivStep => ({ ...one, fights: fights.map(([name, tip]) => ({ name, tip })) });

export const FFIV_STORY: readonly FfivChapter[] = [
    {
        id: 'errand',
        title: 'The king’s errand',
        steps: [
            step('bed', 'castle-baron', 0x04, 'Go to your room', 'It is at the top of the castle’s West Tower. Go out into the yard and left. Whoever stops you on the way has something to say.'),
            fight(step('mist_cave', 'mist-cave', 0x0d, 'Go through the Mist Cave', 'It lies northwest of the town of Baron. Buy Potions first. Heal before you come near the far end.'),
                ['Mist Dragon', 'Strike while it has its shape. While it is only mist, hold your blows: each one is answered with cold for both of you.']),
            step('mist', 'mist', 0x0e, 'Bring the ring to Mist', 'Leave the cave by its northeast end. The village is in the valley outside.'),
            fight(step('inn', 'kaipo', 0x0f, 'Take the girl to an inn', 'The nearest one is in Kaipo, the town in the desert to the northeast. Heal on the way.'),
                ['The general and his soldiers', 'Beat the soldiers first. The general leaves once he stands alone.']),
        ],
    },
    {
        id: 'desert',
        title: 'Across the desert',
        steps: [
            loose('house', 'kaipo', 0x02, 'Visit the house in the east of Kaipo', 'It is the one on the right side of the town. Somebody is ill there.'),
            loose('cavern', 'water-cavern', 0x17, 'Go into the Water Cavern', 'It is northeast of Kaipo. Talk to the old man near the start: he comes along, and his spells help. There is a place to rest halfway.'),
            loose('cavern_out', 'water-cavern', 0x57, 'Come out in the north', 'Go on up from the place to rest. The next cave is close by, across the World Map.'),
            fight(step('lake', 'waterfall', 0x13, 'Get over the lake behind the waterfall', 'Look for the chests on the way: there is dark armor in them. Save up Tellah’s MP for the lake.'),
                ['Octomammoth', 'Lightning hurts it most: Bolt from Tellah, turn after turn. It slows down as it loses its arms.']),
            step('damcyan', 'damcyan', 0x27, 'Go to Damcyan Castle', 'It is northwest of the waterfall. Go up to the top floor.'),
            fight(step('antlion', 'antlion', 0x12, 'Find what heals her', 'It is called the SandRuby. Ride the hovercraft over the shallows, east of the castle, to the Antlion Cave. What you want is at the very bottom.'),
                ['Antlion', 'It strikes back at whoever hits it with a weapon. Spells and calls get no answer.']),
            step('cure', 'kaipo', 0x11, 'Bring it to her', 'Go back to the house in Kaipo by hovercraft, talk to her, and choose the SandRuby.'),
        ],
    },
    {
        id: 'east',
        title: 'The road to Fabul',
        steps: [
            loose('hobs', 'mt-hobs', 0x15, 'Go up Mt. Hobs', 'Take the hovercraft northeast, past the Antlion Cave, and go in at the west foot of the mountain.'),
            fight(step('hobs_top', 'mt-hobs', 0x16, 'Climb to the summit', 'There is a save point on the way. Rest there: two fights come one after the other.'),
                ['Mom Bomb', 'Beat the small ones with something that hits all of them. When the big one changes its shape it is about to blow up: heal everybody, and defend.']),
            fight(step('fabul', 'fabul', 0x1b, 'Warn the king of Fabul', 'The castle is far to the east, on foot from the other side of the mountain. Before you talk to the king, rest, save on the World Map and buy Potions: many fights follow with no time between.'),
                ['The siege', 'Heal between the blows, not after the fights, and keep some MP for the last ones.'], ['The one at the end', 'You can’t win this one. It ends by itself.']),
            step('fabul_night', 'fabul', 0x2c, 'Rest at the castle’s inn', 'It is on the ground floor.'),
            step('ship', 'fabul', 0x18, 'Board the ship', 'It waits at the shore just east of the castle.'),
        ],
    },
    {
        id: 'light',
        title: 'The mountain of trials',
        steps: [
            step('elder', 'mysidia', 0x1c, 'Talk to the elder of Mysidia', 'He is in the House of Prayer, at the top of the village east of where you wake up. The others there have not forgotten you: talking to them can go badly.'),
            loose('ordeals', 'mt-ordeals', 0x1d, 'Go to Mt. Ordeals', 'It is far to the east. Buy things that heal, for the mountain is full of the undead. Spells that heal harm them, and so does fire; dark swords hardly do.'),
            loose('ordeals_up', 'mt-ordeals', 0x1e, 'Climb the mountain', 'Go up past the third station.'),
            fight(loose('ordeals_top', 'mt-ordeals', 0x1f, 'Reach the summit', 'There is a save point up there. Rest at it before you go on to the left.'),
                ['Milon and his ghasts', 'Burn the ghasts first. He answers each blow of yours with lightning, so keep everybody’s HP up.']),
            fight(loose('ordeals_bridge', 'mt-ordeals', 0x20, 'Go over the bridge', 'Heal first, and look at who stands in front: this fight comes from behind.'),
                ['Milon Z.', 'He is dead already: Cure and other healing spells hurt him, and so do things that heal. Fire does too, but he answers it.']),
            fight(step('ordeals_light', 'mt-ordeals', 0x0b, 'Go in, up on the summit', 'Heal first. You will be alone for a moment.'),
                ['The dark knight', 'Don’t hit back. Defend, and wait.']),
            step('elder_again', 'mysidia', 0x21, 'Go back to the elder', 'Keep the sword you were given on the mountain, even when a better one comes: somebody will want it much later.'),
        ],
    },
    {
        id: 'throne',
        title: 'Back to Baron',
        steps: [
            fight(step('baron_inn', 'baron', 0x05, 'Look in at the inn in Baron', 'The Devil’s Road in Mysidia, the hut on the right, leads straight there. Talk to the man in the inn.'),
                ['Two guards, then the monk', 'Heal, keep everybody standing, and let Cecil do the hitting: in time that brings the monk to his senses.']),
            fight(step('waterway', 'castle-baron', 0x09, 'Get into the castle by water', 'BaronKey opens the locked house on the west side of the town. A waterway runs from it under the castle’s wall. BaronKey opens the weapon shop too, with better things for Cecil. There is a save point near the end of the waterway.'),
                ['Baigan', 'He answers a spell with a wall that throws the next ones back, so use weapons on him. Beat both arms first: with him gone they blow up.']),
            fight(step('throne', 'castle-baron', 0x06, 'Go to the throne', 'Rest and save first: go back to the save point if you need to. Then straight on, up to the king.'),
                ['Cagnazzo', 'He gathers water about him before his great wave. Lightning makes him lose it. Ice hurts him most the rest of the time.']),
        ],
    },
    {
        id: 'troia',
        title: 'The Crystal of Earth',
        steps: [
            loose('troia', 'troia-castle', 0x24, 'Go to Troia Castle', 'Fly far to the northwest. Hear the eight clerics on the upper floor, then look into the sickroom: the door in the west wing.'),
            fight(step('magnetic', 'magnetic-cavern', 0x23, 'Win back the Crystal from the cavern', 'No airship lands there. Fly to the Chocobo Village north of Troia, catch a black chocobo, and ride it to the island in the northeast. Take off everything made of metal before you go in, or you can hardly move in a fight. Talk to the one at the bottom a second time after the first fight.'),
                ['Dark Elf', 'The first fight can’t be won. After it, put your swords and armor back on. When he takes his other shape, heal first, then use Cecil’s holy sword.']),
            step('clerics', 'troia-castle', 0x31, 'Show the Crystal to the clerics', 'Go back to the upper floor of the castle in Troia. The storeroom there is open to you now.'),
            step('airship', 'overworld', 0x26, 'Go aboard your airship', 'Buy what you need in Troia first, and rest. You won’t be back for a while.'),
        ],
    },
    {
        id: 'zot',
        title: 'The tower in the sky',
        steps: [
            fight(step('sisters', 'zot', 0x2a, 'Climb the tower', 'Open every chest as you go: nobody comes here twice. There is one save point.'),
                ['The three sisters', 'The big one brings the others back, so beat her first. She may stand behind a wall that throws spells back: use weapons on her.']),
            step('meeting', 'zot', 0x2f, 'Meet the one who called you', 'He is one floor up. Take back what Tellah wears, if it is something you want to keep.'),
            loose('zot_doors', 'zot', 0x0c, 'Go to Rosa', 'Talk to who lies there, then go through the doors.'),
            fight(step('zot_out', 'zot', 0x2b, 'Get out', 'Give the two who joined their gear before you go on.'),
                ['Valvalis', 'When she spins into a whirlwind she answers every blow. Kain’s Jump brings her out of it. Hit her with everything while she stands still.']),
        ],
    },
    {
        id: 'below',
        title: 'Below the mountain',
        steps: [
            step('well', 'agart', [0x30, 0x32, 0x07], 'Go to the well in Agart', 'Agart is a village far to the south, on an island with a mountain. Look into its well, and choose the Magma.'),
            step('way_down', 'overworld', [0x32, 0x07], 'Fly down the hole', 'It is in the middle of the mountain by Agart.'),
            fight(step('dwarves', 'dwarven-castle', 0x07, 'Talk to King Giott', 'Rest at the castle’s inn, and save outside. The king is on the first floor, straight on. Two fights follow, with a talk between them.'),
                ['The dolls', 'When only one kind of doll is left, they join into a big one. Wear them all down evenly, then finish them together.'], ['Golbez', 'It looks lost at first: hold on. When you can act again, raise somebody each turn, heal, and use fire: it hurts him.']),
            fight(step('lugae', 'babil-below', 0x33, 'Go up the tower in the northwest', 'Leave the castle by the way out at its bottom. The tower is to the northwest. Go all the way to the top, and open the chests: Ice arms and armor are behind four of them, each with a fight.'),
                ['Dr. Lugae and Balnab', 'The big one blows up when it is left alone, so finish both close together.'], ['Lugaborg', 'He answers each blow with gas. Heal early, and finish him with your strongest.']),
            step('cannons', 'babil-below', 0x19, 'Stop the cannons', 'TowerKey opens the locked door on 5F, on the way back down.'),
            step('tower_out', 'babil-below', 0x0a, 'Leave the tower', 'Go down to the ground floor and out.'),
        ],
    },
    {
        id: 'eblan',
        title: 'The other end of the tower',
        steps: [
            step('hook', 'castle-baron', 0x36, 'Have the airship fitted out', 'Talk to Cid’s men in the yard of Castle Baron.'),
            step('cave_eblan', 'cave-eblan', 0x34, 'Go through Cave Eblan', 'Pick up the hovercraft with your airship, set it down by the empty castle in the southwest, and ride to the cave west of it. The empty castle has many chests worth opening first. There is an inn in the cave.'),
            fight(loose('babil_up', 'babil', 0x53, 'Go into the tower from this side', 'Edge finds the way through the wall. Go down, and give everybody something against fire.'),
                ['Two who are not themselves', 'You can’t beat them. Heal, and wait until they speak.']),
            fight(step('rubicant', 'babil', 0x37, 'Avenge them', 'You are healed first. It begins at once.'),
                ['Rubicant', 'Never use fire: it heals him. Ice hurts him badly while his cloak is open, and heals him while he is wrapped in it. He answers blows with fire, so wear what guards against it.']),
            step('falcon', 'babil-underworld', 0x38, 'Look for a way out', 'Go up to the Crystals, then on from where that takes you.'),
        ],
    },
    {
        id: 'sealed',
        title: 'The last Crystal',
        steps: [
            step('necklace', 'dwarven-castle', 0x3a, 'Tell King Giott how it went', 'He is on his throne, and he has something for you.'),
            step('falcon_fit', 'dwarven-castle', 0x39, 'Look in at the castle’s sickroom', 'It is in the west wing of the Dwarven Castle. After this your airship can cross lava, and that opens the whole of this world: Missions has what is out there.'),
            step('sealed_door', 'sealed-cave', 0x3c, 'Open the Sealed Cave', 'It is southwest of the Dwarven Castle. Choose the Necklace at the door.'),
            step('sealed_crystal', 'sealed-cave', 0x40, 'Fetch the Crystal', 'Many doors here are beasts: each one is a hard fight, and opens only after it. One look from a door can cut a person down, so be quick. There are two save points.'),
            fight(loose('sealed_wall', 'sealed-cave', 0x41, 'Go back up', 'Rest first. This fight comes as soon as you leave the Crystal’s room.'),
                ['The wall', 'It comes a step nearer each turn, and then it crushes you one by one. Use your strongest from the first turn, and make everybody fast.']),
            step('sealed_out', 'sealed-cave', 0x3b, 'Leave the cave', 'Before you walk out, be sure you are done with the Tower of Babil under the ground: its doors stay shut from then on.'),
            step('drill', 'dwarven-castle', 0x3d, 'Report to King Giott', 'He knows an old tale, and somebody there can take you back up.'),
        ],
    },
    {
        id: 'moon',
        title: 'An old tale',
        steps: [
            step('whale', 'mysidia', 0x43, 'Go back to Mysidia', 'Fly your airship at the place where the hole was, then on to the village.'),
            step('moon', 'crystal-palace', 0x47, 'Fly to the moon', 'Go aboard, and use the big crystal inside. On the moon, look for the palace, and walk to it through the caves. The two lights inside heal you.'),
            fight(step('giant', 'giant', 0x49, 'Go back to the blue planet', 'Use the big crystal in your ship. Rest in its beds first. Open every chest, for nobody comes here twice.'),
                ['The four together', 'They come one after another, and each has the weakness you know from before.']),
            fight(step('core', 'giant', 0x48, 'Destroy the core', 'Rest and save at the save point just before it.'),
                ['The CPU and its two helpers', 'The one that heals it goes first. Leave the other alone until the CPU itself is gone: once both are, it makes new ones. It throws spells back.']),
            fight(step('last', 'lunar-core', 0x56, 'Go down into the moon', 'The way is behind the Crystal Palace’s upper room. Do everything else you want to first: Missions lists it. The best armor and weapons of the game lie on the way down, most of them guarded. There are two save points, the last one on B7.'),
                ['The first fight', 'It is short. Heal more than you strike.'], ['The last one', 'Use the Crystal with Cecil first, or nothing hurts it. Then let one heal everybody each turn, and strike with weapons and calls. It answers strong spells.']),
        ],
    },
];

export const FFIV_STEPS: readonly FfivStep[] = FFIV_STORY.flatMap(chapter => chapter.steps);

const overs = new Map<string, Condition>();
/** What says a step is over: one object for each, however often it is used. */
export function ffivStepOver(one: FfivStep): Condition {
    const next = one.orNext ? FFIV_STEPS[FFIV_STEPS.indexOf(one) + 1] : undefined;
    const over = overs.get(one.id) ?? ffivAnyOf([...one.marks, ...(next?.marks ?? [])]);
    overs.set(one.id, over);
    return over;
}

/** Places the story's steps don't go to, by marks that are set in them. */
const ALSO_REACHED: Readonly<Record<string, readonly number[]>> = {
    'cave-of-summons': [0x3f], 'land-of-summons': [0x44], 'sylvan-cave': [0x1a], 'adamant-grotto': [0x4a], kokkol: [0x4b], 'cave-bahamut': [0x51, 0x46],
    /* a name that is part of another's, from when that one is told: the app holds back any text with an unreached name in it */
    mist: [0x04], troia: [0x06], babil: [0x07], 'babil-below': [0x07], 'lunar-path-west': [0x47], 'lunar-path-east': [0x47],
};
/** Told from the start: the World Maps and the Chocobo Forests share one name each, which would wait for the last of them. */
const isToldAtOnce = (id: string): boolean => FFIV_WORLDS.some(w => w.id === id) || id === 'baron' || id.startsWith('chocobo-forest-');
/** What the save says of a place having been reached, or of its name being told. */
export function ffivReachedWhen(id: string): { reachedWhen?: Condition } {
    if (isToldAtOnce(id)) return { reachedWhen: FFIV_SAFE_TO_NAME };
    const marks = [...new Set([...FFIV_STEPS.filter(s => s.at === id).flatMap(s => s.marks), ...(ALSO_REACHED[id] ?? [])])];
    return marks.length === 0 ? {} : { reachedWhen: ffivAnyOf(marks) };
}

/** The app marks the way into a place only for a step that names a pin, though that pin is on a World Map. */
function wayInOf({ id, at }: FfivStep): { pinId?: string } {
    const pinId = id === 'way_down' ? id : findFfivWayIn(at)?.pinId;
    return pinId === undefined ? {} : { pinId };
}

/** A step and its chapter are told once the step before is over; the first is open from the start. */
export function ffivToldFrom(one: FfivStep | undefined): { revealWhen?: Condition } {
    const last = one && FFIV_STEPS[FFIV_STEPS.indexOf(one) - 1];
    return last ? { revealWhen: ffivStepOver(last) } : {};
}

export const FFIV_WALKTHROUGH: Walkthrough = {
    chapters: FFIV_STORY.map(({ id, title, steps }) => ({
        id: `story_${id}`,
        title,
        ...ffivToldFrom(steps[0]),
        steps: steps.map(one => ({ id: `step_${one.id}`, title: one.title, text: one.text, locationId: one.at, ...wayInOf(one), ...ffivToldFrom(one), done: ffivStepOver(one) })),
    })),
};
