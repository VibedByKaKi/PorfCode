import { SyntaxStyle } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import './theme.mjs';
import { TextAttributes2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function entrySyntax(theme, owner) {
  return SyntaxStyle.fromStyles(theme.block.syntax?.getAllStyles() ?? {}, owner);
}
function entryFailed(commit) {
  return commit.kind === "tool" && (commit.toolState === "error" || commit.part?.state.status === "error");
}
function entryLook(commit, theme) {
  if (commit.kind === "user") {
    return {
      fg: theme.user.body
      //attrs: TextAttributes.BOLD,
    };
  }
  if (entryFailed(commit)) {
    return {
      fg: theme.error.body,
      attrs: TextAttributes2.BOLD
    };
  }
  if (commit.phase === "final") {
    return {
      fg: theme.system.body
    };
  }
  if (commit.kind === "tool" && commit.phase === "start") {
    return {
      fg: theme.tool.start ?? theme.tool.body
    };
  }
  if (commit.kind === "assistant") {
    return { fg: theme.assistant.body };
  }
  if (commit.kind === "reasoning") {
    return {
      fg: theme.reasoning.body
    };
  }
  if (commit.kind === "error") {
    return {
      fg: theme.error.body,
      attrs: TextAttributes2.BOLD
    };
  }
  if (commit.kind === "tool") {
    return { fg: theme.tool.body };
  }
  return { fg: theme.system.body };
}
function entryColor(commit, theme) {
  if (commit.kind === "assistant") {
    return theme.entry.assistant.body;
  }
  if (commit.kind === "reasoning") {
    return theme.entry.reasoning.body;
  }
  if (entryFailed(commit)) {
    return theme.entry.error.body;
  }
  if (commit.kind === "tool") {
    return theme.block.text;
  }
  return entryLook(commit, theme.entry).fg;
}

export { entryColor, entryLook, entrySyntax };
