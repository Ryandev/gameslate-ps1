import { actorLabelToSlug, guard, type ActorFacts, type ActorNotesReference, type AssetOutput, type Condition } from '@mabelguide/sdk';
import { spyro1LevelsOf } from './figures.js';
import type { Spyro1Held } from './lists.js';
import { SPYRO1_FIGHTS } from './notes/fights.js';
import { SPYRO1_FOES } from './notes/foes.js';
import { SPYRO1_BOSS_KINDS, SPYRO1_MENUS_ID, SPYRO1_WORLDS, spyro1BossKey, spyro1Home, spyro1Place, spyro1Visited, type Spyro1Level } from './places.js';

/*
 * The list of enemies in Reference, and what tapping one on the Map says: its picture and how to beat it. The words are ours, filed under the name on
 * its mark, as the picture is; where each one is comes from the player's disc. The game keeps no note of who was met, so one is named once a level with it has been entered,
 * and nobody is ticked. Its card names the level it is in; of one in several it says so without
 * their names, for he may not have been to them all, and a card's words are the same whatever he has done.
 */
export const SPYRO1_FOES_ASSET = 'enemies';
export const SPYRO1_FOES_FILE = `notes/${SPYRO1_FOES_ASSET}.json`;
const FILTER = { world: 'world', kind: 'kind' } as const;
const BOSS = 'boss';
/** The title reads no save, and the app names an enemy it can't judge. */
const NOT_ON_THE_TITLE: Condition = { not: { at: SPYRO1_MENUS_ID } };
const been = (level: Spyro1Level): Condition => ({ flag: spyro1Visited(level) });

export const SPYRO1_FOES_REFERENCE: ActorNotesReference = {
    id: 'enemies',
    title: 'Enemies',
    intro: 'How each one is beaten. The game gives them no names, so these are ours. One is here once you have been in a level with it.',
    filters: [
        {
            id: FILTER.world,
            label: 'World',
            startsOnHere: true,
            choices: SPYRO1_WORLDS.flatMap(([home, ...levels]) => (home ? [{ id: home.id, label: home.name, locationIds: [home.id, ...levels.map(l => l.id)], revealWhen: been(home) }] : [])),
        },
        { id: FILTER.kind, label: 'Kind', choices: [{ id: BOSS, label: 'Bosses' }] },
    ],
};

const idsOf = (places: readonly Spyro1Level[]): string[] => [...new Set(places.map(({ id }) => id))];
const homesOf = (levels: readonly Spyro1Level[]): Spyro1Level[] => levels.flatMap(({ number }) => spyro1Home(number) ?? []);
/** Nobody is in the levels of two worlds, and he has been to the home of any level he was in. */
function whereOf(levels: readonly Spyro1Level[]): string | undefined {
    const [[only, ...others], [home, ...rest]] = [levels, idsOf(homesOf(levels)).map(spyro1Place)];
    if (!only || !home) return undefined;
    guard(rest.length === 0, 'an enemy is in the levels of two worlds');
    if (others.length === 0) return only.name;
    return levels.includes(home) ? `${home.name}, and more of its levels` : `More than one level of ${home.name}`;
}
function factsOf(key: string, { name, tip, levels }: { readonly name: string; readonly tip: string; readonly levels: readonly Spyro1Level[] }, filters: ActorFacts['filters'] = {}): [string, ActorFacts] {
    const where = whereOf(levels);
    return [key, { name, tip, picture: key, ...(where ? { where: [where] } : {}), namedWhen: { all: [NOT_ON_THE_TITLE, { any: levels.map(been) }] }, filters: { [FILTER.world]: idsOf(homesOf(levels)), ...filters } }];
}

export function spyro1FoeFacts(held: readonly Spyro1Held[]): Record<string, ActorFacts> {
    const foes = [...SPYRO1_FOES].map(([kind, foe]) => factsOf(actorLabelToSlug(foe.name), { ...foe, levels: spyro1LevelsOf(kind, held) }));
    const bosses = [...SPYRO1_BOSS_KINDS.keys()].flatMap(id => {
        const [level, fight] = [spyro1Place(id), SPYRO1_FIGHTS[id]];
        return level && fight ? [factsOf(spyro1BossKey(level), { name: level.name, tip: [fight.nudge, ...fight.how].join(' '), levels: [level] }, { [FILTER.kind]: [BOSS] })] : [];
    });
    return Object.fromEntries([...foes, ...bosses]);
}
export const spyro1FoeCards = (held: readonly Spyro1Held[]): AssetOutput[] => [{ kind: 'notes', id: SPYRO1_FOES_ASSET, json: JSON.stringify({ actors: spyro1FoeFacts(held) }) }];
