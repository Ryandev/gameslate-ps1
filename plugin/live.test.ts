import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
    checkCatalogue,
    GameManifestSchema,
    progressCountProblems,
    spoilerProblems,
    type GamePack,
    type GameState,
} from '@mabelguide/sdk';
import { buildPlugin } from '@mabelguide/sdk/build';
import { inspectPlugin, loadQuickJs, readPluginManifest } from '@mabelguide/sdk/host';
import { unreadConditions } from '@mabelguide/sdk/testing';
import { expect, it } from 'vitest';
import {
    SOTN_ADDR_API_OVERLAY,
    SOTN_ADDR_GAME_ENGINE_STEP,
    SOTN_ADDR_GAME_STATE,
    SOTN_ADDR_GAME_STEP,
    SOTN_ADDR_STAGE_ID,
    SOTN_ADDR_STATUS,
    SOTN_DRA_EQUIP_DEFS_OFF,
    SOTN_DRA_LOAD_ADDR,
    SOTN_ENGINE_NORMAL,
    SOTN_PLAY_STEP_DEFAULT,
    SOTN_STATE_PLAY,
    SOTN_STATUS,
    SOTN_US_BUILD,
} from './castlevania-sotn/addresses.js';
import { asRead } from './packs-as-read.fixtures.js';
import { SOTN_SUBWEAPONS } from './castlevania-sotn/items.js';
import { FF7_NAMED_ANYWAY, withoutSafeNames } from './final-fantasy-vii/guide.fixtures.js';
import { BOF4_NAMED_IN_ORDER } from './breath-of-fire-iv/console.fixtures.js';
import { seedFf8Console } from './final-fantasy-viii/console.fixtures.js';
import { FF8_NAMED_ANYWAY, withoutFf8SafeNames } from './final-fantasy-viii/pack.fixtures.js';
import { withoutFfivSafeNames } from './final-fantasy-iv/pack.fixtures.js';
import { withoutFf9SafeNames } from './final-fantasy-ix/pack.fixtures.js';
import { MGS_NAMED_ANYWAY } from './metal-gear-solid/guide.js';
import { RE1_NAMED_ANYWAY } from './resident-evil-1/guide.fixtures.js';
import { RE2_NAMED_ANYWAY } from './resident-evil-2/things.js';
import { SPYRO2_RAM } from './spyro-2/addresses.js';
import { seedSpyro2Console } from './spyro-2/console.fixtures.js';
import { SPYRO2_PLACES } from './spyro-2/places.js';
import { seedSrConsole } from './soul-reaver/console.fixtures.js';
import { SPYRO1_RAM } from './spyro-the-dragon/addresses.js';
import { seedSpyro1Console } from './spyro-the-dragon/console.fixtures.js';
import { SPYRO1_HOLDS, SPYRO1_PLACES } from './spyro-the-dragon/places.js';
import { SUIKODEN_NAMED_ANYWAY } from './suikoden/stars.js';
import { withoutSuikodenAsked } from './suikoden/pack.fixtures.js';
import { withoutSuikoden2Asked } from './suikoden-ii/pack.fixtures.js';
import { SUIKODEN2_NAMED_ANYWAY } from './suikoden-ii/stars.js';
import { withoutShSafeNames } from './silent-hill/guide.fixtures.js';
import { withStepsHeldByCastle } from './castlevania-sotn/step-turns.fixtures.js';
import { ADDR, OVERLAY, STAT_REC, SUBMODE } from './chrono-cross/addresses.js';
import { CC_US_CD1_BUILD } from './chrono-cross/assets.js';
import {
    CT_CHAR_OFF,
    CT_OVERLAY,
    CT_RAM,
    CT_RESIDENT_SIG_WORD0,
    CT_RESIDENT_SIG_WORD1,
    CT_US_BUILD,
} from './chrono-trigger/addresses.js';
import { consolePsx } from './fake-psx.js';
import {
    FFT_ADDR_EXE_BASE,
    FFT_ADDR_GIL,
    FFT_ADDR_OVERLAY_MAIN,
    FFT_ADDR_PARTY_UNITS,
    FFT_ADDR_WLD_MARKER,
    FFT_ADDR_WLD_MENU_DEPTH,
    FFT_ADDR_WORLD_LOCATION,
    FFT_ADDR_WORLD_MAP_FLAGS,
    FFT_EXE_MAGIC_0,
    FFT_EXE_MAGIC_1,
    FFT_OVERLAY_WLDCORE_MAGIC,
    FFT_PARTY_UNIT,
    FFT_US_BUILD,
    FFT_WLD_MARKER,
} from './final-fantasy-tactics/addresses.js';
import {
    LOM_ADDR_BOOT_SENTINEL_A,
    LOM_ADDR_BOOT_SENTINEL_B,
    LOM_ADDR_CURRENT_LAND,
    LOM_ADDR_FIELD_ACTORS,
    LOM_ADDR_FIELD_ENTRY_SCENE,
    LOM_ADDR_FIELD_OBJECT_STATES,
    LOM_ADDR_HERO_RECORD,
    LOM_ADDR_PRIMARY_OVERLAY,
    LOM_ADDR_SAVE_COMPAT_TAG,
    LOM_FIELD_ACTOR,
    LOM_OVERLAY_FIELD,
    LOM_US_BUILD,
} from './legend-of-mana/addresses.js';
import { VS_ADDR, VS_SLOT0, VS_US_BUILD } from './vagrant-story/addresses.js';
import {
    XG_CHAR_OFF,
    XG_OVERLAY,
    XG_RAM,
    XG_SIG,
    XG_US_CD1_BUILD,
} from './xenogears/addresses.js';

