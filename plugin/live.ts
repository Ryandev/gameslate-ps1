import type { PluginModule } from '@gameslate/sdk/plugin';
import { ccPack } from './chrono-cross/pack.js';
import { ccSource } from './chrono-cross/source.js';
import { vsPack } from './vagrant-story/pack.js';
import { vsSource } from './vagrant-story/source.js';

const plugin: PluginModule = {
    id: 'psx',
    packs: [ccPack, vsPack],
    sources: [ccSource, vsSource],
};
export default plugin;
