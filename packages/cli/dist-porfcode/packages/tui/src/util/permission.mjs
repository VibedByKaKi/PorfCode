import { titlecase } from './locale.mjs';
import { webSearchProviderLabel, canonicalToolName, finiteNumber } from './tool-display.mjs';

function permissionPresentation(source, formatPath = (value) => value) {
  const action = canonicalToolName(source.action);
  const input = normalizeInput(action, source.input);
  const metadata = { ...dict(source.toolMetadata), ...dict(source.metadata) };
  const resources = source.resources.filter((item) => typeof item === "string");
  if (action === "edit") {
    const file = text(input.path) || resources[0] || "";
    const first = dict(Array.isArray(metadata.files) ? metadata.files[0] : void 0);
    const diff = text(first.patch) || text(first.diff) || text(metadata.diff) || void 0;
    return {
      icon: "→",
      title: `Edit ${formatPath(file)}`,
      lines: [],
      diff,
      patch: diff ? void 0 : text(input.patchText) || void 0,
      file
    };
  }
  if (action === "read" || action === "list") {
    const value = text(input.path) || resources[0] || "";
    const title = action === "read" ? "Read" : "List";
    return {
      icon: "→",
      title: `${title} ${formatPath(value)}`,
      lines: value ? [`Path: ${formatPath(value)}`] : []
    };
  }
  if (action === "glob" || action === "grep") {
    const pattern = text(input.pattern) || resources[0] || "";
    const title = action === "glob" ? "Glob" : "Grep";
    return {
      icon: "✱",
      title: `${title} "${pattern}"`,
      lines: pattern ? [`Pattern: ${pattern}`] : []
    };
  }
  if (action === "shell") {
    const command = text(input.command);
    return {
      icon: "#",
      title: "Shell command",
      lines: command ? [`$ ${command}`] : resources.map((item) => `- ${item}`)
    };
  }
  if (action === "subagent") {
    const agent = text(input.agent) || "general";
    const description = text(input.description);
    return {
      icon: "#",
      title: `${titlecase(agent)} Subagent`,
      lines: description ? [`◉ ${description}`] : []
    };
  }
  if (action === "webfetch") {
    const url = text(input.url) || text(metadata.url);
    return {
      icon: "%",
      title: `WebFetch ${url}`,
      lines: url ? [`URL: ${url}`] : []
    };
  }
  if (action === "websearch") {
    const query = text(input.query) || text(metadata.query);
    const title = webSearchProviderLabel(metadata.provider);
    return {
      icon: "◈",
      title: query ? `${title} "${query}"` : title,
      lines: query ? [`Query: ${query}`] : []
    };
  }
  if (action === "lsp") {
    const file = text(input.path);
    const operation = text(input.operation) || "request";
    const line = finiteNumber(input.line);
    const character = finiteNumber(input.character);
    const position = line !== void 0 && character !== void 0 ? `${line}:${character}` : void 0;
    return {
      icon: "→",
      title: `LSP ${operation}${file ? ` ${formatPath(file)}${position ? `:${position}` : ""}` : ""}`,
      lines: [
        ...input.operation ? [`Operation: ${operation}`] : [],
        ...file ? [`Path: ${formatPath(file)}`] : [],
        ...position ? [`Position: ${position}`] : []
      ]
    };
  }
  if (action === "external_directory") {
    const raw = text(metadata.parentDir) || text(metadata.filepath) || resources[0] || "";
    const directory = wildcardDirectory(raw);
    return {
      icon: "←",
      title: `Access external directory ${formatPath(directory)}`,
      lines: resources.map((item) => `- ${item}`)
    };
  }
  if (action === "doom_loop") {
    return {
      icon: "⟳",
      title: "Continue after repeated failures",
      lines: ["This keeps the session running despite repeated failures."]
    };
  }
  return {
    icon: "⚙",
    title: `Call tool ${source.action}`,
    lines: [`Tool: ${source.action}`]
  };
}
function wildcardDirectory(value) {
  const wildcard = value.indexOf("*");
  if (wildcard === -1) return value;
  const prefix = value.slice(0, wildcard);
  if (/^[\\/]+$/.test(prefix) || /^[A-Za-z]:[\\/]$/.test(prefix)) return prefix;
  return prefix.replace(/[\\/]+$/, "");
}
function permissionAlwaysLines(input) {
  const save = input.save ?? [];
  if (save.length === 1 && save[0] === "*") {
    return [`This will always allow ${input.action} for this project.`];
  }
  return ["This will always allow the following patterns for this project.", ...save.map((item) => `- ${item}`)];
}
function permissionOptionLabel(option) {
  if (option === "once") return "Allow once";
  if (option === "always") return "Always allow";
  if (option === "reject") return "Reject";
  if (option === "confirm") return "Confirm";
  return "Cancel";
}
function normalizeInput(action, value) {
  const input = dict(value);
  const path = text(input.path) || text(input.filePath) || text(input.filepath);
  const agent = text(input.agent) || text(input.subagent_type);
  return {
    ...input,
    ...["read", "edit", "list", "lsp"].includes(action) && path ? { path } : {},
    ...action === "subagent" && agent ? { agent } : {}
  };
}
function dict(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value;
}
function text(value) {
  return typeof value === "string" ? value : "";
}

export { permissionAlwaysLines, permissionOptionLabel, permissionPresentation };
