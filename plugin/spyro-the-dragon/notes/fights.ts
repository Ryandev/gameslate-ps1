import type { Spyro1Hit } from './foes.js';

/** Each boss: what to know first, and how he is beaten. What hurts him, and how often, is the game's own code. */
export interface Spyro1Fight {
    readonly nudge: string;
    readonly hit: Spyro1Hit;
    readonly how: readonly string[];
}
export const SPYRO1_FIGHTS: Readonly<Record<string, Spyro1Fight>> = {
    toasty: { nudge: 'His dogs are the danger.', hit: 'flame', how: ['Beat the dogs first, one at a time. Each takes more than one flame, so step back between.', 'Then flame him. He moves on, and there are more dogs at each place.'] },
    doctor_shemp: { nudge: 'His armour covers only his front.', hit: 'flame', how: ['Go close so that he swings his stick, and get out of its way.', 'As he turns his back, flame it. After each hit he moves to the next place. The third ends it.'] },
    blowhard: { nudge: 'Get close.', hit: 'flame', how: ['Flame him, and he flies on to the next place. A charge does nothing to him.', 'The third hit ends it. Watch your step between the first and the second: the ground there moves.'] },
    metalhead: { nudge: 'He doesn’t fight on his own power.', hit: 'other', how: ['Charge the poles round him. They hurt while lightning runs through them, so wait for green.', 'When all of a room’s are gone he runs to the next one. Do the same there.'] },
    jacques: { nudge: 'He keeps his distance.', hit: 'flame', how: ['Follow him from place to place and flame him each time you get near.', 'Jump with care: more is lost here to a fall than to his boxes.'] },
    gnasty_gnorc: { nudge: 'He is out of reach until two doors are open.', hit: 'flame', how: ['Catch the thief for the first key, and the one behind its door for the second: flame or charge them.', 'Then he runs. Follow him round, cut the corners, and flame him where he stops for breath.', 'Inside, the floor draws back into the wall. Jump from piece to piece without a stop, and flame him once more.'] },
};
