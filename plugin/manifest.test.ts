import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseSupportFile, type GamePack } from '@mabelguide/sdk';
import assets from './assets.js';
import plugin from './live.js';

interface Manifest {
    name: string;
    version: string;
    sdkApi: number;
    games: {
        id: string;
        mapsSince?: string;
        inputs?: { folders: string[]; extensions?: string[] }[];
        builds?: { id: string; name: string; kind?: string; sha1?: string; sha1s?: string[] }[];
    }[];
}
const manifest: Manifest = JSON.parse(
    fs.readFileSync(new URL('./manifest.json', import.meta.url), 'utf8'),
);
const pkg: { version: string } = JSON.parse(
    fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
);
const repoReadme = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8');

const REQUIRED_HEADINGS = [
    '## Builds & Asset Extraction',
    '## Map',
    '## Vitals, Inventory, Missions & Reference',
    '## Limitations',
    '## Verification',
];

const showsRomPictures = (pack: GamePack) =>
    pack.theme?.tabIcons !== undefined ||
    [...pack.catalogue.counters, ...pack.catalogue.items].some(c => c.icon !== undefined);

interface SupportRecord {
    gameId: string | undefined;
    buildIds: string[];
    mapStatus: string | undefined;
    icons: string | undefined;
    /** the README without the YAML it may start with */
    body: string;
}

/* A game's support record: its support.json, or the YAML at the top of its README where the game
 * hasn't moved yet. A README with both would leave two records to disagree, so that is refused. */
function readSupportRecord(dir: URL): SupportRecord {
    const md = fs.readFileSync(new URL('README.md', dir), 'utf8');
    const yaml = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(md);
    const file = new URL('support.json', dir);
    if (fs.existsSync(file)) {
        expect(yaml, `${dir.pathname} has a support.json, so its README has no YAML`).toBeNull();
        const record = parseSupportFile(fs.readFileSync(file, 'utf8'));
        return {
            gameId: record.gameId,
            buildIds: record.builds.map(b => b.id),
            mapStatus: record.map.status,
            icons: record.icons,
            body: md,
        };
    }
    expect(yaml, `${dir.pathname} has a support.json or YAML in its README`).not.toBeNull();
    const [, fm = '', body = ''] = yaml ?? [];
    return {
        gameId: /^gameId:\s*(\S+)\s*$/m.exec(fm)?.[1],
        buildIds: [...fm.matchAll(/^\s*- id:\s*(\S+)\s*$/gm)].map(m => m[1] ?? ''),
        mapStatus: /^\s*status:\s*(\S+)\s*$/m.exec(fm)?.[1],
        icons: /^\s*icons:\s*(\S+)\s*$/m.exec(fm)?.[1],
        body,
    };
}

/* a word in capitals with no lower case ("N64", "PS1", "GC") is an abbreviation */
const ABBREVIATION = /^(?=.*[A-Z])[A-Z0-9]{2,}$/;

