import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

/*
 * The app refuses a disc whose sha1 isn't pinned, and our own copy of a disc isn't always the standard one: Final Fantasy VII,
 * Silent Hill, Resident Evil 2 and Suikoden were each pinned from a copy that differed from it. So each build has the standard
 * copy's sha1 here, and its manifest pins it beside ours or a line says why not (docs/specs/discs.md).
 *
 * The sums are facts from Redump's list, as libretro-database copies it (metadat/redump/Sony - PlayStation.dat at f534a9bf1652,
 * CC-BY-SA-4.0). A disc of several tracks has its first track's: a standard copy is one .bin a track, and the app sums the
 * first one its .cue names. Resident Evil 1 and 2 and Symphony of the Night have such discs.
 */
const STANDARD: Readonly<Record<string, string>> = {
    'SLUS-01041.3d7086f2': '91ce7726d264111c068a0bee89784f6ebd42ac54',
    'SLUS-01080.3d7086f2': '0ad65d093b36ae9ecf02aa9abb15952503cb5adf',
    'SLUS-01040.130240e8': '38c63db6c49a06b91d87cd5a4e31b1ec68fe212c',
    'SLUS-01013.f8c50409': 'c1b536c99f0d390584eb30462a7e37f2bbef3902',
    'SLUS-00067.f9c90ea5': 'f967119e006695a59a6442237f9fc7c7811cf7bf',
    'SCUS-94221.62bf6c0a': '2b5d4db3229cdc7bbd0358b95fcba33dddae8bba',
    'SLUS-01363.12d8bb23': 'd169c65f4d2ed543ac9bcb961e429c04a2674f28',
    'SLUS-00664.25adc86e': '12db8ccb93516c391630f046a143762337cc21f4',
    'SLUS-00669.f566b6af': '0a4c56e6c64db11f8eada43545c2af08e948665c',
    'SCUS-94163.580ff3b7': '1f890164ac4daeba07def64bb5b636bfaa1d3ab9',
    'SCUS-94164.580ff3b7': '9b8456c661722b032e24f2596840b06ea5cbdd46',
    'SCUS-94165.580ff3b7': '0d9614fcd1288bbff2c53e690c6f626d3ac28fd0',
    'SLUS-00892.0c172592': '5028a4f815a50d6ffe16f9c3e44ec6235a81f3f5',
    'SLUS-00908.0c172592': '2af26ce916c1b5bbb74fbacb0a8ca1a5171dc510',
    'SLUS-00909.0c172592': '9417003499803d9a9c3d26783570a967b0e4fba2',
    'SLUS-00910.0c172592': '68a3e8e96eb63018f728014a8044959bcb1b2272',
    'SLUS-01251.44df2df8': '4bbd0132b25ee1cc436b45f2a665a21db0d6e9b4',
    'SLUS-01295.44df2df8': 'afdfe5f846909d7dfbee03cd09175ba76d31b070',
    'SLUS-01296.44df2df8': 'eb85348d88fce2c76bf6f3b616f54242878f5a46',
    'SLUS-01297.44df2df8': '3392de8f304bc05ed7c845c1eb6d91b4021ecd2b',
    'SLUS-00707.1c2b2258': '34278d31d9b9b12b3b5db5e45bcbe548991ecbc7',
    'SLUS-00594.b8fabd8e': '848fcd22794526bfd093030c6d6ae6b632d87e4b',
    'SLUS-00776.b8fabd8e': '48be04a1310cb53fb46e2d2865f39ed9be95be9b',
    'SLUS-00747.437c968a': '08fbc01ae9c3d47aa93d2a99d69fa67a54e4982b',
    'SLUS-00421.d2ff1b37': '289af72d48c8758bca46b7fedef97a88ea376bde',
    'SLUS-00592.666d3824': 'd18e962d473a3e0f42315115f7c3e11912e0694d',
    'SLUS-00923.54c92e07': 'c5993ac3ea6efb4181554aa32d8749a7f728a7ad',
    'SLUS-00292.6050fac7': '266be2ffcabffb83431cc8b68694e43adada48d8',
    'SCUS-94228.c56eb4ee': 'cf3ce6bedeb89dfbc40990336180f3b9b0f40d9f',
    'SLUS-00958.9eaa9ae8': '123ad3a15b3f634afd2ba0144405f9d156417907',
    'SLUS-01360.29b021c5': 'a84f64d3281b8b5122536a8954629629d0efd9a5',
    'SCUS-94425.cdc0917c': 'b3a28f8c5ec02dfbd1f9bd47adbe1d75186a5d3f',
    'SLUS-00708.3773b4d3': 'a7b4a52966db2576995c7b8236ca6d472dc33bcb',
    'SLUS-01324.33c88cff': '24be71b32aeb52a930bc08dccda5db61e904de8a',
};