/*
 * A clock that never moves: this test isn't about the sandbox's time budgets, and on the real
 * clock a load or poll slow on a loaded machine was cut off as over its budget (2026-12-18).
 * The core holds each budget with its own test. The plugin's code here must end by itself.
 */
const stillClock = (): number => 0;

/* The plugin as the core runs it: built, checked and loaded in the core's QuickJS sandbox. */
/*
 * Counts toward a whole that open nothing yet (design rule 12, ITEMS-42), per pack: each is a
 * checklist to build (its README's Limitations says so). Levels, stats, HP, meters and where the
 * story stands are amounts held (`amount: true`, sdk 0.13.2, 2026-12-18). Only shrinks; a pack
 * not listed has none.
 */
const COUNTS_OPENING_NOTHING: Readonly<Record<string, readonly string[]>> = {
    'legend-of-mana': ['eventsCompleted', 'cactusDiaries', 'abilitiesLearned'],
    'chrono-trigger': ['endgameQuestsDone'],
};

/** The counter id a `progressCountProblems` line names; throws on a line it can't read. */
function counterIdIn(problem: string): string {
    const id = /^counter "([^"]+)"/.exec(problem)?.[1];
    if (id === undefined) throw new Error(`not a counter problem: ${problem}`);
    return id;
}

/*
 * The labels a README's design rule 12 line names, between "Not shown:" and " on Items open no
 * checklist", or none when it has no such line; throws on two.
 */
function labelsNamedOpeningNothing(readme: string): string[] {
    const lines = readme.split('\n').filter(l => l.includes("open no checklist of what's left (design rule 12)"));
    if (lines.length > 1) throw new Error('two design rule 12 lines');
    const names = /^- \*\*Not shown:\*\* (.+) on Items open no checklist/.exec(lines[0] ?? '')?.[1];
    if (lines.length === 1 && names === undefined) throw new Error(`can't read: ${lines[0]}`);
    return names === undefined ? [] : names.split(/, | and /);
}

/*
 * What a game's conditions ask, its places' too, that this state doesn't say (sdk 0.60.0). Such a
 * condition is `unknown`, not "no": a row reads "not tracked" for good, a pin meant to go stays,
 * and nothing else reports it. What only another moment sends goes in `sentElsewhere`, each with
 * its test there.
 */
