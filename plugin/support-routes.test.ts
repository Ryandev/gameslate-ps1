import fs from 'node:fs';
import { parseSupportFile } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import plugin from './live.js';
import { OLD_RECORDS } from './old-records.fixtures.js';

/*
 * The app draws a straight line from the player to any pin of the place they are in, whatever the game. So where a
 * game shows its player on the Map, "Routes" is a half at least: the sdk's list has it, "a straight line alone is a half".
 */
const recordOf = (game: string): URL => new URL(`./${game}/support.json`, import.meta.url);
const games = plugin.packs
    .filter(pack => fs.existsSync(recordOf(pack.id)))
    .map(pack => {
        const { features } = parseSupportFile(fs.readFileSync(recordOf(pack.id), 'utf8'));
        const position = features['map.playerPosition'];
        return {
            id: pack.id,
            routes: features['map.routes'],
            /* seen in a few places of a great many is a "no" by the count, and the line is drawn in those */
            hasPlayer: position?.state === 'yes' || position?.state === 'partial' || (position?.count?.have ?? 0) > 0,
        };
    });

describe('the straight line to a pin', () => {
    it('HONEST-06: reads every game but the six whose record is the old block in their README', () => {
        const unread = plugin.packs.map(pack => pack.id).filter(id => !games.some(game => game.id === id));
        expect(unread.sort()).toEqual(OLD_RECORDS);
    });

    it('HONEST-06: no game that shows its player on the Map says it has no line', () => {
        const shown = games.filter(game => game.hasPlayer);
        expect(shown.map(game => game.id)).toEqual(expect.arrayContaining(['final-fantasy-vii', 'resident-evil-1', 'silent-hill', 'spyro-2']));
        expect(shown.filter(({ routes }) => routes?.state !== 'yes' && routes?.state !== 'partial').map(game => game.id)).toEqual([]);
    });

    it('HONEST-06: each that has the straight line alone says so', () => {
        const unsaid = games.filter(({ routes }) => routes?.state === 'partial' && (routes.note ?? '') === '');
        expect(unsaid.map(game => game.id)).toEqual([]);
    });
});
