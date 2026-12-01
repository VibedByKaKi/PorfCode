import { getDefaultExportFromCjs } from './_commonjsHelpers.mjs';
import { __require as requireSender } from '../node_modules/.bun/ws@8.21.0/node_modules/ws/lib/sender.mjs';

var senderExports = requireSender();
const sender = /*@__PURE__*/getDefaultExportFromCjs(senderExports);

export { sender as default };
