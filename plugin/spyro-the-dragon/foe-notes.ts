import { actorLabelToSlug, type ActorFacts, type ActorNotesReference, type AssetOutput, type Condition } from '@mabelguide/sdk';
import { spyro1LevelsOf } from './figures.js';
import type { Spyro1Held } from './lists.js';
import { SPYRO1_FIGHTS } from './notes/fights.js';
import { SPYRO1_FOES, type Spyro1Hit } from './notes/foes.js';
import { SPYRO1_BOSS_KINDS, SPYRO1_MENUS_ID, SPYRO1_PLACES, spyro1BossKey, spyro1Place, spyro1Visited, type Spyro1Level } from './places.js';

/*
 * The list of enemies in Reference, and what tapping one on the Map says: its picture and how to beat it. The words are ours, filed under the name on
 * its mark, as the picture is; where each one is comes from the player's disc. The game keeps no note of who was met, so one is named once a level with it has been entered,
 * and nobody is ticked. Which levels it is in is the list's own choice of level: a card that said so would name one he hasn't been to.
 */
export const SPYRO1_FOES_ASSET = 'enemies';
export const SPYRO1_FOES_FILE = `notes/${SPYRO1_FOES_ASSET}.json`;
const FILTER = { level: 'level', kind: 'kind', hit: 'hit' } as const;
const HITS: readonly (readonly [Spyro1Hit, string])[] = [['flame', 'Flame'], ['charge', 'Charge'], ['either', 'Flame or charge'], ['other', 'Something else']];
/** Nobody with a card is in these. */
const EMPTY: ReadonlySet<string> = new Set(['gnorc_gnexus', 'gnastys_loot']);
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
            id: FILTER.level,
            label: 'Level',
            startsOnHere: true,
            choices: SPYRO1_PLACES.filter(({ id, kind }) => kind !== 'flight' && !EMPTY.has(id)).map(level => ({ id: level.id, label: level.name, locationId: level.id, revealWhen: been(level) })),
        },
        { id: FILTER.kind, label: 'Kind', choices: [{ id: BOSS, label: 'Bosses' }] },
        { id: FILTER.hit, label: 'What beats them', choices: HITS.map(([id, label]) => ({ id, label })) },
    ],
};

function factsOf(key: string, { name, tip, hit, levels }: { readonly name: string; readonly tip: string; readonly hit: Spyro1Hit; readonly levels: readonly Spyro1Level[] }, filters: ActorFacts['filters'] = {}): [string, ActorFacts] {
    return [key, { name, tip, picture: key, namedWhen: { all: [NOT_ON_THE_TITLE, { any: levels.map(been) }] }, filters: { [FILTER.level]: levels.map(({ id }) => id), [FILTER.hit]: [hit], ...filters } }];
}

export function spyro1FoeFacts(held: readonly Spyro1Held[]): Record<string, ActorFacts> {
    const foes = [...SPYRO1_FOES].map(([kind, foe]) => factsOf(actorLabelToSlug(foe.name), { ...foe, levels: spyro1LevelsOf(kind, held) }));
    const bosses = [...SPYRO1_BOSS_KINDS.keys()].flatMap(id => {
        const [level, fight] = [spyro1Place(id), SPYRO1_FIGHTS[id]];
        return level && fight ? [factsOf(spyro1BossKey(level), { name: level.name, tip: [fight.nudge, ...fight.how].join(' '), hit: fight.hit, levels: [level] }, { [FILTER.kind]: [BOSS] })] : [];
    });
    return Object.fromEntries([...foes, ...bosses]);
}
export const spyro1FoeCards = (held: readonly Spyro1Held[]): AssetOutput[] => [{ kind: 'notes', id: SPYRO1_FOES_ASSET, json: JSON.stringify({ actors: spyro1FoeFacts(held) }) }];
