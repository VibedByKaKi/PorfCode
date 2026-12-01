import * as ConfigCommandPlugin from "./command.mjs";
import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { Info as Info$1 } from '../../../../schema/src/config/command.mjs';
import { Service as Service$2 } from '../../../../util/src/process.mjs';
import path__default from 'path';
import { Service as Service$5, ID } from '../../agent.mjs';
import { parseArguments } from '../../command.mjs';
import { Service } from '../../config.mjs';
import { Service as Service$1 } from '../../location.mjs';
import { Service as Service$4 } from '../../session.mjs';
import { Service as Service$6 } from '../../session/subagent-job.mjs';
import { Service as Service$3, args } from '../../shell/select.mjs';
import { FSUtil } from '../../../../util/src/fs-util.mjs';
import { parseOption, joinLegacyVariant } from '../markdown.mjs';
import { observeSources } from './entry-observer.mjs';
import { decodeUnknownResult } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaParser.mjs';
import { fn, fnUntraced, forEach, map, gen, asVoid, orElseSucceed, flatMap, undefined as undefined_, logWarning, mapError } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isFailure } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';
import { make } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcess.mjs';
import { makeFormatterDefault } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaIssue.mjs';

const decodeCommand = decodeUnknownResult(Info$1);
const formatIssue = makeFormatterDefault();
const Plugin = define({
  id: "opencode.config.command",
  effect: fn(function* (ctx) {
    const config = yield* Service;
    const fs = yield* FSUtil.Service;
    const loadEntry = fnUntraced(function* (entry) {
      if (entry.type === "document") return [{ commands: entry.info.commands }];
      if (entry.type !== "directory") return [];
      const commands = yield* loadDirectory(fs, entry.path);
      return [{ commands: Object.fromEntries(commands.map((command) => [command.name, command.info])) }];
    });
    const location$1 = yield* Service$1;
    const processes = yield* Service$2;
    const shell = yield* Service$3;
    const sessions = yield* Service$4;
    const agents = yield* Service$5;
    const subagents = yield* Service$6;
    const load = fn("ConfigCommandPlugin.load")(function* () {
      return yield* forEach(yield* config.entries(), loadEntry).pipe(map((documents) => documents.flat()));
    });
    const loaded = yield* observeSources({
      config,
      event: ctx.event,
      directories: sourceDirectories,
      load,
      reload: ctx.command.reload()
    });
    yield* ctx.command.transform((editor) => {
      for (const document of loaded.documents) {
        for (const [name, command] of Object.entries(document.commands ?? {})) {
          const subagent = command.subagent ?? command.subtask;
          editor.add({
            name,
            description: command.description,
            execute: (input) => gen(function* () {
              const agent = command.agent === void 0 ? void 0 : ID.make(command.agent);
              const commandAgent = agent === void 0 ? void 0 : (yield* ctx.agent.get({ agentID: agent })).data;
              const model = command.model === void 0 ? commandAgent?.model : {
                id: command.model.model,
                providerID: command.model.providerID,
                ...command.model.variant === void 0 ? {} : { variant: command.model.variant }
              };
              const text = yield* evaluateTemplate(command.template, input.prompt.text, {
                location: location$1,
                processes,
                shell
              });
              if (subagent ?? commandAgent?.mode === "subagent") {
                const parent = yield* sessions.get(input.sessionID);
                const selected = yield* agents.select(agent ?? parent.agent);
                const child = yield* sessions.create({
                  parentID: parent.id,
                  title: command.description ?? name,
                  agent: selected.id,
                  model: model ?? selected.info?.model ?? parent.model
                });
                yield* sessions.prompt({
                  ...input.prompt,
                  sessionID: child.id,
                  text: ["You are a subagent spawned by another session.", text].join("\n"),
                  resume: false
                });
                const recovery = {
                  kind: "subagent",
                  parentSessionID: parent.id,
                  childSessionID: child.id,
                  agent: selected.id,
                  description: command.description ?? name
                };
                yield* subagents.start(recovery);
                return;
              }
              if (agent !== void 0) {
                const session = yield* ctx.session.get({ sessionID: input.sessionID });
                if (session.agent !== agent) yield* ctx.session.switchAgent({ sessionID: input.sessionID, agent });
              }
              if (model !== void 0) yield* ctx.session.switchModel({ sessionID: input.sessionID, model });
              yield* ctx.session.prompt({
                ...input.prompt,
                sessionID: input.sessionID,
                text,
                delivery: input.delivery
              });
            }).pipe(asVoid)
          });
        }
      }
    });
  })
});
const sourceDirectories = ["command", "commands"];
function loadDirectory(fs, directory) {
  return gen(function* () {
    const files = yield* fs.scan("{command,commands}/**/*.md", { cwd: directory, absolute: true, dot: true, symlink: true }).pipe(orElseSucceed(() => []));
    return yield* forEach(
      files.toSorted(),
      (filepath) => fs.readFileStringSafe(filepath).pipe(
        flatMap((content) => content === void 0 ? undefined_ : decode(directory, filepath, content)),
        orElseSucceed(() => void 0)
      )
    ).pipe(
      map(
        (commands) => commands.filter((command) => command !== void 0)
      )
    );
  });
}
const decode = fnUntraced(function* (directory, filepath, content) {
  const markdown = parseOption(content);
  if (!markdown) {
    yield* logWarning("command file skipped", { filepath, reason: "markdown" });
    return;
  }
  const info = decodeCommand({
    ...joinLegacyVariant(markdown.data),
    template: markdown.content.trim()
  });
  if (isFailure(info)) {
    yield* logWarning("command file skipped", {
      filepath,
      reason: "frontmatter",
      issue: formatIssue(info.failure)
    });
    return;
  }
  return {
    name: path__default.relative(directory, filepath).replaceAll("\\", "/").replace(/^(command|commands)\//, "").replace(/\.md$/, ""),
    info: info.success
  };
});
function evaluateTemplate(template, input, services) {
  return gen(function* () {
    const args$1 = parseArguments(input);
    const placeholders = template.match(placeholderRegex) ?? [];
    const last = Math.max(0, ...placeholders.map((item) => Number(item.slice(1))));
    const withArguments = template.replaceAll(argumentRegex, (match, index) => {
      if (match === "$ARGUMENTS") return input;
      const position = Number(index);
      const argIndex = position - 1;
      if (argIndex >= args$1.length) return "";
      if (position === last) return args$1.slice(argIndex).join(" ");
      return args$1[argIndex];
    });
    const text = placeholders.length === 0 && !template.includes("$ARGUMENTS") && input.trim() ? `${withArguments}

${input}`.trim() : withArguments.trim();
    const matches = Array.from(text.matchAll(shellRegex));
    if (matches.length === 0) return text;
    const shell = yield* services.shell.resolve({ priority: "config" });
    const outputs = yield* forEach(
      matches,
      (match) => {
        const source = match[1] ?? "";
        return services.processes.run(
          make(shell, args(shell, source), {
            cwd: services.location.directory,
            stdin: "ignore"
          }),
          { combineOutput: true }
        ).pipe(
          map((result) => (result.output ?? Buffer.concat([result.stdout, result.stderr])).toString("utf8")),
          mapError(
            (error) => new Error(`Shell interpolation failed for ${JSON.stringify(source)}: ${error.message}`)
          )
        );
      },
      { concurrency: 2 }
    );
    const iterator = outputs[Symbol.iterator]();
    return text.replace(shellRegex, () => iterator.next().value ?? "");
  });
}
const placeholderRegex = /\$([1-9]\d*)/g;
const argumentRegex = /\$(?:ARGUMENTS|([1-9]\d*))/g;
const shellRegex = /!`([^`]+)`/g;

export { Plugin };
