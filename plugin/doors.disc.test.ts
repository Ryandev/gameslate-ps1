import fs from 'node:fs';
import type { AssetOutput, InputFile } from '@gameslate/sdk';
import type { AssetExtractor } from '@gameslate/sdk/plugin';
import { describe, expect, it } from 'vitest';
import { ccExtractor } from './chrono-cross/assets.js';
import { vsExtractor } from './vagrant-story/assets.js';
import { xgExtractor } from './xenogears/assets.js';

function discFile(filePath: string): InputFile {
    const fd = fs.openSync(filePath, 'r');
    return {
        name: filePath,
        size: fs.fstatSync(fd).size,
        read(offset, length) {
            const buf = new Uint8Array(length);
            return buf.subarray(0, fs.readSync(fd, buf, 0, length, offset));
        },
    };
}

/** What the ways out on each spot of these maps say, by the place and room they are in. */
function waysOutBySpot(outputs: readonly AssetOutput[]): Array<readonly [string, string[]]> {
    return outputs.flatMap(out => {
        if (out.kind !== 'location') return [];
        return (out.location.map?.layers ?? []).flatMap(layer => {
            const spots = new Map<string, string[]>();
            /* one whose name waits for the story (XG-32) can't share the pin of one that is named from the start */
            for (const pin of layer.landmarks.filter(p => p.kind === 'exit' && p.revealWhen === undefined))
                spots.set(pin.world.join(), [...(spots.get(pin.world.join()) ?? []), pin.label]);
            return [...spots.values()].map(labels => [`${out.id} ${layer.rooms.join()}`, labels] as const);
        });
    });
}

const GAMES: ReadonlyArray<{ name: string; extractor: () => AssetExtractor; discs: readonly string[] }> = [
    { name: 'XG-31: Xenogears, disc 1', extractor: xgExtractor, discs: ['XG_CD1_ROM'] },
    { name: 'XG-31: Xenogears, disc 2', extractor: xgExtractor, discs: ['XG_CD2_ROM'] },
    { name: 'CC-31: Chrono Cross, both discs', extractor: ccExtractor, discs: ['CC_CD1_ROM', 'CC_CD2_ROM'] },
    { name: 'VS-28: Vagrant Story', extractor: vsExtractor, discs: ['VS_ROM'] },
];

describe('one door, one pin', () => {
    for (const { name, extractor, discs } of GAMES) {
        const paths = discs.flatMap(v => process.env[v] || []);
        it.runIf(paths.length === discs.length)(
            `${name}: no two ways out of any room are pinned on one spot`,
            () => {
                const inputs = paths.map(discFile);
                const game = extractor();
                const places = game.listAssets(inputs, 'folder').assets.filter(a => !a.id.startsWith('picture-'));
                const spots = waysOutBySpot(places.flatMap(a => game.buildAsset(a.id, inputs)));
                expect(spots.length).toBeGreaterThan(100);
                expect(spots.filter(([, labels]) => labels.length > 1).map(([at, labels]) => `${at}: ${labels.join(' | ')}`)).toEqual([]);
            },
            /* every place of a game: room for a loaded machine, not a budget */
            300_000,
        );
    }
});
