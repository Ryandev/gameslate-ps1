import fs from 'node:fs';

/*
 * Test support: reads a game README's `## Caveats` bullets and `### Untracked` table rows, so each
 * game's test can require its "(untested)" lines (HONEST-01) and a row per group still off
 * (HONEST-02). Only tests import it; the bundle takes what `live.ts` imports.
 */

export function readReadme(readmeUrl: URL): string {
    return fs.readFileSync(readmeUrl, 'utf8');
}

/** The Caveats bullets, each without its leading "- "; throws unless the section sits before
 * Limitations and links to it. */
export function caveatsIn(readme: string): string[] {
    const start = readme.indexOf('\n## Caveats\n');
    const end = readme.indexOf('\n## Limitations\n');
    if (start < 0) throw new Error('the README has no "## Caveats" section');
    if (end < start) throw new Error('"## Caveats" must come before "## Limitations"');
    const section = readme.slice(start, end);
    if (!section.includes('](#limitations)'))
        throw new Error('"## Caveats" must link to #limitations');
    return section.split('\n- ').slice(1).map(item => item.trim());
}

/** The one Caveats bullet whose bold topic matches, or throws naming the topic. */
export function caveatAbout(readme: string, topic: string): string {
    const found = caveatsIn(readme).filter(item => item.startsWith(`**${topic}`));
    if (found.length !== 1)
        throw new Error(`expected one Caveats line about "${topic}", found ${found.length}`);
    return found[0] ?? '';
}

/** The groups the `### Untracked` table names, from its "| `group` |" rows. */
export function untrackedGroupsIn(readme: string): string[] {
    const start = readme.indexOf('### Untracked');
    if (start < 0) throw new Error('the README has no "### Untracked" table');
    const rest = readme.slice(start);
    const next = rest.slice(1).search(/\n#{2,3} /);
    const table = next < 0 ? rest : rest.slice(0, next + 1);
    return [...table.matchAll(/^\| `([a-zA-Z0-9]+)` \|/gm)].map(m => m[1] ?? '');
}
