import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkCatalogue } from '@gameslate/sdk';
import { buildPlugin } from '@gameslate/sdk/build';
import { inspectPlugin, loadQuickJs, readPluginManifest } from '@gameslate/sdk/host';
import { expect, it } from 'vitest';
import { ADDR, OVERLAY, STAT_REC, SUBMODE } from './chrono-cross/addresses.js';
import { CC_US_CD1_BUILD } from './chrono-cross/assets.js';
import { consolePsx } from './fake-psx.js';

/* The plugin as the core runs it: built, checked and loaded in the core's QuickJS sandbox. */
it('builds live & asset bundles and decodes Chrono Cross RAM inside QuickJS', async () => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'psx-'));
    try {
        await buildPlugin({
            srcDir: path.resolve(__dirname),
            outDir: out,
            testedWith: ['test'],
        });
        const read = readPluginManifest(out);
        if ('problem' in read) throw new Error(read.problem);
        expect(read.manifest.assets).toBeDefined();

        const plugin = inspectPlugin(await loadQuickJs(), out, read.manifest, {
            coreVersion: 'test',
            log: () => {},
        });
        if (typeof plugin === 'string') throw new Error(plugin);

        const psx = consolePsx(CC_US_CD1_BUILD);
        psx.write(ADDR.MASTER_MODE, 1, 0xa0);
        psx.writeU32(ADDR.OVERLAY_TAG, OVERLAY.FIELD);
        psx.write(ADDR.SCREEN_SUBMODE, 1, SUBMODE.FIELD);
        psx.write(ADDR.DISC_NUMBER, 1, 1);
        psx.write(ADDR.LOADED_ROOM_ID, 2, 22);
        psx.write(ADDR.TARGET_ROOM_ID, 2, 22);
        psx.write(ADDR.ROOM_FILES_READY, 1, 1);
        psx.write(ADDR.STARS_TOTAL, 2, 20);
        psx.write(ADDR.STARS_AVAILABLE, 2, 20);
        psx.write(ADDR.ACTIVE_PARTY, 1, 0);
        psx.write(ADDR.ACTIVE_PARTY + 1, 1, 0xff);
        psx.write(ADDR.ACTIVE_PARTY + 2, 1, 0xff);
        psx.write(ADDR.CHAR_STATS + STAT_REC.CURRENT_HP, 2, 430);
        psx.write(ADDR.CHAR_STATS + STAT_REC.MAX_HP, 2, 430);

        const cc = plugin.live.sources.find(s => s.gameId === 'chrono-cross');
        expect(cc).toBeDefined();
        const state = cc?.createSession(psx.memory)?.poll();
        expect(state?.locationId).toBe('fort-dragonia-prologue');
        expect(state?.counters?.hp).toBe(430);
        expect(state?.counters?.stars).toBe(20);

        for (const pack of plugin.live.packs) {
            expect(checkCatalogue(pack.catalogue), pack.id).toEqual([]);
        }
    } finally {
        fs.rmSync(out, { recursive: true, force: true });
    }
});
