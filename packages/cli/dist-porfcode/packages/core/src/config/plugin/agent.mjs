import * as ConfigAgentPlugin from "./agent.mjs";
import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { Info as Info$2, Document as Document$1 } from '../../../../schema/src/config.mjs';
import { Info as Info$1 } from '../../../../schema/src/config/agent.mjs';
import path__default from 'path';
import { ID } from '../../agent.mjs';
import { Service, latest } from '../../config.mjs';
import { parseOption, joinLegacyVariant } from '../markdown.mjs';
import { observeSources } from './entry-observer.mjs';
import { FSUtil } from '../../../../util/src/fs-util.mjs';
import { Info } from '../../v1/config/agent.mjs';
import { migrateAgent, renamedTool } from '../../v1/config/migrate.mjs';
import { Service as Service$1 } from '../../../../util/src/global.mjs';
import '../../permission.mjs';
import { AbsolutePath } from '../../../../schema/src/schema.mjs';
import { decodeUnknownResult } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaParser.mjs';
import { fn, fnUntraced, forEach, flatMap, succeed, orElseSucceed, map, logWarning } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { pathActions } from '../../permission/policy.mjs';
import { map as map$1, isFailure } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';
import { makeFormatterDefault } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaIssue.mjs';

const legacySources = [
  { pattern: "{agent,agents}/**/*.md", primary: false },
  { pattern: "{mode,modes}/*.md", primary: true }
];
const sourceDirectories = ["agent", "agents", "mode", "modes"];
const decodeAgent = decodeUnknownResult(Info$1);
const decodeLegacyAgent = decodeUnknownResult(Info);
const formatIssue = makeFormatterDefault();
const agentKeys = /* @__PURE__ */ new Set(["name", "variant", ...Object.keys(Info$1.fields)]);
const nativeKeys = ["permissions", "request", "system", "disabled"];
const Plugin = define({
  id: "opencode.config.agent",
  effect: fn(function* (ctx) {
    const config = yield* Service;
    const fs = yield* FSUtil.Service;
    const global$1 = yield* Service$1;
    const loadEntry = fnUntraced(function* (entry) {
      if (entry.type === "document") return [entry];
      if (entry.type !== "directory") return [];
      const files = yield* discover(fs, entry.path);
      return yield* forEach(
        files,
        (file) => fs.readFileStringSafe(file.filepath).pipe(
          flatMap((content) => content ? decode(file, content) : succeed(void 0)),
          orElseSucceed(() => void 0)
        )
      ).pipe(map((documents) => documents.filter((document) => document !== void 0)));
    });
    const load = fn("ConfigAgentPlugin.load")(function* () {
      return yield* forEach(yield* config.entries(), loadEntry).pipe(map((documents) => documents.flat()));
    });
    const loaded = yield* observeSources({
      config,
      event: ctx.event,
      directories: sourceDirectories,
      load,
      reload: ctx.agent.reload()
    });
    yield* ctx.agent.transform((editor) => {
      const permissions = expandPermissions(
        loaded.documents.flatMap((document) => document.info.permissions ?? []),
        global$1.home
      );
      const configuredDefault = latest(loaded.documents, "default_agent");
      if (configuredDefault !== void 0) editor.default(ID.make(configuredDefault));
      for (const current of editor.list()) {
        editor.update(current.id, (agent) => agent.permissions.push(...permissions));
      }
      for (const document of loaded.documents) {
        for (const [id, item] of Object.entries(document.info.agents ?? {})) {
          const agentID = ID.make(id);
          if (item.disabled) {
            editor.remove(agentID);
            continue;
          }
          const exists = editor.get(agentID) !== void 0;
          editor.update(agentID, (agent) => {
            if (!exists) agent.permissions.push(...permissions);
            if (item.model !== void 0)
              agent.model = {
                id: item.model.model,
                providerID: item.model.providerID,
                ...item.model.variant === void 0 ? {} : { variant: item.model.variant }
              };
            if (item.request !== void 0) {
              Object.assign(agent.request.headers, item.request.headers ?? {});
              Object.assign(agent.request.body, item.request.body ?? {});
            }
            if (item.system !== void 0) agent.system = item.system;
            if (item.description !== void 0) agent.description = item.description;
            if (item.mode !== void 0) agent.mode = item.mode;
            if (item.hidden !== void 0) agent.hidden = item.hidden;
            if (item.color !== void 0) agent.color = item.color;
            if (item.steps !== void 0) agent.steps = item.steps;
            if (item.permissions !== void 0) {
              agent.permissions.push(...expandPermissions(item.permissions, global$1.home));
            }
          });
        }
      }
    });
  })
});
function expandPermissions(rules, home) {
  return rules.map(
    (rule) => isPathAction(rule.action) ? { ...rule, resource: expandHome(rule.resource, home) } : rule
  );
}
function isPathAction(action) {
  return pathActions.some((item) => item === action);
}
function expandHome(resource, home) {
  if (resource === "~" || resource === "$HOME") return home;
  const relative = resource.startsWith("~/") ? resource.slice(2) : resource.startsWith("$HOME/") || resource.startsWith("$HOME\\") ? resource.slice(6) : void 0;
  if (relative !== void 0) return (path__default.posix.isAbsolute(home) ? path__default.posix : path__default.win32).join(home, relative);
  return resource;
}
function discover(fs, directory) {
  return forEach(
    legacySources,
    (source) => fs.scan(source.pattern, { cwd: directory, absolute: true, dot: true, symlink: true, ignore: FSUtil.ignoreGlobs }).pipe(
      map((files) => files.toSorted().map((filepath) => ({ directory, filepath, primary: source.primary })))
    )
  ).pipe(
    map((files) => files.flat()),
    orElseSucceed(() => [])
  );
}
const decode = fnUntraced(function* (file, content) {
  const markdown = parseOption(content);
  if (!markdown) {
    yield* logWarning("agent file skipped", { filepath: file.filepath, reason: "markdown" });
    return;
  }
  const name = typeof markdown.data.name === "string" ? markdown.data.name : path__default.relative(file.directory, file.filepath).replaceAll("\\", "/").replace(/^(agent|agents|mode|modes)\//, "").replace(/\.md$/, "");
  const body = markdown.content.trim();
  const keys = Object.keys(markdown.data);
  const unsupported = keys.filter((key) => !agentKeys.has(key));
  const legacy = unsupported.length > 0 && !keys.some((key) => nativeKeys.includes(key));
  if (!legacy && unsupported.length > 0)
    yield* logWarning("ignored unsupported agent fields", { path: file.filepath, fields: unsupported });
  const decoded = legacy ? map$1(
    decodeLegacyAgent({ name, ...markdown.data, prompt: body }, { errors: "all" }),
    migrateAgent
  ) : decodeAgent({ ...joinLegacyVariant(markdown.data), system: body }, { errors: "all" });
  if (isFailure(decoded)) {
    yield* logWarning("agent file skipped", {
      filepath: file.filepath,
      reason: "frontmatter",
      issue: formatIssue(decoded.failure)
    });
    return;
  }
  const permissions = decoded.success.permissions?.map((rule) => ({
    ...rule,
    action: renamedTool(rule.action)
  }));
  const agent = permissions ? Info$1.make({ ...decoded.success, permissions }) : decoded.success;
  const info = Info$2.make({
    agents: { [name]: file.primary ? Info$1.make({ ...agent, mode: "primary" }) : agent }
  });
  return new Document$1({ type: "document", path: AbsolutePath.make(file.filepath), info });
});

export { Plugin };
