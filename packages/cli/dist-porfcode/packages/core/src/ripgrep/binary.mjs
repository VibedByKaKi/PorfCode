import { createHash } from 'node:crypto';
import path__default from 'path';
import { ChildProcessSpawner } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcessSpawner.mjs';
import { node as node$1 } from '../../../util/src/cross-spawn-spawner.mjs';
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { httpClient } from '../../../util/src/effect/app-node-platform.mjs';
import { FSUtil } from '../../../util/src/fs-util.mjs';
import { Service, node } from '../../../util/src/global.mjs';
import { which } from '../util/which.mjs';
import { Service as Service$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fnUntraced, scoped, all, cached, sync, orDie, logInfo, flatMap, mapError, ignore } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { filterStatusOk, HttpClient } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcess.mjs';
import { mkString, decodeText } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { get } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';

var RipgrepBinary;
((RipgrepBinary2) => {
  const VERSION = "15.2.0";
  const PLATFORM = {
    "arm64-darwin": {
      platform: "aarch64-apple-darwin",
      extension: "tar.gz",
      sha256: "3750b2e93f37e0c692657da574d7019a101c0084da05a790c83fd335bad973e4"
    },
    "arm64-linux": {
      platform: "aarch64-unknown-linux-gnu",
      extension: "tar.gz",
      sha256: "a740b91c82eaf9914cfedd353572f2791cbe0162c84101ee0951058f4dcbc90d"
    },
    "x64-darwin": {
      platform: "x86_64-apple-darwin",
      extension: "tar.gz",
      sha256: "af7825fcc69a2afc7a7aea55fc9af90e26421d8f20fe59df32e233c0b8a231c1"
    },
    "x64-linux": {
      platform: "x86_64-unknown-linux-musl",
      extension: "tar.gz",
      sha256: "33e15bcf1624b25cdd2a55813a47a2f95dbe126268203e76aa6a585d1e7b149c"
    },
    "arm64-win32": {
      platform: "aarch64-pc-windows-msvc",
      extension: "zip",
      sha256: "e4abca10c3a64ebea742667dd7009449d49403db5460dd6873e389fa2945360f"
    },
    "ia32-win32": {
      platform: "i686-pc-windows-msvc",
      extension: "zip",
      sha256: "9bf73bdb3fda9ad4b0235e1295b02c717031c986afa4d7c05dd0af8b74010a95"
    },
    "x64-win32": {
      platform: "x86_64-pc-windows-msvc",
      extension: "zip",
      sha256: "71b2fef860abe467217a538ff31de02f5258807c0129f771846f87bd029aafc5"
    }
  };
  let Service$2 = class Service extends Service$1()("@opencode/RipgrepBinary") {
  };
  RipgrepBinary2.Service = Service$2;
  const layer = effect(
    Service$2,
    gen(function* () {
      const fs = yield* FSUtil.Service;
      const http = filterStatusOk(yield* HttpClient);
      const spawner = yield* ChildProcessSpawner;
      const global$1 = yield* Service;
      const findExecutable = (name) => which(name, void 0, global$1.bin);
      const run = fnUntraced(function* (command, args, cwd) {
        const handle = yield* spawner.spawn(make(command, args, { cwd, extendEnv: true, stdin: "ignore" }));
        const [stdout, stderr, code] = yield* all(
          [
            mkString(decodeText(handle.stdout)),
            mkString(decodeText(handle.stderr)),
            handle.exitCode
          ],
          { concurrency: "unbounded" }
        );
        return { stdout, stderr, code };
      }, scoped);
      const extract = fnUntraced(function* (archive, config, target) {
        const dir = yield* fs.makeTempDirectoryScoped({ directory: global$1.bin, prefix: "ripgrep-" });
        const result = yield* config.extension === "zip" ? run(
          path__default.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe"),
          ["-xf", path__default.relative(dir, archive)],
          dir
        ) : run("tar", ["-xzf", archive, "-C", dir], dir);
        if (result.code !== 0)
          throw new Error(
            result.stderr.trim() || result.stdout.trim() || `ripgrep extraction failed with code ${result.code}`
          );
        const extracted = path__default.join(
          dir,
          `ripgrep-${VERSION}-${config.platform}`,
          process.platform === "win32" ? "rg.exe" : "rg"
        );
        if (!(yield* fs.isFile(extracted))) throw new Error(`ripgrep archive did not contain executable: ${extracted}`);
        yield* fs.copyFile(extracted, target);
        if (process.platform !== "win32") yield* fs.chmod(target, 493);
      }, scoped);
      return Service$2.of({
        filepath: yield* cached(
          gen(function* () {
            const system = yield* sync(() => findExecutable(process.platform === "win32" ? "rg.exe" : "rg"));
            if (system && (yield* fs.isFile(system).pipe(orDie))) return system;
            const target = path__default.join(global$1.bin, `rg${process.platform === "win32" ? ".exe" : ""}`);
            if (yield* fs.isFile(target).pipe(orDie)) return target;
            const platformKey = `${process.arch}-${process.platform}`;
            const config = PLATFORM[platformKey];
            if (!config) throw new Error(`unsupported platform for ripgrep: ${platformKey}`);
            const filename = `ripgrep-${VERSION}-${config.platform}.${config.extension}`;
            const url = `https://github.com/BurntSushi/ripgrep/releases/download/${VERSION}/${filename}`;
            const archive = path__default.join(global$1.bin, filename);
            yield* logInfo("downloading ripgrep", { url });
            yield* fs.ensureDir(global$1.bin).pipe(orDie);
            const bytes = yield* get(url).pipe(
              http.execute,
              flatMap((response) => response.arrayBuffer),
              mapError((cause) => cause instanceof Error ? cause : new Error(String(cause)))
            );
            if (bytes.byteLength === 0) throw new Error(`failed to download ripgrep from ${url}`);
            verify(new Uint8Array(bytes), filename, config.sha256);
            yield* fs.writeWithDirs(archive, new Uint8Array(bytes));
            yield* extract(archive, config, target);
            yield* fs.remove(archive, { force: true }).pipe(ignore);
            return target;
          })
        )
      });
    })
  );
  function verify(bytes, filename, expected) {
    const actual = createHash("sha256").update(bytes).digest("hex");
    if (actual !== expected)
      throw new Error(`ripgrep download ${filename} failed SHA-256 verification: expected ${expected}, got ${actual}`);
  }
  RipgrepBinary2.verify = verify;
  RipgrepBinary2.node = makeGlobalNode({
    service: Service$2,
    layer,
    deps: [FSUtil.node, node, httpClient, node$1]
  });
})(RipgrepBinary || (RipgrepBinary = {}));

export { RipgrepBinary };
