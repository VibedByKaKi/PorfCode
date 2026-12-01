import * as NpmConfig from "./npm-config.mjs";
import { fileURLToPath } from 'url';
import { tryPromise, orElseSucceed } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const load = (dir) => tryPromise({
  try: async () => {
    const { default: Config } = await import('../../../_virtual/index8.mjs').then(n => n.i);
    const { default: npmDefinitions } = await import('../../../_virtual/index9.mjs').then(n => n.i);
    const { definitions, flatten, nerfDarts, shorthands } = npmDefinitions;
    const config = new Config({
      // Resolved per call: on workerd import.meta.url is undefined and building
      // this URL at module scope fails startup validation; npm config never runs there.
      npmPath: fileURLToPath(new URL("..", import.meta.url)),
      cwd: dir,
      env: { ...process.env },
      argv: [process.execPath, process.execPath, "--prefix", dir],
      execPath: process.execPath,
      platform: process.platform,
      definitions,
      flatten,
      nerfDarts,
      shorthands,
      warn: false
    });
    await config.load();
    return config.flat;
  },
  catch: (cause) => cause
}).pipe(orElseSucceed(() => ({})));

export { load };
