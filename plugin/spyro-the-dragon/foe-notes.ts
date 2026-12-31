import { actorLabelToSlug, type ActorFacts, type AssetOutput } from '@mabelguide/sdk';
import { SPYRO1_FIGHTS } from './notes/fights.js';
import { SPYRO1_FOES } from './notes/foes.js';
import { SPYRO1_PLACES, spyro1Visited } from './places.js';

/* What tapping an enemy or a boss on the Map says: how to beat it. All of it is ours, and is filed under the name on its pin. */
export const SPYRO1_FOES_ASSET = 'enemies';
export const SPYRO1_FOES_FILE = `notes/${SPYRO1_FOES_ASSET}.json`;

export function spyro1FoeFacts(): Record<string, ActorFacts> {
    const foes = [...SPYRO1_FOES.values()].map(({ name, tip }): [string, ActorFacts] => [actorLabelToSlug(name), { name, tip }]);
    const bosses = SPYRO1_PLACES.flatMap((level): [string, ActorFacts][] => {
        const fight = SPYRO1_FIGHTS[level.id];
        return fight ? [[actorLabelToSlug(level.name), { name: level.name, seenWhen: { flag: spyro1Visited(level) }, tip: [fight.nudge, ...fight.how].join(' ') }]] : [];
    });
    return Object.fromEntries([...foes, ...bosses]);
}
export const spyro1FoeCards = (): AssetOutput[] => [{ kind: 'notes', id: SPYRO1_FOES_ASSET, json: JSON.stringify({ actors: spyro1FoeFacts() }) }];
