import * as SkillPlugin from "./skill.mjs";
import { define } from '../../../plugin/src/effect/plugin.mjs';
import '../../../schema/src/config.mjs';
import { AbsolutePath } from '../../../schema/src/schema.mjs';
import { Service as Service$1, Info, Name, ID } from '../skill.mjs';
import { Service as Service$2 } from '../config.mjs';
import '../../../util/src/process.mjs';
import '../environment/files.mjs';
import { Service, localID } from '../environment/environment.mjs';
import { enabled } from '../flag.mjs';
import { Path } from '../../../util/src/global.mjs';
import os__default from 'os';
import opencodeContent from './skill/opencode.md.mjs';
import reportContent from './skill/report.md.mjs';
import apiContent from './skill/opencode-api.md.mjs';
import { files } from './skill/opencode/api.mjs';
import { fn } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const OpencodeContent = opencodeContent;
const ReportContent = reportContent;
const OpencodeDescription = "Use this skill for any question about OpenCode itself, including how OpenCode works, using or configuring it, migrating from V1 to V2, troubleshooting it, developing plugins or integrations, using the OpenCode SDK, clients, server, or API, and contributing to the OpenCode codebase. Also use it for OpenCode agents, commands, skills, tools, permissions, MCP servers, providers, models, themes, keybinds, formatters, the CLI, TUI, desktop app, and web app.";
const REPORT_DESCRIPTION = "Use when the user wants to report an opencode issue or bug. Collect standard diagnostics, add user-specific reproduction context, and publish the issue with GitHub CLI.";
const Plugin = define({
  id: "opencode.skill",
  effect: fn(function* (ctx) {
    const reportContent2 = yield* reportContentWithDiagnostics(ctx.app);
    const environment = yield* Service;
    const api = environment.id === localID && (yield* enabled("opencode_api"));
    const skills = yield* Service$1;
    yield* skills.transform((editor) => {
      editor.add(
        Info.make({
          id: ID.make("opencode"),
          name: Name.make("OpenCode"),
          description: OpencodeDescription,
          path: AbsolutePath.make("skill://opencode/SKILL.md"),
          // With opencode:// fetch, its API section points there instead of the `opencode api` command.
          content: api ? OpencodeContent.replace(/## \[API\][^]*?(?=## \[Client\])/, `${apiContent}
`) : OpencodeContent
        }),
        api ? files : void 0
      );
      editor.add(
        Info.make({
          id: ID.make("report"),
          name: Name.make("Report"),
          description: REPORT_DESCRIPTION,
          path: AbsolutePath.make("skill://report/SKILL.md"),
          content: reportContent2
        })
      );
    });
  })
});
const reportContentWithDiagnostics = fn("SkillPlugin.reportContentWithDiagnostics")(function* (app) {
  const plugins = yield* configuredPlugins();
  const emulated = process.platform === "win32" && os__default.arch() === "x64" && process.env.PROCESSOR_IDENTIFIER?.startsWith("ARM");
  return [
    ReportContent,
    "",
    "## Runtime Diagnostics Snapshot",
    "",
    "These values were captured when the built-in report skill was registered. Verify them before publishing.",
    "",
    `- opencode version: ${app.version}`,
    `- install/channel: ${app.channel}`,
    `- OS: ${os__default.type()} ${os__default.release()} (${os__default.platform()} ${os__default.arch()}${emulated ? ", emulated on ARM64" : ""})`,
    `- Terminal: ${terminal()}`,
    `- Shell: ${shell()}`,
    `- Active plugins: ${plugins.length === 0 ? "None found in config" : plugins.join(", ")}`,
    `- Log directory: ${Path.log}`
  ].join("\n");
});
const configuredPlugins = fn("SkillPlugin.configuredPlugins")(function* () {
  const config = yield* Service$2;
  return (yield* config.entries()).filter((entry) => entry.type === "document").flatMap((entry) => entry.info.plugins ?? []).map((entry) => typeof entry === "string" ? entry : entry.package).toSorted();
});
function terminal() {
  return [
    process.env.TERM_PROGRAM ? `TERM_PROGRAM=${process.env.TERM_PROGRAM}` : void 0,
    process.env.TERM ? `TERM=${process.env.TERM}` : void 0,
    process.env.COLORTERM ? `COLORTERM=${process.env.COLORTERM}` : void 0
  ].filter((item) => item !== void 0).join(", ") || "Unavailable: terminal environment variables are not set";
}
function shell() {
  return process.env.SHELL ?? process.env.ComSpec ?? process.env.COMSPEC ?? "Unavailable: shell environment variable is not set";
}

export { OpencodeContent, OpencodeDescription, Plugin, ReportContent };
