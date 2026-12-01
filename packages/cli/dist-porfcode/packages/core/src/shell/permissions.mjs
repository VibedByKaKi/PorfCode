import * as ShellPermissions from "./permissions.mjs";
import { Path } from '../../../util/src/global.mjs';
import { externalDirectoryRequest } from '../file-access.mjs';
import { hasDeny } from '../permission/policy.mjs';
import { scan } from './parse.mjs';
import { fnUntraced, result, forEach } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isFailure } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';
import { TaggedError, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class UnverifiableError extends TaggedError()("ShellPermissions.UnverifiableError", {
  reason: String
}) {
  get message() {
    return `Portable shell scanner cannot analyze command: ${this.reason}. A shell deny rule is configured and the command cannot be checked against it; rewrite it without eval or other dynamic execution.`;
  }
}
const requests = fnUntraced(function* (access, input) {
  const scanned = yield* result(
    scan(input.command, input.program, input.target.absolute, {
      // The server's home is where a local `~` points, which a bare `os.homedir()` can miss.
      home: input.target.environment.local ? Path.home : null,
      path: input.target.environment.path
    })
  );
  if (isFailure(scanned)) {
    if (hasDeny(yield* input.policy, "shell"))
      return yield* new UnverifiableError({ reason: scanned.failure.reason });
    return [
      { action: "external_directory", resources: ["*"], save: void 0 },
      { action: "shell", resources: [input.command], save: void 0, metadata: { reason: scanned.failure.reason } }
    ];
  }
  const parsed = scanned.success;
  const directories = yield* forEach(
    parsed.directories,
    (directory) => access.resolve({ path: directory, base: input.target, kind: "directory" })
  );
  const external = externalDirectoryRequest([input.target, ...directories]);
  const command = parsed.commands.length > 0 || input.once ? {
    action: "shell",
    resources: parsed.commands.length > 0 ? parsed.commands.map((command2) => command2.resource) : [input.command],
    save: parsed.commands.map((command2) => command2.save)
  } : void 0;
  return [external, command].flatMap(
    (request) => request ? [{ ...request, save: input.once ? void 0 : request.save }] : []
  );
});

export { UnverifiableError, requests };
