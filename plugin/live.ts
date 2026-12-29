import type { PluginModule } from '@gameslate/sdk/plugin';
import { sotnPack } from './castlevania-sotn/pack.js';
import { sotnSource } from './castlevania-sotn/source.js';
import { ccPack } from './chrono-cross/pack.js';
import { ccSource } from './chrono-cross/source.js';
import { ctPack } from './chrono-trigger/pack.js';
import { ctSource } from './chrono-trigger/source.js';
import { ff7Pack } from './final-fantasy-vii/pack.js';
import { ff7Source } from './final-fantasy-vii/source.js';
import { fftPack } from './final-fantasy-tactics/pack.js';
import { fftSource } from './final-fantasy-tactics/source.js';
import { lomPack } from './legend-of-mana/pack.js';
import { lomSource } from './legend-of-mana/source.js';
import { shPack } from './silent-hill/pack.js';
import { shSource } from './silent-hill/source.js';
import { vsPack } from './vagrant-story/pack.js';
import { vsSource } from './vagrant-story/source.js';
import { xenogearsPack } from './xenogears/pack.js';
import { xenogearsSource } from './xenogears/source.js';

const plugin: PluginModule = {
    id: 'ps1',
    packs: [ccPack, vsPack, lomPack, sotnPack, fftPack, ctPack, xenogearsPack, ff7Pack, shPack],
    sources: [ccSource, vsSource, lomSource, sotnSource, fftSource, ctSource, xenogearsSource, ff7Source, shSource],
};
export default plugin;
