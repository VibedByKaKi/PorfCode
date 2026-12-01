import { getDefaultExportFromCjs } from './_commonjsHelpers.mjs';
import { __require as requireFuzzysort } from '../node_modules/.bun/fuzzysort@3.1.0/node_modules/fuzzysort/fuzzysort.mjs';

var fuzzysortExports = requireFuzzysort();
const fuzzysort = /*@__PURE__*/getDefaultExportFromCjs(fuzzysortExports);

export { fuzzysort as default, fuzzysortExports as f };
