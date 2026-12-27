import { SOTN_ENEMY_TIPS } from './enemy-tips.js';

/*
 * How to fight both castles' bosses and the ordinary enemies that give the most trouble (SOTN-71,
 * SOTN-76), shown as the Tip on each one's Enemy List card and, where the list has one entry of its
 * name, its live dot's: what it does, how to avoid it, when to strike. Every other enemy of the list has one
 * line in `enemy-tips.ts` (SOTN-147). Our own words, each fact in three
 * guides or in sotn-decomp, and in our own order: what the fight's code decides on (how far off you are, a
 * wall behind it) leads, never a guide's points one by one. The card already gives HP, weaknesses and drops from the player's disc,
 * so no number or element is written here. A card shows its Tip whatever the spoiler level, so a
 * Tip names no place, relic or turn of the story still ahead.
 */

export interface SotnTactic {
    /** its row in `g_EnemyDefs`, and the name the row gives, which the disc-gated test checks */
    readonly enemyId: number;
    readonly name: string;
    readonly tip: string;
}

const SOTN_LONG_TACTICS: readonly SotnTactic[] = [
    {
        enemyId: 169,
        name: 'Dracula',
        tip: 'He teleports in, casts and is gone. Jump and strike his head as he appears; the small fireballs can be whipped out of the air. As a beast he can be hit anywhere: run under him when he leaps at you, but not when he springs straight up, since shots rain down below him. Hit him as he lands, and get clear when his mouth glows.',
    },
    {
        enemyId: 243,
        name: 'Slogra',
        tip: 'Deal with him before Gaibon. Whenever Gaibon lifts him, move out from under them, because he comes down with the spear leading, and punish the landing. Late in the fight he loses the spear and stretches out his beak at you instead: step back, then strike while it’s out.',
    },
    {
        enemyId: 254,
        name: 'Gaibon',
        tip: 'Wait for him to land; that’s your chance. Crouch right up against him, where his flames go over your head, and keep striking. Until then he shoots fireballs from the air, and a shield stops them. When his skin goes red he shoots faster, so be patient and only go in on a landing.',
    },
    {
        enemyId: 253,
        name: 'Doppleganger10',
        tip: 'Right up against him he mostly swings his sword; from a few steps off he throws knives. So stay close, shield raised, and cut back after each swing. With a wall at his back he turns into a bat and charges out. A Stopwatch stops him altogether.',
    },
    {
        enemyId: 300,
        name: 'Hippogryph',
        tip: 'Stay close once it lands: it breathes fire, which goes over you if you crouch against it, so cut away. From far off it charges across the room instead. The eggs it leaves hatch within seconds, so smash them first. While it flies, don’t stand beneath it.',
    },
    {
        enemyId: 203,
        name: 'Minotaurus',
        tip: 'With the axe out of his hand he hits twice as hard: he runs up to you, then punches straight up. Get past him and cut him while he waits for it back. An axe held low means he and the Werewolf will charge, so jump. He leans back to spit poison, but only ahead of him.',
    },
    {
        enemyId: 206,
        name: 'Werewolf',
        tip: 'He spins at you, or has the Minotaur throw him to the ceiling and dives from there. Jump the spin, and be well away from where he comes down: the blow bursts into flame. He has less health than his partner, so he is the easier one to drop first.',
    },
    {
        enemyId: 23,
        name: 'Lesser Demon',
        tip: 'His blue bolts fly straight: duck or jump them. When he rises to summon a monster, the light round him guards him; strike as it fades, then kill what he called. Left alone he only calls more, so stay on him.',
    },
    {
        enemyId: 280,
        name: 'Karasuman',
        tip: 'Hit him with a jump as he hovers or comes down: only then does a blow knock him back, and a quick run of them pins him to a wall. Once an attack has begun, nothing stops it. He sends his crows out ahead of him, so stand right below him.',
    },
    {
        enemyId: 50,
        name: 'Olrox',
        tip: 'If you have Mist, it’s your best friend here: it takes you past him when you’re cornered and through his fireballs, which a shield also stops. Crouch when his arms cross, since a slash follows, and keep off any glowing red floor. Your sword clears his bats and skulls. Once he’s a green beast, aim for the head from a jump, or stay crouched and go for the feet.',
    },
    {
        enemyId: 342,
        name: 'Succubus',
        tip: 'She keeps to the air, so jump and strike whenever she’s in reach. When she spreads her wings, get right beneath her: the spikes shoot out past you. When she splits into copies, hit them quickly; the real one ends it.',
    },
    {
        enemyId: 294,
        name: 'Scylla wyrm',
        tip: 'Go to the left corner and stay there: its bite falls just short. Its neck can be cut as well as its head, so save your swings for when it leans in or pulls away.',
    },
    {
        enemyId: 287,
        name: 'Scylla',
        tip: 'Kill the serpents first, from as far back as you can; they guard her. Break the bubbles before they turn into flying skulls. With them gone, stand right below her and jump to cut at her and at the wolves round her waist. When the wolves howl, rocks fall in front of her: back well away until they stop.',
    },
    {
        enemyId: 363,
        name: 'Cerberos',
        tip: 'The floor is safer than the ledges, where it sprays a slanting stream of fire up at you. Crouch beside it and cut: its fireballs go over you. Driven into a corner it jumps over you, so get out from under it and turn round.',
    },
    {
        enemyId: 295,
        name: 'Granfaloon',
        tip: 'Pick the middle of its shell and leave the rest alone: the core is behind it. Each outer piece you break lets out a tentacle, and once more than two pieces are gone they fire beams: keep moving, or turn to Mist if you have it. Clear the fallen bodies before you jump: some get up and come for you.',
    },
    {
        enemyId: 307,
        name: 'Richter Belmont',
        tip: 'Let him come at you and jump clear over his head; don’t get backed into a corner. Read the walkthrough’s step for this fight before you go in.',
    },
    {
        enemyId: 273,
        name: 'Darkwing Bat',
        tip: 'He’s small and never still, so let him come to you and strike as he glides past. When he beats his wings the wind lifts you and throws you back, and when he dives he tries to wrap himself round you: stay crouched and neither can take hold. When he flies low and drills across the room, get out of his path.',
    },
    {
        enemyId: 366,
        name: 'Medusa',
        tip: 'Her shield stops anything aimed high, so stay crouched and keep cutting below it: up close her sword swings over your head. Her gaze is a beam that turns you to stone: jump it, and hit her on the way down. If you’re caught, tap the directions until you break out. If you have the Mirror Cuirass, wear it: you can’t be turned to stone at all.',
    },
    {
        enemyId: 267,
        name: 'Akmodan II',
        tip: 'Stay a sword’s length away and let him come: he’s slow, but any closer and he grabs you and throws you. When his bandages fly out, crouch, and cut him then. A hit while he’s walking lets out a yellow cloud of poison: give it room.',
    },
    {
        enemyId: 370,
        name: 'The Creature',
        tip: 'Step in close and he brings his hammer down: hop back as he lifts it. Stay away and he curls up and rolls from wall to wall: jump over him each time he passes. When he uncurls he stands still for a moment, and that’s your chance.',
    },
    {
        enemyId: 334,
        name: 'Fake Grant',
        tip: 'Fight him from beside, never from below, because his knives fall straight down from the ceiling. One good jumping hit knocks him to the floor, and there he can do little, unless he’s the last one left: then he throws knives level at you, so jump them or raise a shield.',
    },
    {
        enemyId: 337,
        name: 'Fake Sypha',
        tip: 'Go for this one first: while the other two stand, all Sypha casts is a cloud that turns you to stone, and it falls to the floor, so don’t stand underneath. Left until last, Sypha throws fire and lightning too and calls more enemies into the room. Keep back while a spell comes out, then strike right after it.',
    },
    {
        enemyId: 328,
        name: 'Fake Trevor',
        tip: 'His whip outreaches your sword, and he has crosses and knives to throw as well. He likes you a few steps off: crouch right beside him, or stay across the room. While the other two are up, a leap over his head with a downward strike is a safe way to land a hit; later he jumps to whip you out of the air.',
    },
    {
        enemyId: 324,
        name: 'Beezelbub',
        tip: 'He hangs in the air and can’t follow you. Cut his legs and arms away first, since the maggots that fall from them poison you, then go for the body from the ledges. Flies circle him, then dive straight at you: keep moving and cut them down. The fewer limbs he has, the more flies he sends.',
    },
    {
        enemyId: 356,
        name: 'Death',
        tip: 'Your sword breaks the small sickles but not the two dark spheres he calls up. They creep after you, so keep ahead of them until he calls them back. When he changes shape he throws his big sickle from a distance, and it flies back to him. Up close he drops and swings it instead, so stay low and near him, and hit him between swings.',
    },
    {
        enemyId: 372,
        name: 'Doppleganger40',
        tip: 'Close in, he cuts once, hops back and throws stones that bounce round the room: follow him as he hops. Crouch near him and he leaps at you: raise your shield, then strike as he lands. Some of his hits poison you or turn you to stone. With a wall at his back he charges out as a bat, so leave him room.',
    },
    {
        enemyId: 198,
        name: 'Galamoth',
        tip: 'A giant with a very long life. From a distance nearly all he does is lightning: bolts from his staff, and balls of it that shoot at you, then slow and die. Fly up to the ledge behind his head and hit that, or work at his legs, but close in he stamps, so step back as a foot comes up.',
    },
    {
        enemyId: 351,
        name: 'Shaft',
        tip: 'Attack straight after he does: that’s when nothing guards him. Until then, if you have Mist, it carries you safely through his spheres, whether they breathe fire, bounce around or link up with lightning. Stay near him, since from across the room you’ll only meet more of them.',
    },
    {
        enemyId: 379,
        name: 'Dracula',
        tip: 'His attacks come in the same order every time. The claw nearest you twitches before it swipes: jump it. Next he calls a monster, which can’t hurt you, and crushes it: don’t be between the claws. He drifts back out of reach and fires at where you stand, so walk on. His heads strike in turn, then make a triangle: turn to Mist until it’s over, if you have it. Strike whenever he’s near.',
    },
    {
        enemyId: 303,
        name: 'Medusa Head',
        tip: 'They cross the room bobbing up and down, and new ones never stop coming. Don’t stand and fight: strike or duck the ones in your way and keep moving, above all where a hit would knock you off a ledge.',
    },
    {
        enemyId: 304,
        name: 'Medusa Head',
        tip: 'They bob up and down like the others, but a touch turns you to stone. Tap the directions to break free. More keep coming, so cut down those in your path and move on.',
    },
    {
        enemyId: 70,
        name: 'Blood Skeleton',
        tip: 'It never stays down. A hit makes it fall to pieces, and a little later it puts itself together again. Knock it down and be past it before it does.',
    },
    {
        enemyId: 384,
        name: 'Stone Skull',
        tip: 'Your sword won’t break it, so don’t try. It only drifts up and down on one spot: watch it for a moment, then slip past above or below.',
    },
    {
        enemyId: 113,
        name: 'Tombstone',
        tip: 'It stands still until you come close, then shakes and leaps at you, and its touch curses you. Walk up, step back as it shakes, and strike when it lands.',
    },
    {
        enemyId: 284,
        name: 'Imp',
        tip: 'It latches on and makes you swing your sword at nothing. Tap different directions, quickly, to shake it off. Hit it as it flies in and it never gets hold of you.',
    },
    {
        enemyId: 221,
        name: 'Salem Witch',
        tip: 'She circles in the air and takes turns between a curse, cast level with you, and a burst of three bolts. She has to slow down to cast: move as she does, then strike.',
    },
    {
        enemyId: 225,
        name: 'Gremlin',
        tip: 'It leaves little flames hanging in the air where it has flown, so watch where you step. A shield or a swing puts them out. Come at it from the side.',
    },
    {
        enemyId: 31,
        name: 'Gorgon',
        tip: 'Its body shrugs off most weapons; the head is what you want. It’s slow, but its breath turns you to stone, so step out of the cloud and go back to the head once it clears.',
    },
    {
        enemyId: 85,
        name: 'Stone Rose',
        tip: 'What it shoots turns you to stone. Keep out of its line of fire, and cut at it between one shot and the next.',
    },
    {
        enemyId: 161,
        name: 'Venus Weed',
        tip: 'It looks like a small weed until you come near, then grows. Back off while its vines are up; when they sink, go in and strike the flower.',
    },
    {
        enemyId: 392,
        name: 'Blue Venus Weed',
        tip: 'Like its red cousin it hides as a small weed until you’re close. Back off while the vines are up and strike the flower when they sink. If the passage is tight, float by as Mist instead, if you have it.',
    },
    {
        enemyId: 9,
        name: 'Sword Lord',
        tip: 'Killing the knight isn’t always the end of it: his sword may fly up and fight on by itself. Keep your guard up after he falls, and cut the sword down too.',
    },
    {
        enemyId: 14,
        name: 'Flying Zombie',
        tip: 'Aim high: hit the top half and only the slow legs are left. Hit the legs first and the top half breaks off and flies at you.',
    },
    {
        enemyId: 77,
        name: 'Discus Lord',
        tip: 'From afar he throws his disc on its chain, and close up he swings it; jump above him and he strikes upward. Jump the throw, then get to him before the disc is back in his hand.',
    },
    {
        enemyId: 71,
        name: 'Hellfire Beast',
        tip: 'Close up he slides at you with a punch. From further off he either sends lightning straight across, which you can duck, or raises a pillar of fire where you stand, so step aside when the floor lights up at your feet.',
    },
    {
        enemyId: 236,
        name: 'Malachi',
        tip: 'It sends out a big green ball that drifts slowly across: walk under one cast from the air, and jump high over one cast from the ground. Once it’s badly hurt it gives up flying and hops at you, then swipes if it lands close, and the swipe poisons you: hit it as it lands and back off.',
    },
];

export const SOTN_TACTICS: readonly SotnTactic[] = [...SOTN_LONG_TACTICS, ...SOTN_ENEMY_TIPS];

const byEnemy = new Map(SOTN_TACTICS.map(t => [t.enemyId, t.tip]));

/** How to fight the enemy of `g_EnemyDefs` row `enemyId`, when we say. */
export const sotnTactic = (enemyId: number): string | undefined => byEnemy.get(enemyId);