describe('plugin manifest', () => {
    /* The first release whose maps and pictures for a game come out as today's (core SETTINGS-151): a player
     * who built them since isn't asked again. The releasing tool raises it when a game's maps change, so each
     * row is the earliest it may say: any earlier, and old maps would read as current. */
    it.each([
        ['chrono-cross', '0.4.47'],
        ['vagrant-story', '0.4.50'],
        ['legend-of-mana', '0.4.46'],
        ['castlevania-sotn', '0.4.58'],
        ['final-fantasy-tactics', '0.4.50'],
        ['chrono-trigger', '0.4.46'],
        ['xenogears', '0.4.50'],
        ['final-fantasy-vii', '0.4.69'],
        ['silent-hill', '0.8.0'],
        ['resident-evil-2', '0.10.0'],
        ['final-fantasy-ix', '0.13.2'],
        ['final-fantasy-viii', '0.15.0'],
        ['metal-gear-solid', '0.13.2'],
        ['suikoden', '0.15.0'],
        ['suikoden-ii', '0.18.0'],
        ['final-fantasy-iv', '0.19.0'],
        ['breath-of-fire-iv', '0.20.0'],
    ])('says %s’s maps come out the same since %s or a later release', (id, earliest) => {
        const since = manifest.games.find(g => g.id === id)?.mapsSince;
        expect(since).toMatch(/^\d+\.\d+\.\d+$/);
        const byNumber = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true });
        expect(byNumber(String(since), earliest)).toBeGreaterThanOrEqual(0);
        expect(byNumber(manifest.version, String(since))).toBeGreaterThanOrEqual(0);
    });

    it('says it of every game that builds maps', () => {
        const unsaid = manifest.games.filter(g => assets.extractors.has(g.id) && !g.mapsSince);
        expect(unsaid.map(g => g.id)).toEqual([]);
    });

    /* `name` heads the plugin's card in Settings: what the player knows it as, the console in full
     * or the game or port, with no bracketed note and no bare abbreviation (the maintainer,
     * 2026-12-14: "N64 (emulator)" and "PlayStation (PS1)" sat beside "GameCube") */
    it('is named as the player knows it', () => {
        expect(manifest.name).not.toMatch(/[()[\]{}]/);
        expect(manifest.name.split(/\s+/).filter(w => ABBREVIATION.test(w))).toEqual([]);
    });

    /* ChimeraOS's /usr/bin/ps1 sets CONTENT_DIR to ~/.local/share/chimera/content/ps1 */
    it("offers ChimeraOS's PS1 content folder for every disc input", () => {
        const inputs = manifest.games.flatMap(g => g.inputs ?? []);
        expect(inputs.length).toBeGreaterThan(0);
        for (const input of inputs) {
            expect(input.folders).toContain('~/.local/share/chimera/content/ps1');
        }
    });

    it('SOURCE-01: names the PSX disc file types every input takes', () => {
        for (const input of manifest.games.flatMap(g => g.inputs ?? [])) {
            expect(input.extensions).toEqual(['.bin', '.cue', '.iso', '.img']);
        }
    });

    it('gives every game the assets module builds a disc input to build from', () => {
        for (const gameId of assets.extractors.keys()) {
            const game = manifest.games.find(g => g.id === gameId);
            expect(game?.inputs?.length ?? 0, gameId).toBeGreaterThan(0);
        }
    });

    it('carries the package version (the release checks the tag against both)', () => {
        expect(manifest.version).toBe(pkg.version);
    });

    it("lists exactly the builds each game's sources read, pinned as contract 5 disc images", () => {
        expect(manifest.sdkApi).toBe(5);
        for (const game of manifest.games) {
            const read = plugin.sources
                .filter(s => s.gameId === game.id)
                .flatMap(s => [...s.supportedBuildIds.keys()]);
            expect((game.builds ?? []).map(b => b.id).sort(), game.id).toEqual(read.sort());
            for (const build of game.builds ?? []) {
                expect(build.kind, `${game.id} ${build.id} kind`).toBe('image');
                const listed = build.sha1s ?? [build.sha1];
                expect(listed.length, `${game.id} ${build.id} sha1s`).toBeGreaterThan(0);
                for (const sha1 of listed) expect(sha1, `${game.id} ${build.id} sha1`).toMatch(/^[0-9a-f]{40}$/);
            }
        }
    });

    it('SKIN-03: ships a schema-aligned per-game README and summary row for every game', () => {
        const tableMatch =
            /<!-- mabel:support-table:start -->([\s\S]*?)<!-- mabel:support-table:end -->/.exec(
                repoReadme,
            );
        expect(tableMatch).not.toBeNull();
        const tableBlock = tableMatch?.[1] ?? '';

        for (const game of manifest.games) {
            const relPath = `plugin/${game.id}/README.md`;
            const record = readSupportRecord(new URL(`./${game.id}/`, import.meta.url));
            expect(record.gameId, `${game.id} record`).toBe(game.id);

            const sources = plugin.sources.filter(s => s.gameId === game.id);
            for (const source of sources) {
                for (const buildId of source.supportedBuildIds.keys()) {
                    expect(record.buildIds, `${game.id} builds`).toContain(buildId);
                }
            }
            if (record.mapStatus === 'done' || record.mapStatus === 'partial') {
                const hasMapCap = sources.some(s => s.capabilities.includes('map_2d'));
                expect(hasMapCap, `${game.id} source declares map_2d`).toBe(true);
            }

            const pack = plugin.packs.find(p => p.id === game.id);
            expect(pack, `${game.id} has a pack`).toBeDefined();
            expect(record.icons, `${game.id} icons`).toBe(
                pack && showsRomPictures(pack) ? 'rom' : 'none',
            );

            let lastPos = -1;
            for (const heading of REQUIRED_HEADINGS) {
                const idx = record.body.indexOf(heading);
                expect(idx, `${relPath} missing ${heading}`).toBeGreaterThan(lastPos);
                lastPos = idx;
            }
            expect(tableBlock).toContain(`(${relPath})`);
        }
    });
});
