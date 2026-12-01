import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { takeWidth, truncate } from '../util/locale.mjs';
import { stringWidth } from '../util/string-width.node.mjs';
import { go } from '../logo.mjs';
import { monoTruncate } from './mono.mjs';
import { BoxRenderable2, TextRenderable2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';
import { StyledText2, fg2, TextAttributes2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

const SPLASH_TITLE_LIMIT = 50;
const SPLASH_TITLE_FALLBACK = "Untitled session";
function cells(line) {
  const list = [];
  for (const char of line) {
    if (char === "_") {
      list.push({ char: " ", mark: "full" });
      continue;
    }
    if (char === "^") {
      list.push({ char: "▀", mark: "mix" });
      continue;
    }
    if (char === "~") {
      list.push({ char: "▀", mark: "top" });
      continue;
    }
    list.push({ char, mark: "text" });
  }
  return list;
}
function title(text, mono = false) {
  if (!text) {
    return SPLASH_TITLE_FALLBACK;
  }
  let value = "";
  let gap = false;
  for (const char of text.trim()) {
    if (char === " " || char === "\n" || char === "\r" || char === "	") {
      gap = true;
      continue;
    }
    if (gap && value.length > 0) {
      value += " ";
    }
    value += char;
    gap = false;
  }
  if (!value) {
    return SPLASH_TITLE_FALLBACK;
  }
  return mono ? monoTruncate(value, SPLASH_TITLE_LIMIT) : truncate(value, SPLASH_TITLE_LIMIT);
}
function write(root, ctx, line) {
  if (line.left >= ctx.width) {
    return;
  }
  root.add(
    new TextRenderable2(ctx.renderContext, {
      position: "absolute",
      left: line.left,
      top: line.top,
      width: Math.max(1, ctx.width - line.left),
      height: 1,
      wrapMode: "none",
      content: line.text,
      fg: line.fg,
      bg: line.bg,
      attributes: line.attrs
    })
  );
}
function push(lines, left, top, text, fg2, bg, attrs) {
  lines.push({ left, top, text, fg: fg2, bg, attrs });
}
function draw(lines, row, input) {
  let x = input.left;
  for (const cell of cells(row)) {
    if (cell.mark === "full" || cell.mark === "mix") {
      push(lines, x, input.top, cell.char, input.fg, input.shadow, input.attrs);
      x += 1;
      continue;
    }
    if (cell.mark === "top") {
      push(lines, x, input.top, cell.char, input.shadow, void 0, input.attrs);
      x += 1;
      continue;
    }
    push(lines, x, input.top, cell.char, input.fg, void 0, input.attrs);
    x += 1;
  }
}
function buildExit(input, ctx) {
  const width = Math.max(1, ctx.width);
  const meta = splashMeta(input);
  const lines = [];
  const left = input.theme.left;
  const right = input.theme.right;
  const leftShadow = input.theme.leftShadow;
  const mark = input.mono ? ["[O]"] : go.right.slice(1);
  const top = 1;
  const body_left = (mark[0]?.length ?? 0) + 2;
  const session = "Session  ";
  const label = "Continue ";
  const command = `opencode mini -s ${meta.session_id}`;
  const wide = body_left + stringWidth(label + command) <= width;
  const commandHeight = wide ? 1 : Math.ceil(stringWidth(command) / width);
  if (wide) {
    for (let i = 0; i < mark.length; i += 1) {
      draw(lines, mark[i] ?? "", {
        left: 0,
        top: top + i,
        fg: left,
        shadow: leftShadow
      });
    }
    if (input.showSession !== false) {
      push(lines, body_left, top, session, left);
      push(lines, body_left + session.length, top, meta.title, right, void 0, TextAttributes2.BOLD);
    }
    push(lines, body_left, top + 1, label, left);
  }
  const height = top + (wide ? Math.max(mark.length, 2) : commandHeight);
  const root = new BoxRenderable2(ctx.renderContext, {
    position: "absolute",
    left: 0,
    top: 0,
    width,
    height
  });
  for (const line of lines) {
    write(root, ctx, line);
  }
  root.add(
    new TextRenderable2(ctx.renderContext, {
      position: "absolute",
      left: wide ? body_left + label.length : 0,
      top: wide ? top + 1 : top,
      width: wide ? width - body_left - label.length : width,
      height: commandHeight,
      wrapMode: "char",
      content: command,
      fg: right,
      attributes: TextAttributes2.BOLD
    })
  );
  return {
    root,
    width,
    height,
    rowColumns: width,
    startOnNewLine: true,
    trailingNewline: false
  };
}
function splashMeta(input) {
  return {
    title: title(input.title, input.mono),
    session_id: input.session_id
  };
}
function entrySplash(input) {
  return (ctx) => {
    const width = Math.max(1, ctx.width);
    const layout = entrySplashLayout({ ...input, width });
    const root = new BoxRenderable2(ctx.renderContext, {
      width,
      height: 2,
      paddingTop: 1,
      flexDirection: "row",
      overflow: "hidden"
    });
    root.add(
      new TextRenderable2(ctx.renderContext, {
        content: new StyledText2([fg2(input.theme.right)(layout.label), fg2(input.theme.left)(layout.metadata)]),
        width,
        height: 1,
        wrapMode: "none"
      })
    );
    return { root, width, height: 2, rowColumns: width, startOnNewLine: true, trailingNewline: false };
  };
}
function entrySplashLayout(input) {
  const detail = input.detail ?? "";
  const segments = detail.split(/[/\\]/).filter(Boolean);
  const leaf = segments.at(-1) ?? detail;
  const separator = input.mono ? " - " : " · ";
  const ellipsis = input.mono ? "..." : "…";
  const slash = detail.includes("\\") ? "\\" : "/";
  const paths = segments.slice(1).map((_, index) => ellipsis + slash + segments.slice(index + 1).join(slash)).reverse().filter((path) => stringWidth(path) < stringWidth(detail));
  let layout = { label: takeWidth("oc mini", input.width), version: "", path: "", metadata: "" };
  const stages = [
    { label: `${input.mono ? "[O]" : "▪"} oc mini` },
    ...leaf ? [{ path: leaf }] : [],
    ...input.version ? [{ version: input.version }] : [],
    ...paths.concat(detail ? [detail] : []).map((path) => ({ path }))
  ];
  for (const stage of stages) {
    const next = { ...layout, ...stage };
    const metadata = (next.version ? ` v${next.version}` : "") + (next.path ? separator + next.path : "");
    if (stringWidth(next.label + metadata) > input.width) break;
    layout = { ...next, metadata };
  }
  return layout;
}
function exitSplash(input) {
  return (ctx) => buildExit(input, ctx);
}

export { entrySplash, entrySplashLayout, exitSplash, splashMeta };
