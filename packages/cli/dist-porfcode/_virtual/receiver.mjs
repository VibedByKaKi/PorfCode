import { getDefaultExportFromCjs } from './_commonjsHelpers.mjs';
import { __require as requireReceiver } from '../node_modules/.bun/ws@8.21.0/node_modules/ws/lib/receiver.mjs';

var receiverExports = requireReceiver();
const receiver = /*@__PURE__*/getDefaultExportFromCjs(receiverExports);

export { receiver as default };
