import { guardNotNull, type AssetOutput, type Catalogue } from '@mabelguide/sdk';
import { renderFigures } from '../model-render.js';
import { psxIconOutput } from '../psx-tim.js';
import { FF7_BOSS_FIGHTS, FF7_MARSH_FIGHT, FF7_UNNAMED, ff7BossPinId } from './boss-fights.js';
import { ff7EnemyNotes, type Ff7EnemyRecord } from './enemies.js';
import { ff7EnemyKey } from './enemy-names.js';
import { FF7_IN_FIGHT } from './enemy-tips.js';
import { ff7Figure } from './figures.js';

/*
 * The enemies' pictures (FF7-48, FF7-49): one for each card, filed under the card's own key, which the Map finds a mark's
 * picture by too; and one on the pin of each great fight that has a name.
 */
/** They come in shares, so that several threads draw them, and those met first come first. */
export const FF7_PICTURE_SHARES = 16;
const SIZE = 128;
/** Half to the left, as the game shows them across the field of a fight. */
const TURNED = 300;

/** The disc's folders have sixty shapes each, and the last has the rest. */
const IN_FOLDER = 60;
const FOLDERS = 6;
export const ff7ModelFile = (model: number): string => `ENEMY${Math.min(FOLDERS, Math.floor(model / IN_FOLDER) + 1)}/ENEMY${String(model).padStart(3, '0')}.LZS`;

/** Who is fought, by the fight's pin. A fight of several shows one of them. A pin that says only "Boss" has no picture, at any level. */
const ON_PIN: ReadonlyMap<string, string> = new Map([
    ...FF7_BOSS_FIGHTS.filter(({ label }) => label !== FF7_UNNAMED).map(({ id }): [string, string] => {
        const who = FF7_IN_FIGHT[id]?.[0];
        guardNotNull(who, `nobody is fought in ${id}`);
        return [id, who];
    }),
    [FF7_MARSH_FIGHT.id, FF7_MARSH_FIGHT.label],
]);
export const FF7_BOSS_PICTURES: Catalogue['pinRules'] = [...ON_PIN.keys()].map(ff7BossPinId).map(id => ({ id: `${id}_pin`, match: { ids: [id] }, icon: id }));

/** One share of the pictures. An enemy with several shapes has that of its first fight on the disc. */
export function ff7EnemyPictures(share: number, records: readonly Ff7EnemyRecord[], open: (file: string) => Uint8Array): AssetOutput[] {
    const cards = Object.entries(ff7EnemyNotes(records).actors).filter(([, { picture }]) => picture !== undefined);
    const each = Math.ceil(cards.length / FF7_PICTURE_SHARES);
    return cards.slice(each * share, each * (share + 1)).flatMap(([id, { name = '' }]): AssetOutput[] => {
        const record = records.find(r => ff7EnemyKey(r.name, r.level) === id);
        guardNotNull(record, `no record of ${id}`);
        const picture = renderFigures([ff7Figure(open(ff7ModelFile(record.model)))], { size: SIZE, columns: 1, turned: TURNED });
        const pins = [...ON_PIN].filter(([, who]) => who === name || who === `${name}-${record.level}`);
        return [
            { kind: 'image', id, purpose: 'actor', encoding: { format: 'webp', lossless: true }, ...picture },
            ...pins.map(([fight]) => psxIconOutput(ff7BossPinId(fight), picture.pixels, picture.width, picture.height)),
        ];
    });
}
