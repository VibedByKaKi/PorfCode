import { define } from '../../../../../plugin/src/effect/plugin.mjs';
import { key } from './claude/accounts.mjs';
import { real } from './claude/io.mjs';
import { registry } from './claude/sessions.mjs';
import { make as make$1 } from './claude/status.mjs';
import { register as register$2 } from './aisdk.mjs';
import { register as register$4 } from './instructions.mjs';
import { register as register$1 } from './integration.mjs';
import { connection, configDirs, register } from './provider.mjs';
import { register as register$3 } from './session.mjs';
import { register as register$5 } from './websearch.mjs';
import '../../../../../util/src/process.mjs';
import '../../../environment/files.mjs';
import { Service } from '../../../environment/environment.mjs';
import { fn, serviceOption, andThen, forkScoped, gen, option } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isSome } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { runForEach } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';

const ID = "opencode.provider.claude-agent";
const make = (io, registry$1 = registry()) => define({
  id: ID,
  effect: fn("ClaudeAgent.Plugin")(function* (ctx) {
    const environment = yield* serviceOption(Service);
    const remote = isSome(environment) && !environment.value.local;
    if (remote) return;
    const status = yield* make$1(
      io,
      () => connection(ctx),
      () => configDirs(ctx)
    );
    const sessions = yield* registry$1.attach({ io, status, storage: ctx.storage, directory: ctx.location.directory });
    yield* ctx.event.subscribe({
      types: [
        "session.execution.succeeded",
        "session.execution.failed",
        "session.execution.interrupted",
        "session.deleted"
      ]
    }).pipe(
      runForEach((event) => {
        if (event.type !== "session.deleted") return sessions.idle(event.data.sessionID);
        return andThen(
          sessions.remove(event.data.sessionID),
          ctx.storage.remove(key(event.data.sessionID))
        );
      }),
      forkScoped({ startImmediately: true })
    );
    yield* ctx.session.hook(
      "experimental.idle",
      (event) => gen(function* () {
        if (event.background.length > 0) return;
        const session = yield* ctx.session.get({ sessionID: event.sessionID }).pipe(option);
        if (isSome(session) && session.value.parentID) yield* sessions.retire(event.sessionID);
      })
    );
    yield* register(ctx, status, io);
    yield* register$1(ctx, status);
    yield* register$2(ctx, sessions);
    yield* register$3(ctx);
    yield* register$4(ctx);
    yield* register$5(ctx, io);
  })
});
const ClaudeAgentPlugin = make(real);

export { ClaudeAgentPlugin, ID, make };