function unread(packs: readonly GamePack[], id: string, state: GameState | null | undefined) {
    const pack = packs.find(p => p.id === id);
    if (!pack || state?.phase !== 'in_stage') throw new Error(`no pack, or no state in play: ${id}`);
    const file = path.join(__dirname, 'registry/games', id, 'manifest.json');
    /* a game with no places of its own has no such file */
    const { locations: places, sharedLayers = [] } = fs.existsSync(file)
        ? GameManifestSchema.parse(JSON.parse(fs.readFileSync(file, 'utf8')))
        : { locations: {} };
    return unreadConditions(pack.catalogue, state, { places, sharedLayers });
}

it('builds live & asset bundles, preserves license headers, and decodes all PS1 games inside QuickJS', async () => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'ps1-'));
    try {
        await buildPlugin({
            srcDir: path.resolve(__dirname),
            outDir: out,
            testedWith: ['test'],
        });
        const read = readPluginManifest(out);
        if ('problem' in read) throw new Error(read.problem);
        expect(read.manifest.id).toBe('ps1');
        expect(read.manifest.assets).toBeDefined();

        /* Verify built JS bundles preserve third-party `/*!` attribution headers */
        const liveJs = fs.readFileSync(path.join(out, 'live.js'), 'utf8');
        const assetsJs = fs.readFileSync(path.join(out, 'assets.js'), 'utf8');
        expect(liveJs).toContain('ser-pounce/rood-reverse');
        expect(liveJs).toContain('celophi/lom-decomp');
        expect(liveJs).toContain('yaz0r/Noah');
        expect(assetsJs).toContain('ser-pounce/rood-reverse');
        expect(assetsJs).toContain('celophi/lom-decomp');
        expect(assetsJs).toContain('yaz0r/Noah');

        const plugin = inspectPlugin(await loadQuickJs(), out, read.manifest, {
            coreVersion: 'test',
            log: () => {},
            now: stillClock,
        });
        if (typeof plugin === 'string') throw new Error(plugin);

        /* 1. Chrono Cross inside QuickJS */
        const ccPsx = consolePsx(CC_US_CD1_BUILD);
        ccPsx.write(ADDR.MASTER_MODE, 1, 0xa0);
        ccPsx.writeU32(ADDR.OVERLAY_TAG, OVERLAY.FIELD);
        ccPsx.write(ADDR.SCREEN_SUBMODE, 1, SUBMODE.FIELD);
        ccPsx.write(ADDR.DISC_NUMBER, 1, 1);
        ccPsx.write(ADDR.LOADED_ROOM_ID, 2, 22);
        ccPsx.write(ADDR.TARGET_ROOM_ID, 2, 22);
        ccPsx.write(ADDR.ROOM_FILES_READY, 1, 1);
        ccPsx.write(ADDR.STARS_TOTAL, 2, 20);
        ccPsx.write(ADDR.STARS_AVAILABLE, 2, 20);
        ccPsx.write(ADDR.ACTIVE_PARTY, 1, 0);
        ccPsx.write(ADDR.ACTIVE_PARTY + 1, 1, 0xff);
        ccPsx.write(ADDR.ACTIVE_PARTY + 2, 1, 0xff);
        ccPsx.write(ADDR.CHAR_STATS + STAT_REC.CURRENT_HP, 2, 430);
        ccPsx.write(ADDR.CHAR_STATS + STAT_REC.MAX_HP, 2, 430);

        const cc = plugin.live.sources.find(s => s.gameId === 'chrono-cross');
        expect(cc).toBeDefined();
        const ccState = cc?.createSession(ccPsx.memory)?.poll();
        expect(ccState?.locationId).toBe('fort-dragonia-prologue');
        expect(ccState?.counters?.hp).toBe(430);
        expect(ccState?.counters?.stars).toBe(20);

        /* 2. Vagrant Story inside QuickJS */
        const vsPsx = consolePsx(VS_US_BUILD);
        vsPsx.writeU32(VS_ADDR.SLOT0_SIGNATURE, VS_SLOT0.TITLE_PRG);
        const vs = plugin.live.sources.find(s => s.gameId === 'vagrant-story');
        expect(vs).toBeDefined();
        const vsState = vs?.createSession(vsPsx.memory)?.poll();
        expect(vsState?.phase).toBe('title');

        /* 3. Legend of Mana inside QuickJS */
        const lomPsx = consolePsx(LOM_US_BUILD);
        lomPsx.writeU32(LOM_ADDR_BOOT_SENTINEL_A, 11);
        lomPsx.writeU32(LOM_ADDR_BOOT_SENTINEL_B, 19);
        lomPsx.write(LOM_ADDR_SAVE_COMPAT_TAG, 1, 0xff);
        lomPsx.writeU32(LOM_ADDR_PRIMARY_OVERLAY, LOM_OVERLAY_FIELD);
        lomPsx.write(LOM_ADDR_CURRENT_LAND, 2, 0);
        lomPsx.writeU32(LOM_ADDR_FIELD_ENTRY_SCENE, 18);
        lomPsx.write(LOM_ADDR_HERO_RECORD, 1, 0x53); // 'S'
        lomPsx.writeU32(LOM_ADDR_HERO_RECORD + 0x20, 5);
        lomPsx.write(LOM_ADDR_HERO_RECORD + 0x24, 2, 120);
        lomPsx.writeU32(LOM_ADDR_FIELD_OBJECT_STATES, 120);
        lomPsx.writeU32(LOM_ADDR_FIELD_OBJECT_STATES + 4, 95);
        lomPsx.write(LOM_ADDR_FIELD_ACTORS + LOM_FIELD_ACTOR.PRESENCE, 1, 0x00);
        const lom = plugin.live.sources.find(s => s.gameId === 'legend-of-mana');
        expect(lom).toBeDefined();
        const lomState = lom?.createSession(lomPsx.memory)?.poll();
        expect(lomState?.locationId).toBe('home');
        expect(lomState?.counters?.hp).toBe(95);

        /* 4. Castlevania: Symphony of the Night inside QuickJS */
        const sotnPsx = consolePsx(SOTN_US_BUILD);
        sotnPsx.writeU32(
            SOTN_ADDR_API_OVERLAY + (0x8003c830 - SOTN_ADDR_API_OVERLAY),
            SOTN_DRA_LOAD_ADDR + SOTN_DRA_EQUIP_DEFS_OFF,
        );
        sotnPsx.writeU32(SOTN_ADDR_GAME_STATE, SOTN_STATE_PLAY);
        sotnPsx.writeU32(SOTN_ADDR_GAME_STEP, SOTN_PLAY_STEP_DEFAULT);
        sotnPsx.writeU32(SOTN_ADDR_GAME_ENGINE_STEP, SOTN_ENGINE_NORMAL);
        sotnPsx.writeU32(SOTN_ADDR_STAGE_ID, 0x0c); // Alchemy Laboratory
        sotnPsx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.hp, 110);
        sotnPsx.writeU32(SOTN_ADDR_STATUS + SOTN_STATUS.hpMax, 110);
        const sotn = plugin.live.sources.find(s => s.gameId === 'castlevania-sotn');
        expect(sotn).toBeDefined();
        const sotnState = sotn?.createSession(sotnPsx.memory)?.poll();
        expect(sotnState?.locationId).toBe('alchemy-laboratory');
        expect(sotnState?.counters?.hp).toBe(110);

        /* 5. Final Fantasy Tactics inside QuickJS */
        const fftPsx = consolePsx(FFT_US_BUILD);
        fftPsx.writeU32(FFT_ADDR_EXE_BASE, FFT_EXE_MAGIC_0);
        fftPsx.writeU32(FFT_ADDR_EXE_BASE + 4, FFT_EXE_MAGIC_1);
        fftPsx.writeU32(FFT_ADDR_OVERLAY_MAIN, FFT_OVERLAY_WLDCORE_MAGIC);
        fftPsx.writeU32(FFT_ADDR_WORLD_MAP_FLAGS, 1);
        fftPsx.writeU32(FFT_ADDR_WLD_MENU_DEPTH, 1);
        fftPsx.write(FFT_ADDR_WLD_MARKER + FFT_WLD_MARKER.x, 2, 40);
        fftPsx.write(FFT_ADDR_WLD_MARKER + FFT_WLD_MARKER.y, 2, 30);
        fftPsx.writeU32(FFT_ADDR_WORLD_LOCATION, 6); // Magic City Gariland
        fftPsx.writeU32(FFT_ADDR_GIL, 4500);
        fftPsx.write(FFT_ADDR_PARTY_UNITS + FFT_PARTY_UNIT.spriteSet, 1, 1);
        fftPsx.write(FFT_ADDR_PARTY_UNITS + FFT_PARTY_UNIT.partyId, 1, 0);
        fftPsx.write(FFT_ADDR_PARTY_UNITS + FFT_PARTY_UNIT.level, 1, 8);
        const fft = plugin.live.sources.find(s => s.gameId === 'final-fantasy-tactics');
        expect(fft).toBeDefined();
        const fftState = fft?.createSession(fftPsx.memory)?.poll();
        /* Every group the saves have shown is on (final-fantasy-tactics/evidence.ts) */
        expect(fftState).toMatchObject({ phase: 'in_stage', locationId: 'ivalice-world-map' });
        expect(fftState?.position).toEqual({ x: 40, y: 0, z: -30, headingDeg: 180 });
        expect(fftState?.counters).toMatchObject({ gil: 4500, chapter: 1, partySize: 1, highestLevel: 8, ramzaLevel: 8, unlockedJobs: 2, unexploredLands: 0 });
        expect(Object.keys(fftState?.counters ?? {}).sort()).toEqual([
            'casualties', 'chapter', 'expStep', 'expToNext', 'gil', 'guestsInCompany', 'highestLevel',
            'injured', 'partySize', 'playtimeMs', 'ramzaBrave', 'ramzaExp', 'ramzaFaith', 'ramzaLevel',
            'rareTreasures', 'scripturesAndNovels', 'storyProgress', 'unexploredLands', 'unlockedJobs',
            'zodiacStones',
        ]);

        /* 6. Chrono Trigger inside QuickJS */
        const ctPsx = consolePsx(CT_US_BUILD);
        ctPsx.writeU32(CT_RAM.residentSig0, CT_RESIDENT_SIG_WORD0);
        ctPsx.writeU32(CT_RAM.residentSig1, CT_RESIDENT_SIG_WORD1);
        ctPsx.writeU32(CT_RAM.overlayId, CT_OVERLAY.FIELD_KOK);
        ctPsx.writeU32(CT_RAM.masterMode, 1);
        ctPsx.write(CT_RAM.mapId, 2, 0x005); // the Millennial Fair
        for (let i = 0; i < CT_RAM.partySlotCount; i++) ctPsx.write(CT_RAM.partySlot1 + i, 1, i === 0 ? 0 : 0x80);
        ctPsx.write(CT_RAM.charStatsBase + CT_CHAR_OFF.hp, 2, 70);
        ctPsx.write(CT_RAM.charStatsBase + CT_CHAR_OFF.maxHp, 2, 70);
        ctPsx.write(CT_RAM.charStatsBase + CT_CHAR_OFF.level, 1, 1);
        ctPsx.write(CT_RAM.goldU24, 2, 400);
        const ct = plugin.live.sources.find(s => s.gameId === 'chrono-trigger');
        expect(ct).toBeDefined();
        const ctState = ct?.createSession(ctPsx.memory)?.poll();
        expect(ctState?.locationId).toBe('leene-square');
        expect(ctState?.phase).toBe('in_stage');
        /* The bundle ships the values its shared-save runs back (chrono-trigger/evidence.ts) */
        expect(ctState?.counters).toMatchObject({ hp: 70, maxHp: 70, level: 1, gold: 400 });
        expect(ctState?.inventory).toContain('char_crono');

        /* 7. Xenogears inside QuickJS */
        const xgPsx = consolePsx(XG_US_CD1_BUILD);
        xgPsx.write(XG_SIG.discNumberAddr, 2, 1);
        xgPsx.writeU32(XG_SIG.overlayLoadPtrAddr, XG_SIG.overlayLoadExpected);
        xgPsx.writeU32(XG_SIG.pc0Addr, XG_SIG.pc0Word0Expected);
        xgPsx.writeU32(XG_SIG.pc0Addr + 4, XG_SIG.pc0Word1Expected);
        xgPsx.writeU32(XG_RAM.activeOverlay, XG_OVERLAY.field);
        xgPsx.writeU32(XG_RAM.fieldMapNumber, 14); // Fei's House (Lahan Village)
        xgPsx.write(XG_RAM.inMenuCleared, 1, 1);
        xgPsx.write(XG_RAM.fieldTransitionDone, 1, 1);
        xgPsx.write(XG_RAM.partyMemberBits, 2, 0x0001);
        xgPsx.write(XG_RAM.currentParty, 1, 0);
        xgPsx.write(XG_RAM.currentParty + 1, 1, 0xff);
        xgPsx.write(XG_RAM.currentParty + 2, 1, 0xff);
        xgPsx.write(XG_RAM.charactersBase + XG_CHAR_OFF.hp, 2, 50);
        xgPsx.write(XG_RAM.charactersBase + XG_CHAR_OFF.maxHp, 2, 50);
        xgPsx.write(XG_RAM.charactersBase + XG_CHAR_OFF.ep, 2, 10);
        xgPsx.write(XG_RAM.charactersBase + XG_CHAR_OFF.maxEp, 2, 10);
        xgPsx.write(XG_RAM.charactersBase + XG_CHAR_OFF.level, 1, 1);
        xgPsx.write(XG_RAM.charactersBase + XG_CHAR_OFF.gearNum, 1, 0xff);
        xgPsx.writeU32(XG_RAM.gold, 100);
        const xg = plugin.live.sources.find(s => s.gameId === 'xenogears');
        expect(xg).toBeDefined();
        const xgState = xg?.createSession(xgPsx.memory)?.poll();
        expect(xgState?.locationId).toBe('lahan-village');
        expect(xgState?.phase).toBe('in_stage');
        /* The bundle ships the values its shared-save runs back (xenogears/evidence.ts) */
        expect(xgState?.counters).toMatchObject({ hp: 50, maxHp: 50, ep: 10, level: 1, gold: 100, disc: 1 });
        expect(xgState?.counters?.atk).toBeUndefined();
        expect(xgState?.inventory).toContain('char_fei');

        /* Vagrant Story stands on its title here, and Legend of Mana in a scene: neither is in play */
        expect(unread(plugin.live.packs, 'chrono-cross', ccState)).toEqual([]);
        expect(unread(plugin.live.packs, 'castlevania-sotn', sotnState)).toEqual([]);
        expect(unread(plugin.live.packs, 'final-fantasy-tactics', fftState)).toEqual([]);
        expect(unread(plugin.live.packs, 'chrono-trigger', ctState)).toEqual([]);
        expect(unread(plugin.live.packs, 'xenogears', xgState)).toEqual([]);
        /* the sandbox asks a reader only about a disc it knows; the made consoles name none */
        const polled = (gameId: string, buildId: string, { memory }: ReturnType<typeof consolePsx>) =>
            plugin.live.sources.find(s => s.gameId === gameId)?.createSession({ ...memory, buildId })?.poll();
        expect(unread(plugin.live.packs, 'final-fantasy-viii', polled('final-fantasy-viii', 'SLUS-00892.0c172592', seedFf8Console()))).toEqual([]);
        /* a level's counts are sent once he has been in it, and its steps wait for that too: here he has been in all of them */
        const spyro = seedSpyro1Console();
        for (const { at, id } of SPYRO1_PLACES) {
            spyro.write(SPYRO1_RAM.visited + at, 1, 1);
            /* what there is stands in the program, and a level without eggs has no mark for having them all */
            if ((SPYRO1_HOLDS[id]?.[2] ?? 0) > 0) spyro.write(SPYRO1_RAM.eggsMost + at, 1, 1);
        }
        expect(unread(plugin.live.packs, 'spyro-the-dragon', polled('spyro-the-dragon', 'SCUS-94228.c56eb4ee', spyro))).toEqual([]);
        const spyro2 = seedSpyro2Console();
        for (const { at } of SPYRO2_PLACES) spyro2.write(SPYRO2_RAM.visited + at, 1, 1);
        expect(unread(plugin.live.packs, 'spyro-2', polled('spyro-2', 'SCUS-94425.cdc0917c', spyro2))).toEqual([]);
        expect(unread(plugin.live.packs, 'soul-reaver', polled('soul-reaver', 'SLUS-00708.3773b4d3', seedSrConsole()))).toEqual([]);

        for (const pack of plugin.live.packs.map(asRead)) {
            expect(checkCatalogue(pack.catalogue), pack.id).toEqual([]);
            /* design rule 12: the counts that open nothing yet, which only shrink */
            const open = progressCountProblems(pack.catalogue).map(counterIdIn);
            expect(open, pack.id).toEqual(COUNTS_OPENING_NOTHING[pack.id] ?? []);
            /* ...and the pack's README Limitations names the same counts, by their labels */
            const readme = fs.readFileSync(path.join(__dirname, pack.id, 'README.md'), 'utf8');
            const labels = open.map(id => pack.catalogue.counters?.find(c => c.id === id)?.label);
            expect(labelsNamedOpeningNothing(readme), pack.id).toEqual(labels);
            /* no always-drawn title or chip names what a reveal keeps back; Castlevania's sub-weapons, all named in Ref, wait only for a save (SOTN-111), and one of Chrono Cross's items has the game's own name (CC-28) */
            const allowed: Record<string, readonly string[]> = { 'breath-of-fire-iv': BOF4_NAMED_IN_ORDER, 'final-fantasy-vii': FF7_NAMED_ANYWAY, 'castlevania-sotn': SOTN_SUBWEAPONS.map(w => w.label), 'chrono-cross': [pack.title], 'resident-evil-2': RE2_NAMED_ANYWAY, 'metal-gear-solid': MGS_NAMED_ANYWAY, 'resident-evil-1': RE1_NAMED_ANYWAY, suikoden: SUIKODEN_NAMED_ANYWAY, 'suikoden-ii': SUIKODEN2_NAMED_ANYWAY, 'final-fantasy-viii': FF8_NAMED_ANYWAY };
            const allowedNames = allowed[pack.id] ?? [];
            const asDrawn: Record<string, typeof withoutSafeNames> = { 'castlevania-sotn': withStepsHeldByCastle, 'final-fantasy-vii': withoutSafeNames, 'silent-hill': withoutShSafeNames, 'final-fantasy-ix': withoutFf9SafeNames, suikoden: withoutSuikodenAsked, 'suikoden-ii': withoutSuikoden2Asked, 'final-fantasy-viii': withoutFf8SafeNames, 'final-fantasy-iv': withoutFfivSafeNames };
            const checked = asDrawn[pack.id]?.(pack.catalogue) ?? pack.catalogue;
            expect(spoilerProblems(checked, { allowedNames }), pack.id).toEqual([]);
        }
    } finally {
        fs.rmSync(out, { recursive: true, force: true });
    }
}, 120_000);
