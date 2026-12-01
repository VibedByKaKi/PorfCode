import * as McpSkillPlugin from "./mcp-skill.mjs";
import { define } from '../../../plugin/src/effect/plugin.mjs';
import { Hash } from '../../../util/src/hash.mjs';
import { Service as Service$1 } from '../bus.mjs';
import { SkillMismatchError } from '../mcp/errors.mjs';
import { Service, SkillsChanged, ServerName } from '../mcp/index.mjs';
import { AbsolutePath } from '../../../schema/src/schema.mjs';
import { Service as Service$2, ID, uri, manifest, Name, LoadError, parseFilePath } from '../skill.mjs';
import { isSafeSegment } from '../skill/discovery.mjs';
import { fn, flatMap, tap, sync, andThen, forkScoped, map, gen, mapError, suspend, succeed, forEach, logWarning } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { runForEach } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';

const Plugin = define({
  id: "opencode.mcp.skill",
  effect: fn(function* () {
    const mcp = yield* Service;
    const bus = yield* Service$1;
    const skills = yield* Service$2;
    const state = {
      listed: yield* accept(yield* mcp.skills()),
      // Skills servers confirmed by URI without listing them, until that server's skills change.
      confirmed: [],
      // The ID each skill was registered under, by server and URI.
      registered: /* @__PURE__ */ new Map()
    };
    const key = (server, uri) => `${server} ${uri}`;
    const resolve = (id) => gen(function* () {
      const target = address(id);
      if (!target) return void 0;
      const known = state.registered.get(key(target.server, target.uri));
      if (known) return known;
      const entry = yield* mcp.getSkill(target).pipe(
        mapError(
          (error) => new LoadError({
            skill: id,
            reason: { _tag: "NotConfirmed", server: target.server, uri: target.uri, detail: error.message }
          })
        )
      );
      state.confirmed.push(...yield* accept([{ server: ServerName.make(target.server), entry }]));
      yield* skills.reload();
      return state.registered.get(key(target.server, entry.uri));
    });
    const cache = /* @__PURE__ */ new Map();
    const read = (skill, id, digest, file) => suspend(() => {
      const key2 = cacheKey(skill, digest, file);
      const cached = cache.get(key2);
      if (cached) return succeed(cached);
      return mcp.readSkill({ server: skill.server, entry: skill.entry, ref: file }).pipe(
        tap((result) => sync(() => cache.set(key2, result))),
        mapError(
          (error) => new LoadError({
            skill: id,
            reason: error instanceof SkillMismatchError ? { _tag: "Mismatch", file: file ?? manifest, check: error.check, detail: error.message } : { _tag: "Unavailable", file: file ?? manifest, detail: error.message }
          })
        )
      );
    });
    yield* bus.subscribe(SkillsChanged).pipe(
      runForEach(
        (event) => mcp.skills().pipe(
          flatMap(accept),
          tap(
            (listed) => sync(() => {
              state.confirmed = state.confirmed.filter((skill) => skill.server !== event.data.server);
              state.listed = listed;
            })
          ),
          andThen(skills.reload())
        )
      ),
      forkScoped({ startImmediately: true })
    );
    yield* skills.transform((editor) => {
      editor.resolve(resolve);
      state.registered.clear();
      const confirmed = state.confirmed.map((skill) => ({
        skill,
        id: ID.make(`${skill.server}:${path(skill.entry.uri).join(".")}`)
      }));
      for (const { skill, id } of [...ids(state.listed), ...confirmed]) {
        if (!isSafeSegment(id) || editor.get(id)) continue;
        state.registered.set(key(skill.server, skill.entry.uri), id);
        editor.add(
          {
            id,
            name: Name.make(id),
            description: skill.description,
            path: AbsolutePath.make(uri(id, manifest)),
            content: cache.get(cacheKey(skill, skill.manifest))?.body ?? read(skill, id, skill.manifest).pipe(
              map((result) => result.body ?? ""),
              // Lists the loaded content from now on.
              tap(() => skills.reload())
            )
          },
          Object.fromEntries(
            Array.from(skill.files, ([file, digest]) => [
              file,
              read(skill, id, digest, file).pipe(map((result) => result.bytes))
            ])
          ),
          { type: "mcp", server: skill.server, version: skill.version }
        );
      }
    });
  })
});
function parseEntry(skill) {
  const entry = skill.entry;
  const rejected = (reason) => ({ _tag: "Rejected", server: skill.server, uri: entry.uri, reason });
  if (entry.resources === "dynamic") return rejected("dynamic");
  const root = entry.uri.slice(0, entry.uri.lastIndexOf("/") + 1);
  const listed = new Map(
    entry.resources.flatMap((resource) => {
      const file = resource.uri.startsWith(root) ? parseFilePath(resource.uri.slice(root.length)) : void 0;
      return file ? [[file, resource.digest]] : [];
    })
  );
  const manifest$1 = listed.get(manifest);
  if (!manifest$1) return rejected("no_manifest");
  listed.delete(manifest);
  return {
    _tag: "Served",
    skill: {
      server: skill.server,
      entry,
      name: entry.frontmatter.name,
      description: entry.frontmatter.description,
      manifest: manifest$1,
      files: listed,
      version: `sha256:${Hash.sha256(
        [skill.server, entry.uri, ...entry.resources.map((resource) => `${resource.uri} ${resource.digest}`).toSorted()].map((part) => `${part.length}:${part}`).join("")
      )}`
    }
  };
}
const cacheKey = (skill, digest, file) => `${skill.server} ${skill.entry.uri} ${file ?? manifest} ${digest}`;
const accept = (skills) => gen(function* () {
  const parsed = skills.map(parseEntry);
  yield* forEach(
    parsed.flatMap((item) => item._tag === "Rejected" ? [item] : []),
    (item) => logWarning("skipping MCP skill", { server: item.server, uri: item.uri, reason: item.reason }),
    { discard: true }
  );
  return parsed.flatMap((item) => item._tag === "Served" ? [item.skill] : []);
});
function ids(listed) {
  return Array.from(Map.groupBy(listed, (skill) => `${skill.server}:${skill.name}`)).flatMap(([id, group]) => {
    if (group.length === 1) return group.map((skill) => ({ skill, id: ID.make(id) }));
    const segments = group.map((skill) => path(skill.entry.uri));
    const longest = Math.max(...segments.map((parts) => parts.length));
    const labels = Array.from(
      { length: longest - 1 },
      (_, index) => segments.map((parts) => parts.slice(-(index + 2)).join("."))
    ).find((candidate) => new Set(candidate).size === candidate.length) ?? group.map((skill, index) => `${segments[index]?.join(".")}.${Hash.sha256(skill.entry.uri).slice(0, 8)}`);
    return group.map((skill, index) => ({ skill, id: ID.make(`${skill.server}:${labels[index]}`) }));
  });
}
const path = (uri) => uri.replace(/^[A-Za-z][A-Za-z0-9+.-]*:\/\//, "").replace(/\/SKILL\.md$/, "").split("/");
function address(value) {
  const colon = value.indexOf(":");
  if (colon <= 0) return void 0;
  const uri = value.slice(colon + 1);
  if (!uri.endsWith("/SKILL.md") || !/^[A-Za-z][A-Za-z0-9+.-]*:./.test(uri)) return void 0;
  return { server: value.slice(0, colon), uri };
}

export { Plugin, parseEntry };
