import * as RetainedImage from "./retained-image.mjs";
import { randomBytes } from 'node:crypto';
import path__default from 'node:path';
import { fnUntraced, acquireRelease, gen, ignore, orElseSucceed, forEach, as, tapError, logWarning, try as try_, catch as catch_, succeed, void as void_ } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { FileSystem } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FileSystem.mjs';

const pattern = /^opencode-(?:service|upgrade)-(\d+)-[0-9a-f]+\.exe$/;
const retain = fnUntraced(function* (directory, role) {
  const fs = yield* FileSystem;
  return yield* acquireRelease(
    gen(function* () {
      yield* fs.makeDirectory(directory, { recursive: true }).pipe(ignore);
      const names = yield* fs.readDirectory(directory).pipe(orElseSucceed(() => []));
      yield* forEach(
        names,
        (name) => gen(function* () {
          const pid = Number(pattern.exec(name)?.[1]);
          if (!pid || (yield* alive(pid))) return;
          yield* fs.remove(path__default.join(directory, name)).pipe(ignore);
        })
      );
      const target = path__default.join(directory, `opencode-${role}-${process.pid}-${randomBytes(4).toString("hex")}.exe`);
      const executable = yield* fs.realPath(process.execPath).pipe(orElseSucceed(() => process.execPath));
      return yield* fs.link(executable, target).pipe(
        as(target),
        tapError((cause) => logWarning("could not link the running binary", { cause })),
        orElseSucceed(() => void 0)
      );
    }),
    // The last link of a still-running image refuses deletion; a later sweep removes it.
    (target) => target === void 0 ? void_ : fs.remove(target).pipe(ignore)
  );
});
const relocate = fnUntraced(function* (directory, destination) {
  const fs = yield* FileSystem;
  const names = yield* fs.readDirectory(directory).pipe(orElseSucceed(() => []));
  const links = names.filter((name) => pattern.test(name));
  if (links.length === 0) return;
  yield* fs.makeDirectory(destination, { recursive: true }).pipe(ignore);
  yield* forEach(
    links,
    (name) => fs.rename(path__default.join(directory, name), path__default.join(destination, name)).pipe(ignore)
  );
});
function installed(home) {
  const runtime = path__default.basename(process.execPath, path__default.extname(process.execPath)).toLowerCase();
  if (runtime === "bun" || runtime === "node" || runtime === "nodejs") return false;
  const executable = path__default.resolve(process.execPath);
  return executable.split(path__default.sep).includes("node_modules") || /[\\/]winget[\\/]packages[\\/]/i.test(executable) || executable === path__default.resolve(home, ".opencode", "bin", "opencode.exe");
}
const alive = (pid) => try_({ try: () => process.kill(pid, 0), catch: (cause) => cause }).pipe(
  as(true),
  catch_((cause) => succeed(!(cause instanceof Error && "code" in cause && cause.code === "ESRCH")))
);

export { installed, relocate, retain };