/** Why a build's standard copy isn't pinned, in one line. Each goes once it is. */
const NOT_PINNED: Readonly<Record<string, string>> = {};

const ManifestSchema = z.object({
    games: z.array(
        z.object({
            id: z.string(),
            builds: z.array(
                z.object({
                    id: z.string(),
                    kind: z.string(),
                    sha1: z.string().optional(),
                    sha1s: z.array(z.string()).optional(),
                }),
            ),
        }),
    ),
});
type Manifest = z.infer<typeof ManifestSchema>;
type Words = Readonly<Record<string, string>>;

/** The disc builds whose standard copy would be refused with nothing said, and the excuses that no longer hold. */
export function discProblems(manifest: Manifest, standard: Words, notPinned: Words): string[] {
    return manifest.games.flatMap(game =>
        game.builds
            .filter(b => b.kind === 'image')
            .flatMap(b => {
                const sum = standard[b.id];
                const why = notPinned[b.id];
                if (sum === undefined) return [`${game.id} ${b.id}: no standard sum here`];
                const isPinned = [...(b.sha1s ?? []), b.sha1].includes(sum);
                if (isPinned) return why === undefined ? [] : [`${game.id} ${b.id}: pinned, and still excused`];
                return why === undefined ? [`${game.id} ${b.id}: the standard copy ${sum} is refused`] : [];
            }),
    );
}

const OURS = 'a'.repeat(40);
const LISTED = 'b'.repeat(40);
const manifestOf = (build: { sha1?: string; sha1s?: string[] }): Manifest => ({
    games: [{ id: 'g', builds: [{ id: 'X.1', kind: 'image', ...build }] }],
});

describe('standard discs', () => {
    it.each([
        ['the standard copy pinned alone', { sha1: LISTED }, {}, []],
        ['both pinned', { sha1s: [OURS, LISTED] }, {}, []],
        ['ours alone', { sha1: OURS }, {}, [`g X.1: the standard copy ${LISTED} is refused`]],
        ['ours alone, and why', { sha1s: [OURS] }, { 'X.1': 'damaged' }, []],
        ['pinned, with an excuse left', { sha1s: [OURS, LISTED] }, { 'X.1': 'damaged' }, ['g X.1: pinned, and still excused']],
    ])('DISC-01: %s', (_, build, notPinned, problems) => {
        expect(discProblems(manifestOf(build), { 'X.1': LISTED }, notPinned)).toEqual(problems);
    });

    it('DISC-01: a build nobody looked up is a problem, and a program is not a disc', () => {
        expect(discProblems(manifestOf({ sha1: OURS }), {}, {})).toEqual(['g X.1: no standard sum here']);
        const program = { games: [{ id: 'g', builds: [{ id: 'X.1', kind: 'program' }] }] };
        expect(discProblems(program, {}, {})).toEqual([]);
    });

    it('DISC-01: every disc of this plugin has its standard copy pinned, or a line saying why not', () => {
        const manifest = ManifestSchema.parse(
            JSON.parse(fs.readFileSync(new URL('./manifest.json', import.meta.url), 'utf8')),
        );
        expect(discProblems(manifest, STANDARD, NOT_PINNED)).toEqual([]);
        expect(Object.values(STANDARD).filter(s => !/^[0-9a-f]{40}$/.test(s))).toEqual([]);
    });
});
