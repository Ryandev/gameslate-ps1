/*
 * How to fight the castle's bosses (SOTN-71), shown as the Tip on each one's Enemy List card and
 * its live dot's: what it does, how to avoid it, when to strike. Our own words, each fact in three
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
];

const byEnemy = new Map(SOTN_TACTICS.map(t => [t.enemyId, t.tip]));

/** How to fight the enemy of `g_EnemyDefs` row `enemyId`, when we say. */
export const sotnTactic = (enemyId: number): string | undefined => byEnemy.get(enemyId);
