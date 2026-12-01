import * as SkillDiscovery from "./discovery.mjs";
import path__default from 'path';
import { FSUtil } from '../../../util/src/fs-util.mjs';
import { node as node$1, Service as Service$1 } from '../../../util/src/global.mjs';
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { httpClient } from '../../../util/src/effect/app-node-platform.mjs';
import { AbsolutePath } from '../../../schema/src/schema.mjs';
import { Hash } from '../../../util/src/hash.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, orDie, flatMap, as, catch as catch_, logError, forEach, orElseSucceed, uninterruptible, ignore, fail, ensuring, map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { HttpClient, retryTransient, filterStatusOk } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { exponential, jittered } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schedule.mjs';
import { get, acceptJson } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';
import { schemaBodyJson } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpIncomingMessage.mjs';
import { Service as Service$2 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { Class, Array as ArraySchema, String, optional } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const skillConcurrency = 4;
const fileConcurrency = 8;
function isSafeSegment(value) {
  return value.length > 0 && value !== "." && value !== ".." && !value.includes("/") && !value.includes("\\") && !value.includes("\0");
}
function isSafeRelativePath(value) {
  const segments = value.split("/");
  return value.length > 0 && !value.includes("\\") && !value.includes("\0") && !value.includes("?") && !value.includes("#") && !URL.canParse(value) && !path__default.posix.isAbsolute(value) && !path__default.win32.isAbsolute(value) && segments.every((segment) => {
    try {
      return isSafeSegment(decodeURIComponent(segment));
    } catch {
      return false;
    }
  });
}
class IndexSkill extends Class("SkillDiscovery.IndexSkill")({
  name: String,
  version: optional(String),
  files: ArraySchema(String)
}) {
}
class Index extends Class("SkillDiscovery.Index")({
  skills: ArraySchema(IndexSkill)
}) {
}
class Service extends Service$2()("@opencode/SkillDiscovery") {
}
const layer = effect(
  Service,
  gen(function* () {
    const fs = yield* FSUtil.Service;
    const global$1 = yield* Service$1;
    const http = (yield* HttpClient).pipe(
      retryTransient({
        retryOn: "errors-and-responses",
        times: 2,
        schedule: exponential(200).pipe(jittered)
      }),
      filterStatusOk
    );
    const download = fn("SkillDiscovery.download")(function* (url, destination) {
      if (yield* fs.exists(destination).pipe(orDie)) return true;
      return yield* get(url).pipe(
        http.execute,
        flatMap((response) => response.arrayBuffer),
        flatMap((body) => fs.writeWithDirs(destination, new Uint8Array(body))),
        as(true),
        catch_(
          (error) => logError("failed to download skill file", { url, error }).pipe(as(false))
        )
      );
    });
    return Service.of({
      pull: fn("SkillDiscovery.pull")(function* (url) {
        const base = url.endsWith("/") ? url : `${url}/`;
        const source = new URL(base);
        const index = new URL("index.json", source).href;
        const data = yield* get(index).pipe(
          acceptJson,
          http.execute,
          flatMap(schemaBodyJson(Index)),
          catch_(
            (error) => logError("failed to fetch skill index", { url: index, error }).pipe(as(void 0))
          )
        );
        if (!data) return [];
        const sourceRoot = path__default.resolve(global$1.cache, "skills", Hash.fast(base));
        return yield* forEach(
          data.skills.flatMap((skill) => {
            if (!isSafeSegment(skill.name)) {
              return [];
            }
            if (!skill.files.includes("SKILL.md") && !skill.files.includes(`${skill.name}.md`)) {
              return [];
            }
            const root = path__default.resolve(sourceRoot, skill.name);
            if (!FSUtil.contains(sourceRoot, root) || root === sourceRoot) {
              return [];
            }
            const skillUrl = new URL(`${encodeURIComponent(skill.name)}/`, source);
            const versionFile = path__default.join(root, ".opencode-version");
            const files = skill.files.map((file) => {
              if (!isSafeRelativePath(file)) return void 0;
              let resource;
              try {
                resource = new URL(file, skillUrl);
              } catch {
                return void 0;
              }
              if (resource.origin !== source.origin) return void 0;
              const destination = path__default.resolve(root, file);
              if (!FSUtil.contains(root, destination) || destination === root) return void 0;
              return {
                url: resource.href,
                destination,
                file
              };
            });
            if (!files.every((file) => file !== void 0))
              return [];
            return [{ skill, root, versionFile, files }];
          }),
          ({ skill, root, versionFile, files }) => gen(function* () {
            const version = skill.version;
            const current = version === void 0 ? void 0 : yield* fs.readFileStringSafe(versionFile).pipe(orElseSucceed(() => void 0));
            if (version === void 0 || current === version) {
              yield* forEach(files, (file) => download(file.url, file.destination), {
                concurrency: fileConcurrency,
                discard: true
              });
            } else {
              const token = crypto.randomUUID();
              const staging = `${root}.tmp-${token}`;
              const backup = `${root}.old-${token}`;
              yield* gen(function* () {
                const downloaded = yield* forEach(
                  files,
                  (file) => download(file.url, path__default.resolve(staging, file.file)),
                  { concurrency: fileConcurrency }
                );
                if (!downloaded.every(Boolean)) return;
                const exists2 = (yield* fs.exists(path__default.join(staging, "SKILL.md")).pipe(orDie)) || (yield* fs.exists(path__default.join(staging, `${skill.name}.md`)).pipe(orDie));
                if (!exists2) return;
                yield* fs.writeFileString(path__default.join(staging, ".opencode-version"), version);
                yield* uninterruptible(
                  gen(function* () {
                    const cached = yield* fs.exists(root).pipe(orDie);
                    if (cached) yield* fs.rename(root, backup);
                    yield* fs.rename(staging, root).pipe(
                      catch_(
                        (error) => gen(function* () {
                          if (cached) yield* fs.rename(backup, root).pipe(ignore);
                          return yield* fail(error);
                        })
                      )
                    );
                    if (cached) yield* fs.remove(backup, { recursive: true, force: true }).pipe(ignore);
                  })
                );
              }).pipe(
                catch_((error) => logError("failed to refresh skill", { skill: skill.name, error })),
                ensuring(fs.remove(staging, { recursive: true, force: true }).pipe(ignore))
              );
            }
            const exists = (yield* fs.exists(path__default.join(root, "SKILL.md")).pipe(orDie)) || (yield* fs.exists(path__default.join(root, `${skill.name}.md`)).pipe(orDie));
            return exists ? [AbsolutePath.make(root)] : [];
          }),
          { concurrency: skillConcurrency }
        ).pipe(map((directories) => directories.flat()));
      })
    });
  })
);
const node = makeGlobalNode({ service: Service, layer, deps: [httpClient, FSUtil.node, node$1] });

export { Service, isSafeRelativePath, isSafeSegment, node };
