import { getDefaultExportFromCjs } from './_commonjsHelpers.mjs';
import { __require as requireCrossSpawn } from '../node_modules/.bun/cross-spawn@7.0.6/node_modules/cross-spawn/index.mjs';

var crossSpawnExports = requireCrossSpawn();
const launch = /*@__PURE__*/getDefaultExportFromCjs(crossSpawnExports);

export { launch as default };
