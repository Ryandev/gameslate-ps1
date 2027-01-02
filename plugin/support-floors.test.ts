import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import plugin from './live.js';
import { OLD_RECORDS } from './old-records.fixtures.js';
import { SPYRO_HEIGHT_COUNTER } from './spyro/level-map.js';

/*
 * "Not in this game" leaves a feature out of the stars, so it is for games without the thing. What the packs hold of their floors is what they
 * tell the player: a way up or down the stairs, and the height by which the Map opens what lies over them. The ground itself is on the disc.
 */
const FLOORS_BELOW = 'map.floorsBelow';
/** Put right on a branch of its own: the line goes when that lands, and the test fails until it does. */
const STILL_TO_MARK = ['suikoden-ii'];

const RecordSchema = z.object({ features: z.record(z.string(), z.object({ state: z.string(), note: z.string().optional() })) });
const recordOf = (game: string): URL => new URL(`./${game}/support.json`, import.meta.url);

/** Whether a game's catalogue, as text, says that one floor of it lies over another. */
const hasFloorsOver = (catalogue: string): boolean => /\b(up|down)stairs\b/i.test(catalogue) || catalogue.includes(`"id":"${SPYRO_HEIGHT_COUNTER}"`);

const games = plugin.packs
    .filter(pack => fs.existsSync(recordOf(pack.id)))
    .map(pack => ({
        id: pack.id,
        mark: RecordSchema.parse(JSON.parse(fs.readFileSync(recordOf(pack.id), 'utf8'))).features[FLOORS_BELOW],
        hasOver: hasFloorsOver(JSON.stringify(pack.catalogue)),
    }));

describe('other floors shown faintly', () => {
    it.each([
        ['a place upstairs', { places: ['Inn, upstairs'] }, true],
        ['a step that leads down', { steps: ['Go downstairs.'] }, true],
        ['the height of the player', { counters: [{ id: 'height', label: 'Height' }] }, true],
        ['stairs alone', { steps: ['Take the stairs to the tower.'] }, false],
        ['a height in a sentence', { steps: ['Jump from this height.'] }, false],
    ])('HONEST-05: reads %s', (_what, catalogue, isOver) => {
        expect(hasFloorsOver(JSON.stringify(catalogue))).toBe(isOver);
    });

    it('HONEST-05: reads every game but the six whose record is the old block in their README', () => {
        const unread = plugin.packs.map(pack => pack.id).filter(id => !games.some(game => game.id === id));
        expect(unread.sort()).toEqual(OLD_RECORDS);
    });

    it('HONEST-05: no game with one floor over another says it has none', () => {
        const over = games.filter(game => game.hasOver);
        expect(over.map(game => game.id)).toEqual(expect.arrayContaining(['final-fantasy-vii', 'resident-evil-1', 'spyro-the-dragon', 'spyro-2']));
        expect(over.filter(game => game.mark === undefined || game.mark.state === 'na').map(game => game.id)).toEqual(STILL_TO_MARK);
    });

    it('HONEST-05: each that draws none of them faintly says what the Map does instead', () => {
        const unsaid = games.filter(game => game.hasOver && game.mark?.state === 'no' && (game.mark.note ?? '') === '');
        expect(unsaid.map(game => game.id)).toEqual([]);
    });
});
