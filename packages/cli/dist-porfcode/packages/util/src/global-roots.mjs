import os__default from 'os';
import path__default from 'path';

const home = os__default.homedir();
const data = process.env.XDG_DATA_HOME || (home ? path__default.join(home, ".local", "share") : void 0);
const cache = process.env.XDG_CACHE_HOME || (home ? path__default.join(home, ".cache") : void 0);
const config = process.env.XDG_CONFIG_HOME || (home ? path__default.join(home, ".config") : void 0);
const state = process.env.XDG_STATE_HOME || (home ? path__default.join(home, ".local", "state") : void 0);
function roots(app) {
  return {
    data: path__default.join(data, app),
    cache: path__default.join(cache, app),
    config: path__default.join(config, app),
    state: path__default.join(state, app),
    tmp: path__default.join(os__default.tmpdir(), app)
  };
}

export { roots };
