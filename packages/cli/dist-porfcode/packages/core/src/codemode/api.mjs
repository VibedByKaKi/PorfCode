import * as CodeModeApi from "./api.mjs";
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { succeed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { Service as Service$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { fail, succeed as succeed$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

class Service extends Service$1()("@opencode/CodeModeApi") {
}
const failing = (message) => ({ fetch: () => fail(new Error(message)) });
const unavailable = failing("opencode:// URLs are unavailable in this environment.");
const disabled = failing(
  'opencode:// URLs are off. In a local or dev build, enable them with OPENCODE_FLAGS=opencode_api or "experimental": { "opencode_api": true }.'
);
const node = makeGlobalNode({
  service: Service,
  layer: succeed(Service, unavailable),
  deps: []
});
function path(raw, sessionID) {
  const parsed = URL.parse(raw);
  if (!parsed || !raw.startsWith("opencode:///") || !parsed.pathname.startsWith("/api/"))
    return fail(
      new TypeError(`Invalid opencode URI "${raw}": use opencode:///api/..., for example "opencode:///api/session".`)
    );
  const pathname = parsed.pathname.replace(/^\/api\/session\/current(?=\/|$)/, `/api/session/${sessionID}`);
  return succeed$1(`${pathname}${parsed.search}`);
}

export { Service, disabled, node, path, unavailable };
