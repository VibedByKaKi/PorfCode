import * as ACPDirectories from "./directories.mjs";
import { isAbsolute, resolve, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { AbsolutePath } from '../../../schema/src/schema.mjs';
import { FSUtil } from '../../../util/src/fs-util.mjs';
import { classify } from './client.mjs';
import { InvalidAdditionalDirectoryError, InvalidRequestError } from './error.mjs';
import { fnUntraced, catch as catch_ } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrElse } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { decodeUnknownOption, Array as ArraySchema, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const key = "opencode.acp.additionalDirectories";
const decodeStored = decodeUnknownOption(ArraySchema(String));
const parse = fnUntraced(function* (cwd, directories = []) {
  yield* parseCwd(cwd);
  const invalid = directories.find((directory) => !isAbsolute(directory) || /[*?]/.test(directory));
  if (invalid !== void 0) return yield* new InvalidAdditionalDirectoryError({ directory: invalid });
  const root = FSUtil.resolve(cwd);
  return [...new Set(directories.map((directory) => resolve(FSUtil.windowsPath(directory))))].filter(
    (directory) => FSUtil.resolve(directory) !== root
  );
});
const parseCwd = fnUntraced(function* (cwd) {
  if (!isAbsolute(cwd))
    return yield* new InvalidRequestError({ message: `cwd must be an absolute path: ${cwd}`, field: "cwd" });
  return AbsolutePath.make(cwd);
});
function grant(directories) {
  if (directories.length === 0) return {};
  return { permissions: rules(directories), metadata: { [key]: [...directories] } };
}
function list(session) {
  return [...getOrElse(decodeStored(session.metadata?.[key]), () => [])];
}
const activate = fnUntraced(function* (client, session, directories) {
  const previous = list(session);
  const owned = rules(previous);
  const current = session.permissions ?? [];
  const permissions = [
    ...rules(directories),
    ...current.filter((rule) => !owned.some((item) => isDeepStrictEqual(item, rule)))
  ];
  const metadata = {
    ...Object.fromEntries(Object.entries(session.metadata ?? {}).filter(([name]) => name !== key)),
    ...directories.length > 0 ? { [key]: [...directories] } : {}
  };
  const permissionsChanged = !isDeepStrictEqual(permissions, current);
  const metadataChanged = !isDeepStrictEqual(previous, directories);
  if (!permissionsChanged && !metadataChanged) return;
  yield* client.session.update({
    sessionID: session.id,
    ...permissionsChanged ? { permissions } : {},
    ...metadataChanged ? { metadata } : {}
  }).pipe(catch_(classify));
});
function rules(directories) {
  return [...new Set(directories.flatMap((directory) => [directory, FSUtil.resolve(directory)]))].map((directory) => ({
    action: "external_directory",
    resource: join(directory, "*"),
    effect: "allow"
  }));
}

export { activate, grant, list, parse, parseCwd };
