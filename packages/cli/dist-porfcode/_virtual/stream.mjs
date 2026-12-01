import { getDefaultExportFromCjs } from './_commonjsHelpers.mjs';
import { __require as requireStream } from '../node_modules/.bun/ws@8.21.0/node_modules/ws/lib/stream.mjs';

var streamExports = requireStream();
const stream = /*@__PURE__*/getDefaultExportFromCjs(streamExports);

export { stream as default };
