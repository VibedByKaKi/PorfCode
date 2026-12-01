import * as DriveManifest from "./manifest.mjs";
import { homedir } from 'node:os';
import { join, isAbsolute } from 'node:path';
import { PositiveInt } from '../../schema/src/schema.mjs';
import { fn, mapError } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { schema, String as String$1, withDefault } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Config.mjs';
import { FileSystem } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FileSystem.mjs';
import { String as String$2, makeFilter, TaggedError, Defect, optionalKey, Literals, decodeUnknownEffect, fromJsonString, Struct } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const InstanceName = String$2.check(
  makeFilter(
    (value) => /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(value) ? void 0 : "a valid Drive instance name"
  )
);
const Endpoint = String$2.check(
  makeFilter((value) => {
    if (!URL.canParse(value)) return "a loopback WebSocket endpoint with an explicit port";
    const endpoint = new URL(value);
    const port = Number(endpoint.port);
    return endpoint.protocol === "ws:" && endpoint.hostname === "127.0.0.1" && endpoint.port !== "" && Number.isInteger(port) && port >= 0 ? void 0 : "a loopback WebSocket endpoint with an explicit port";
  })
);
const AbsolutePath = String$2.check(
  makeFilter((value) => isAbsolute(value) ? void 0 : "an absolute path")
);
const Manifest = Struct({
  endpoints: Struct({
    ui: Endpoint,
    backend: Endpoint
  }),
  viewport: optionalKey(
    Struct({
      cols: PositiveInt,
      rows: PositiveInt
    })
  ),
  recording: optionalKey(
    Struct({
      timeline: AbsolutePath
    })
  )
});
class ResolveError extends TaggedError()("DriveManifest.ResolveError", {
  reason: Literals(["config", "not-found", "read", "decode"]),
  path: optionalKey(String$2),
  message: String$2,
  cause: Defect()
}) {
}
const defaults = {
  endpoints: {
    ui: "ws://127.0.0.1:40900",
    backend: "ws://127.0.0.1:40950"
  }
};
const decode = decodeUnknownEffect(fromJsonString(Manifest));
const configError = (cause) => new ResolveError({
  reason: "config",
  message: `Invalid Drive configuration: ${String(cause)}`,
  cause
});
const resolve = fn("DriveManifest.resolve")(function* () {
  const name = yield* schema(InstanceName, "OPENCODE_DRIVE").pipe(mapError(configError));
  if (name === "1") return defaults;
  const state = yield* String$1("XDG_STATE_HOME").pipe(
    withDefault(join(homedir(), ".local", "state")),
    mapError(configError)
  );
  const directory = yield* String$1("DRIVE_REGISTRY_DIR").pipe(
    withDefault(join(state, "opencode-drive", "instances")),
    mapError(configError)
  );
  const file = join(directory, `${name}.json`);
  const fs = yield* FileSystem;
  const contents = yield* fs.readFileString(file).pipe(
    mapError(
      (cause) => new ResolveError({
        reason: cause.reason._tag === "NotFound" ? "not-found" : "read",
        path: file,
        message: cause.reason._tag === "NotFound" ? `Drive manifest not found: ${file}` : `Failed to read Drive manifest: ${file}: ${cause.message}`,
        cause
      })
    )
  );
  return yield* decode(contents).pipe(
    mapError(
      (cause) => new ResolveError({
        reason: "decode",
        path: file,
        message: `Invalid Drive manifest: ${file}: ${cause.message}`,
        cause
      })
    )
  );
});

export { Manifest, ResolveError, defaults, resolve };
