import fs from 'node:fs';
import type { InputFile } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import pluginAssets from './assets.js';
import { discImage } from './final-fantasy-vii/disc.fixtures.js';
import { xgExtractor } from './xenogears/assets.js';

/* DISC-02. A folder of PlayStation discs is offered whole to every game, so each must leave the others' alone. */

const ManifestSchema = z.object({ games: z.array(z.object({ id: z.string(), builds: z.array(z.object({ id: z.string(), kind: z.string() })) })) });
const manifest = ManifestSchema.parse(JSON.parse(fs.readFileSync(new URL('./manifest.json', import.meta.url), 'utf8')));

/** Discs of games this plugin doesn't have: Parasite Eve's two, which keep their files as Xenogears does. */
const PARASITE_EVE = 'SLUS-00662';
const OTHERS = [PARASITE_EVE, 'SLUS-00668'];
const ours = manifest.games.flatMap(g => g.builds.filter(b => b.kind === 'image').map(b => b.id.replace(/\..*$/, '')));
const serials = [...new Set([...ours, ...OTHERS])];

/** A disc with this serial whose program is no game's: made up, and bigger than any table a game looks for. */
const madeUp = (serial: string): InputFile => discImage(`${serial}.bin`, serial.replace(/^(\w{4})-(\d{3})(\d{2})$/, '$1_$2.$3'), 1);

describe('a folder of several games', () => {
    it('DISC-02: looks at every game of the plugin, and at discs of them all', () => {
        expect([...pluginAssets.extractors.keys()].sort()).toEqual(manifest.games.map(g => g.id).sort());
        expect(ours.length).toBeGreaterThan(30);
    });

    it.each([...pluginAssets.extractors])('DISC-02: %s builds nothing from a disc whose program it does not name', (_, extractorOf) => {
        const taken = serials.filter(serial => extractorOf().listAssets([madeUp(serial)], 'folder').assets.length > 0);
        expect(taken).toEqual([]);
    });

    it('DISC-02: Xenogears says there is no disc of its own beside Parasite Eve, and never calls that one Xenogears', () => {
        expect(xgExtractor().listAssets([madeUp(PARASITE_EVE)], 'folder').notes).toEqual([expect.stringContaining('No Xenogears US disc image found')]);
        expect(xgExtractor().listAssets([madeUp('SLUS-00664')], 'folder').notes).toEqual([expect.stringContaining('SLUS-00664.bin is Xenogears')]);
        expect(() => xgExtractor().buildAsset('chapters', [madeUp(PARASITE_EVE)])).toThrow('No supported Xenogears disc');
    });

    const discs = [process.env['XG_CD1_ROM'] ?? '', process.env['XG_CD2_ROM'] ?? ''];
    it.skipIf(discs.includes(''))('DISC-02: Xenogears lists and builds the same with Parasite Eve before it in the folder', () => {
        const opened = discs.map(path => fs.openSync(path, 'r'));
        try {
            const real = opened.map((fd, i): InputFile => ({
                name: `disc ${i + 1}.bin`,
                size: fs.fstatSync(fd).size,
                read(offset, length) {
                    const bytes = new Uint8Array(length);
                    return bytes.subarray(0, fs.readSync(fd, bytes, 0, length, offset));
                },
            }));
            const beside = [madeUp(PARASITE_EVE), ...real];
            const alone = xgExtractor().listAssets(real, 'folder');
            expect(alone.assets.length).toBeGreaterThan(100);
            expect(xgExtractor().listAssets(beside, 'folder')).toEqual(alone);
            for (const id of ['chapters', 'ignis-world-map', 'citans-house'])
                expect(xgExtractor().buildAsset(id, beside), id).toEqual(xgExtractor().buildAsset(id, real));
        } finally {
            opened.forEach(fd => fs.closeSync(fd));
        }
        /* not a budget: it reads two discs */
    }, 300_000);
});
