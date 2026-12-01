import * as Global from "./global.mjs";
import path__default from 'path';
import Se__default from 'fs';
import os__default from 'os';
import { roots } from './global-roots.mjs';
import { Flock } from './flock.mjs';
import { makeGlobalNode } from './effect/app-node.mjs';
import { Service as Service$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { suspend, gen, promise } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const app = "opencode";
const { data, cache, config, state, tmp } = roots(app);
const paths = {
  get home() {
    return process.env.OPENCODE_TEST_HOME ?? os__default.homedir();
  },
  data,
  bin: path__default.join(cache, "bin"),
  log: path__default.join(data, "log"),
  repos: path__default.join(data, "repos"),
  cache,
  config,
  state,
  tmp
};
const Path = paths;
Flock.setGlobal({ state });
class Service extends Service$1()("@opencode/Global") {
}
function make(input = {}) {
  return {
    home: Path.home,
    data: Path.data,
    cache: Path.cache,
    config: Path.config,
    state: Path.state,
    tmp: input.tmp ?? Path.tmp,
    bin: Path.bin,
    log: Path.log,
    repos: Path.repos,
    ...input
  };
}
const acquire = (input) => gen(function* () {
  const service = Service.of(make(input));
  yield* promise(
    () => Promise.all(
      [service.data, service.config, service.state, service.log, service.bin, service.repos, service.tmp].map(
        (directory) => Se__default.promises.mkdir(directory, { recursive: true })
      )
    )
  );
  const canonicalTmp = yield* promise(() => Se__default.promises.realpath(service.tmp));
  return Service.of({ ...service, tmp: input.tmp ?? canonicalTmp });
});
const layer = effect(
  Service,
  suspend(() => acquire({ config: process.env.OPENCODE_CONFIG_DIR ?? Path.config }))
);
const node = makeGlobalNode({ service: Service, layer, deps: [] });
const layerWith = (input) => effect(Service, acquire(input));

export { global as Global, Path, Service, layerWith, make, node };
