import * as LocationServiceMap from "./location-service-map.mjs";
import { unbound } from '../../util/src/effect/layer-node.mjs';
import { tags } from '../../util/src/effect/app-node.mjs';
import { AbsolutePath } from '../../schema/src/schema.mjs';
import path__default from 'path';
import './location.mjs';
import { Service as Service$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { unwrap } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { map, fnUntraced, forEach, scoped, asVoid, exit, failCause, logInfo } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isFailure } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { Ref } from '../../schema/src/location.mjs';

class Service extends Service$1()("@opencode/example/LocationServiceMap") {
  static get(ref) {
    return unwrap(map(Service, (locations) => locations.get(ref)));
  }
}
const node = unbound(Service, tags.values.global);
const settle = fnUntraced(function* (builds) {
  const results = yield* forEach(builds, (build) => scoped(build).pipe(asVoid, exit), {
    concurrency: "unbounded"
  });
  const failure = results.find(isFailure);
  if (failure) return yield* failCause(failure.cause);
  yield* logInfo("location services reloaded", { count: builds.length });
});
function canonical(ref) {
  const flavor = process.platform === "win32" && !ref.directory.startsWith("/") ? path__default.win32 : path__default.posix;
  const normalized = flavor.normalize(ref.directory);
  const trailing = normalized.endsWith(flavor.sep) && normalized.length > flavor.parse(normalized).root.length;
  return Ref.make({
    directory: AbsolutePath.make(trailing ? normalized.slice(0, -1) : normalized),
    workspaceID: ref.workspaceID
  });
}

export { Service, canonical, node, settle };
