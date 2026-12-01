import { tryPromise, repeat, ignore } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { spaced, upTo } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schedule.mjs';

const waitForPlugins = (client, directory) => tryPromise((signal) => client.plugin.list({ location: { directory } }, { signal })).pipe(
  repeat({
    until: (plugins) => plugins.data.length > 0,
    schedule: spaced("25 millis").pipe(upTo({ duration: "5 seconds" }))
  }),
  ignore
);

export { waitForPlugins };
