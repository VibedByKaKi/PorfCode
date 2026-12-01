import { ndJsonStream } from '../../../../../node_modules/.bun/@agentclientprotocol_sdk@1.6.0_969a6d035afea0f4/node_modules/@agentclientprotocol/sdk/dist/acp.mjs';
import '../../../../client/src/effect/generated/client-error.mjs';
import '../../../../protocol/src/client.mjs';
import { make } from '../../../../client/src/effect/client.mjs';
import '../../../../schema/src/agent.mjs';
import '../../../../schema/src/command.mjs';
import '../../../../schema/src/config.mjs';
import '../../../../schema/src/credential.mjs';
import '../../../../schema/src/event.mjs';
import '../../../../schema/src/event-log.mjs';
import '../../../../schema/src/filesystem.mjs';
import '../../../../schema/src/form.mjs';
import '../../../../schema/src/integration.mjs';
import '../../../../schema/src/location.mjs';
import '../../../../schema/src/model.mjs';
import '../../../../schema/src/permission.mjs';
import '../../../../schema/src/permission-saved.mjs';
import '../../../../schema/src/project.mjs';
import '../../../../schema/src/worktree.mjs';
import '../../../../schema/src/vcs.mjs';
import '../../../../schema/src/provider.mjs';
import '../../../../schema/src/pty.mjs';
import '../../../../schema/src/question.mjs';
import '../../../../schema/src/reference.mjs';
import '../../../../schema/src/websearch.mjs';
import '../../../../schema/src/schema.mjs';
import '../../../../schema/src/session.mjs';
import '../../../../schema/src/session-inbox.mjs';
import '../../../../schema/src/session-message.mjs';
import '../../../../schema/src/skill.mjs';
import '../../../../schema/src/prompt.mjs';
import '../../../../schema/src/prompt-input.mjs';
import { Service } from '../../../../client/src/effect/service.mjs';
import { KilledBySignal } from '../../../../util/src/cross-spawn-spawner.mjs';
import { Writable } from 'node:stream';
import { connect } from '../../acp/agent.mjs';
import { Commands } from '../commands.mjs';
import { handler } from '../../framework/runtime.mjs';
import { start } from '../../services/standalone.mjs';
import { MessageTooLargeError } from '../../../../../node_modules/.bun/@agentclientprotocol_sdk@1.6.0_969a6d035afea0f4/node_modules/@agentclientprotocol/sdk/dist/stream-limits.mjs';
import { fn, promise, provideServiceEffect, map, provide, raceFirst, match, sync } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { none } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { HttpClient, mapRequest } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { setHeaders } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';
import { layer } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/FetchHttpClient.mjs';

const acp = handler(
  Commands.commands.acp,
  fn("cli.acp")(function* (input) {
    if (input.login) {
      const login = yield* promise(() => import('./auth/login.mjs'));
      return yield* login.default({
        target: none(),
        method: none(),
        answer: []
      });
    }
    process.env.OPENCODE_CLIENT = "acp";
    const endpoint = yield* start();
    const client = yield* make({ baseUrl: endpoint.url }).pipe(
      provideServiceEffect(
        HttpClient,
        HttpClient.pipe(
          map(mapRequest(setHeaders(Service.headers(endpoint) ?? {})))
        )
      ),
      provide(layer)
    );
    const connection = yield* connect(client, ndJsonStream(Writable.toWeb(process.stdout), Bun.stdin.stream()));
    const failure = yield* raceFirst(
      promise(() => connection.closed).pipe(
        map(
          () => connection.signal.reason instanceof MessageTooLargeError ? `incoming message exceeded the ${connection.signal.reason.maxMessageBytes / 1024 / 1024} MiB limit` : void 0
        )
      ),
      endpoint.exited.pipe(
        match({
          onSuccess: (code) => `code ${code}`,
          onFailure: (error) => error.cause instanceof KilledBySignal ? `signal ${error.cause.signal}` : error.message
        }),
        map((reason) => `server exited unexpectedly (${reason})`)
      )
    );
    yield* sync(() => {
      if (failure) process.stderr.write(`opencode acp: ${failure}
`);
      process.exit(failure ? 1 : 0);
    });
  })
);

export { acp as default };
