import { make } from '../../../../../client/src/promise/client.mjs';
import { Service } from '../../../../../client/src/effect/service.mjs';
import { EOL } from 'node:os';
import { Commands } from '../../commands.mjs';
import { handler as handler$1 } from '../../../framework/runtime.mjs';
import { resolve } from '../../../services/server-connection.mjs';
import { errorMessage } from '../../../util/error.mjs';
import { catch as catch_, sync, fn, tryPromise, promise, gen, option, provide } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrElse, isSome, isNone } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { make as make$1 } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';

const handler = fn("cli.session.list")(function* (input) {
  const server = yield* resolve();
  const client$1 = make({ baseUrl: server.endpoint.url, headers: Service.headers(server.endpoint) });
  const location = yield* tryPromise({
    try: (signal) => client$1.location.get({ location: { directory: process.cwd() } }, { signal }),
    catch: (cause) => cause
  });
  const page = yield* tryPromise({
    try: (signal) => client$1.session.list(
      {
        project: location.project.id,
        parentID: null,
        order: "desc",
        limit: getOrElse(input.maxCount, () => 100)
      },
      { signal }
    ),
    catch: (cause) => cause
  });
  if (input.format === "table" && page.data.length === 0) return;
  const output = (input.format === "json" ? JSON.stringify(
    page.data.map((session) => ({
      id: session.id,
      title: session.title,
      updated: session.time.updated,
      created: session.time.created,
      projectId: session.projectID,
      directory: session.location.directory
    })),
    null,
    2
  ) : formatList(page.data)) + EOL;
  const write = tryPromise(
    () => new Promise((resolve, reject) => {
      process.stdout.write(output, (error) => error ? reject(error) : resolve());
    })
  );
  if (!process.stdout.isTTY || isSome(input.maxCount) || input.format === "json") {
    yield* write;
    return;
  }
  const { AppProcess } = yield* promise(() => import('../../../../../util/src/process.mjs'));
  const { LayerNode } = yield* promise(() => import('../../../../../util/src/effect/layer-node.mjs'));
  const { ChildProcess } = yield* promise(() => import('../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/index.mjs'));
  yield* gen(function* () {
    const processService = yield* AppProcess.Service;
    const pager = yield* processService.spawn(
      ChildProcess.make(
        process.platform === "win32" ? "cmd" : "less",
        process.platform === "win32" ? ["/c", "more"] : ["-R", "-S"],
        {
          stdin: make$1(new TextEncoder().encode(output)),
          stdout: "inherit",
          stderr: "inherit"
        }
      )
    ).pipe(option);
    if (isNone(pager)) {
      yield* write;
      return;
    }
    yield* pager.value.exitCode;
  }).pipe(provide(LayerNode.compile(AppProcess.node)));
});
const list = handler$1(
  Commands.commands.session.commands.list,
  (input) => handler(input).pipe(
    catch_(
      (error) => sync(() => {
        process.stderr.write(errorMessage(error) + EOL);
        process.exitCode = 1;
      })
    )
  )
);
function formatList(sessions) {
  return sessions.map(
    (session) => [
      session.id,
      (session.title ?? "Untitled session").replace(/[\r\n\t]/g, " "),
      new Date(session.time.updated).toLocaleString()
    ].join("	")
  ).join(EOL);
}

export { list as default };
