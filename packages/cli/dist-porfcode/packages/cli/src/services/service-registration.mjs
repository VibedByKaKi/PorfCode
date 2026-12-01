import * as ServiceRegistration from "./service-registration.mjs";
import { Service } from '../../../client/src/effect/service.mjs';
import path__default from 'node:path';
import { OPENCODE_VERSION as version } from '../version.mjs';
import { fnUntraced, flatMap, andThen, retry, catchCause, logWarning, failCause, tap, void as void_, filterOrFail, repeat, ignore, forkScoped } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { FileSystem } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FileSystem.mjs';
import { formatAddress } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServer.mjs';
import { spaced } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schedule.mjs';
import { encodeEffect, decodeUnknownEffect, fromJsonString } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const infoJson = fromJsonString(Service.Info);
const encodeInfo = encodeEffect(infoJson);
const decodeInfo = decodeUnknownEffect(infoJson);
const register = fnUntraced(function* (options) {
  const fs = yield* FileSystem;
  const temp = options.file + "." + options.id + ".tmp";
  yield* fs.makeDirectory(path__default.dirname(options.file), { recursive: true });
  const info = {
    id: options.id,
    version: version,
    url: formatAddress(options.address),
    pid: process.pid,
    password: options.password
  };
  const encoded = yield* encodeInfo(info);
  const current = fs.readFileString(options.file).pipe(flatMap(decodeInfo));
  const owns = (found) => found.id === info.id && found.version === info.version && found.url === info.url && found.pid === info.pid && found.password === info.password;
  yield* fs.writeFileString(temp, encoded, { mode: 384 }).pipe(
    // Windows rename can fail with EPERM while a contender or test polls the registration file.
    andThen(
      fs.rename(temp, options.file).pipe(retry({ times: 20, schedule: spaced("10 millis") }))
    )
  );
  yield* current.pipe(
    catchCause(
      (cause) => logWarning("managed service registration check failed; shutting down", {
        cause,
        serviceID: options.id,
        servicePID: process.pid,
        registration: options.file
      }).pipe(andThen(failCause(cause)))
    ),
    tap(
      (found) => owns(found) ? void_ : logWarning("managed service registration replaced; shutting down", {
        serviceID: options.id,
        servicePID: process.pid,
        registration: options.file,
        observedServiceID: found.id,
        observedServicePID: found.pid,
        observedVersion: found.version,
        observedURL: found.url
      })
    ),
    filterOrFail(owns),
    repeat(spaced("5 seconds")),
    ignore,
    andThen(options.shutdown),
    forkScoped
  );
  return current.pipe(
    flatMap((found) => owns(found) ? fs.remove(options.file) : void_),
    ignore
  );
});

export { register };
