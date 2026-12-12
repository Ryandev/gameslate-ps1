import type { PluginModule } from '@gameslate/sdk/plugin';
import { ccPack } from './chrono-cross/pack.js';
import { ccSource } from './chrono-cross/source.js';

const plugin: PluginModule = {
    id: 'psx',
    packs: [ccPack],
    sources: [ccSource],
};
export default plugin;
