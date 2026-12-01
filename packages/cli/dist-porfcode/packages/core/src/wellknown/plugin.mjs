import * as WellKnownPlugin from "./plugin.mjs";
import { define } from '../../../plugin/src/effect/plugin.mjs';
import { Service } from '../bus.mjs';
import { Service as Service$1, Event } from '../wellknown.mjs';
import { fn, orDie, forkScoped } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { runForEach } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';

const Plugin = define({
  id: "opencode.wellknown",
  effect: fn(function* (ctx) {
    const bus = yield* Service;
    const wellknown = yield* Service$1;
    yield* wellknown.entries().pipe(orDie);
    yield* ctx.integration.transform((editor) => {
      wellknown.snapshot().forEach((entry) => {
        if (!entry.manifest.auth) return;
        editor.update(entry.integrationID, (integration) => {
          integration.name = new URL(entry.origin).hostname;
        });
        editor.method.update({
          integrationID: entry.integrationID,
          method: {
            id: "login",
            type: "command",
            label: "Log in",
            command: [...entry.manifest.auth.command]
          }
        });
      });
    });
    yield* bus.subscribe(Event.Updated).pipe(
      runForEach(() => ctx.integration.reload()),
      forkScoped({ startImmediately: true })
    );
  })
});

export { Plugin };
