import type { PluginModule } from '@gameslate/sdk/plugin';
import { ccPack } from './chrono-cross/pack.js';
import { ccSource } from './chrono-cross/source.js';
import { lomPack } from './legend-of-mana/pack.js';
import { lomSource } from './legend-of-mana/source.js';
import { vsPack } from './vagrant-story/pack.js';
import { vsSource } from './vagrant-story/source.js';

const plugin: PluginModule = {
    id: 'ps1',
    packs: [ccPack, vsPack, lomPack],
    sources: [ccSource, vsSource, lomSource],
};
export default plugin;
