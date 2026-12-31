/** Each boss: a nudge that is always there, and how he is beaten behind it. */
export interface Spyro2Fight {
    readonly nudge: string;
    readonly how: readonly string[];
}
export const SPYRO2_FIGHTS: Readonly<Record<string, Spyro2Fight>> = {
    crushs_dungeon: { nudge: 'He is open just after he attacks.', how: ['Keep away while he attacks and while his shield is up. As it goes down, run up and flame him.', 'In a rage he hits the floor, and the roof comes down on him.', 'Later he chases you. Hold a charge and you are faster. Then the same again.'] },
    gulps_overlook: { nudge: 'Your flame alone won’t do it. Look up.', how: ['Birds drop barrels, bombs and rockets. Charge a barrel into him, flame a bomb at him, or pick a rocket up and spit it.', 'Be quick: he eats what lies about, and then it is his to use.', 'Keep moving, and round the edge when he runs at you.'] },
    riptos_arena: {
        nudge: 'Help falls from the sky. Take it before he does.',
        how: ['Orbs are dropped to you. Pick up three, and you have a power for a short while; the colour of the last one says which. Use it on him.', 'He takes them too, so stay near where they fall.', 'He comes back twice. The second time it is the same again. The third time you fly: stay close behind him and keep firing.'],
    },
};
