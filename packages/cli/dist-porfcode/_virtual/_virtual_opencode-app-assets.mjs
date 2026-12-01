import { readFileSync } from 'node:fs';
import path__default from 'node:path';

const _virtual_opencodeAppAssets = () =>
  readFileSync(path__default.join(process.env.OPENCODE_NODE_ASSETS_DIR, "app-archive.bin"));

export { _virtual_opencodeAppAssets as default };
