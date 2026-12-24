/*
 * How to fight both castles' bosses and the ordinary enemies that give the most trouble (SOTN-71,
 * SOTN-76), shown as the Tip on each one's Enemy List card and, where the list has one entry of its
 * name, its live dot's: what it does, how to avoid it, when to strike. Our own words, each fact in three
 * guides or in sotn-decomp. The card already gives HP, weaknesses and drops from the player's disc,
 * so no number or element is written here. A card shows its Tip whatever the spoiler level, so a
 * Tip names no place, relic or turn of the story still ahead.
 */

export interface SotnTactic {
    /** its row in `g_EnemyDefs`, and the name the row gives, which the disc-gated test checks */
    readonly enemyId: number;
    readonly name: string;
    readonly tip: string;
}

export const SOTN_TACTICS: readonly SotnTactic[] = [
    {
        enemyId: 169,
        name: 'Dracula',
        tip: 'He teleports in, casts and is gone. Jump and strike his head as he appears; the small fireballs can be whipped out of the air. As a beast he can be hit anywhere: run under him when he leaps, hit him as he lands, and get clear when his mouth glows.',
    },
    {
        enemyId: 243,
        name: 'Slogra',
        tip: 'Hit him on the ground and Gaibon carries him up, then drops him on you spear first. Step aside, strike as he lands, and repeat. Hurt enough, he loses the spear and lunges with his beak instead. Finish him before Gaibon.',
    },
    {
        enemyId: 254,
        name: 'Gaibon',
        tip: 'He flies out of reach, spitting fireballs your shield can stop. When he lands to breathe fire, get in close, crouch under it and cut at his belly. Once he turns red his shots come faster and bigger, so back off until he lands again.',
    },
    {
        enemyId: 253,
        name: 'Doppleganger10',
        tip: 'He fights as you do: sword, thrown knives, and a charge as a bat. Close in behind your shield, crouch and strike as he lands or just after he throws. A Stopwatch freezes him while you hit him.',
    },
    {
        enemyId: 300,
        name: 'Hippogryph',
        tip: 'Keep out from under it: it hurts by landing on you. When it lands and rears up to breathe fire, crouch right against it; the flames pass over you, so keep striking. Break its eggs before they hatch.',
    },
    {
        enemyId: 203,
        name: 'Minotaurus',
        tip: 'Watch the axe. Pointed down, he and the Werewolf are about to charge: jump them. Thrown away, a rising punch comes next: jump over him and hit him as he drops. When he leans back he’s about to spit poison, so stay out of its reach.',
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
        tip: 'Every hit knocks him back. Follow, pin him against a wall and keep jumping and striking; he hardly gets to attack. If he does break away and rises to let his crows go, stand right beneath him.',
    },
    {
        enemyId: 50,
        name: 'Olrox',
        tip: 'Cut down the bats and skulls he sends, leave any spot on the floor that glows red, and crouch when he crosses his arms to slash. As a green beast, jump at his head or crouch and cut at his feet. Shield or Mist against his fireballs, and Mist through him if he corners you.',
    },
    {
        enemyId: 342,
        name: 'Succubus',
        tip: 'She keeps to the air, so jump and strike whenever she’s in reach. When she spreads her wings, get right beneath her: the spikes shoot out past you. When she splits into copies, hit them quickly; the real one ends it.',
    },
    {
        enemyId: 294,
        name: 'Scylla wyrm',
        tip: 'It strikes from the upper right. Stand in the left corner, where it can’t quite reach, and hit its head each time it comes close or draws back.',
    },
    {
        enemyId: 287,
        name: 'Scylla',
        tip: 'Kill the serpents first, from as far back as you can; they guard her. Break the bubbles before they turn into flying skulls. With them gone, stand right below her and jump to cut at her and at the wolves round her waist. When the wolves howl, rocks fall: shelter under the pillar nearest her.',
    },
    {
        enemyId: 363,
        name: 'Cerberos',
        tip: 'Stay close and crouch: its fireballs pass over your head while you cut at it. Up on a ledge you draw a slanting stream of fire, so drop back down. Cornered, it leaps over you; get out from under it and turn round.',
    },
    {
        enemyId: 295,
        name: 'Granfaloon',
        tip: 'Its shell is made of bodies that fall off and walk at you. Clear those, then jump and strike one part of the shell until it breaks and shows the core. Hit only the core from then on. Each broken part frees a tentacle that aims a beam: move, or turn to Mist.',
    },
    {
        enemyId: 307,
        name: 'Richter Belmont',
        tip: 'Let him come at you and jump clear over his head; don’t get backed into a corner. Beating him isn’t all there is to this fight: read the walkthrough’s throne room step first, and wear what it says.',
    },
    {
        enemyId: 273,
        name: 'Darkwing Bat',
        tip: 'He’s small and never still, so let him come to you and strike as he glides past. When he beats his wings the wind pushes you back; wait for it to drop. When he wraps himself up and spins at you, duck.',
    },
    {
        enemyId: 366,
        name: 'Medusa',
        tip: 'Her shield stops anything aimed high, so crouch and keep cutting below it. Her gaze is a beam that turns you to stone: jump it, and hit her on the way down. If you’re caught, tap the directions until you break out. The Mirror Cuirass takes most of the sting out of it.',
    },
    {
        enemyId: 267,
        name: 'Akmodan II',
        tip: 'He’s slow. Stand just inside your sword’s reach and keep swinging, and duck when his bandaged arms shoot out. Hit him and a yellow cloud of poison may puff out: get clear or jump it, then close in again.',
    },
    {
        enemyId: 370,
        name: 'The Creature',
        tip: 'Step in close and he brings his hammer down: hop back as he lifts it. Stay away and he curls up and rolls from wall to wall: jump over him each time he passes. When he uncurls he stands still for a moment, and that’s your chance.',
    },
    {
        enemyId: 334,
        name: 'Fake Grant',
        tip: 'He clings to the ceiling and throws knives straight down, so never stand under him. Jump up and hit him from the side, and he drops to the floor, where he’s easy to finish.',
    },
    {
        enemyId: 337,
        name: 'Fake Sypha',
        tip: 'Go for this one first: left alone, Sypha calls more enemies into the room. Sypha floats and casts fire, lightning and a cloud that turns you to stone; keep back while a spell comes out, then strike right after it.',
    },
    {
        enemyId: 328,
        name: 'Fake Trevor',
        tip: 'His whip reaches further than your sword and he throws crosses and knives. Stay well away, or go in close and duck. Jump over him and strike as you come down.',
    },
    {
        enemyId: 324,
        name: 'Beezelbub',
        tip: 'He hangs in the air and can’t follow you. Cut his legs and arms away first, since the maggots that fall from them poison you, then go for the body from the ledges. Flies circle you before they dive: keep moving and cut them down. The fewer limbs he has, the more flies he sends.',
    },
    {
        enemyId: 356,
        name: 'Death',
        tip: 'He sends a swarm of sickles; cut them out of the air. His dark spheres can’t be cut, but they’re slow and fade, so stay clear of those. In his second shape he throws a sickle that flies back to him: keep low and close beneath him, and strike whenever he isn’t swinging.',
    },
    {
        enemyId: 372,
        name: 'Doppleganger40',
        tip: 'He has your sword, your bat charge and stones that bounce round the room, and some of his attacks poison you or turn you to stone. Stay close behind your shield and strike as he comes down from a jump. Step back if you have him in a corner, or he’ll charge out through you.',
    },
    {
        enemyId: 198,
        name: 'Galamoth',
        tip: 'A giant with a very long life. Nearly all he does is lightning: bolts from his staff and slow balls of it. Fly up to the ledge behind his head and hit that, or stand just out of the staff’s reach and work at his legs.',
    },
    {
        enemyId: 351,
        name: 'Shaft',
        tip: 'He floats about inside a shield of his own, throwing out spheres that spit fire, bounce off the walls or join up with lightning. Turn to Mist until they’re gone, then go straight at him: he’s open once an attack is over. Don’t let him keep you at a distance.',
    },
    {
        enemyId: 379,
        name: 'Dracula',
        tip: 'He’s too big to miss, so it’s all about not being hit. Jump the claws when they twitch. When he draws back and fires, or his three heads make a triangle, turn to Mist until it’s over. Stay in Mist too when he calls a monster: his own claws crush it. Strike in between.',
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
        tip: 'It drops little flames as it flies, so don’t wait underneath. A shield or a swing puts them out. Come at it from the side.',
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
        tip: 'Like its red cousin it hides as a small weed until you’re close. Back off while the vines are up and strike the flower when they sink. If the passage is tight, float by as Mist instead.',
    },
    {
        enemyId: 9,
        name: 'Sword Lord',
        tip: 'Killing the knight isn’t the end of it: his sword flies up and fights on by itself. Keep your guard up after he falls, and cut the sword down too.',
    },
    {
        enemyId: 14,
        name: 'Flying Zombie',
        tip: 'It comes apart when you hit it: the top half flies at you while the legs walk on. Deal with the flying half first.',
    },
    {
        enemyId: 77,
        name: 'Discus Lord',
        tip: 'From afar he throws his disc on its chain, and close up he swings it; jump above him and he strikes upward. Jump the throw, then get to him before the disc is back in his hand.',
    },
    {
        enemyId: 71,
        name: 'Hellfire Beast',
        tip: 'Close up he slides at you with a punch. From further off he either sends lightning straight across, which you can duck, or raises a pillar of fire under your feet, so step aside as soon as he starts to cast.',
    },
    {
        enemyId: 236,
        name: 'Malachi',
        tip: 'It flings green shots that poison you. Don’t stay in line with it: jump them, close in and strike.',
    },
];

const byEnemy = new Map(SOTN_TACTICS.map(t => [t.enemyId, t.tip]));

/** How to fight the enemy of `g_EnemyDefs` row `enemyId`, when we say. */
export const sotnTactic = (enemyId: number): string | undefined => byEnemy.get(enemyId);
