import { MarkdownRenderable } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { entryFlags, entryBody, entryDone, entryCanStream } from './entry.body.mjs';
import { monoMarkdownTableOptions, monoMarkdownRenderable } from './mono.mjs';
import { entryLook, entryColor, entrySyntax } from './scrollback.shared.mjs';
import { turnSummaryCommit } from './turn-summary.mjs';
import { separatorRows, spacerWriter, sameEntryGroup, turnSummaryWriter, entryWriter } from './scrollback.writer.mjs';
import './theme.mjs';
import { TextRenderable2, getTreeSitterClient2, CodeRenderable2, ImageRenderable2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';

function commitMarkdownBlocks(input) {
  if (input.endBlockExclusive <= input.startBlock) {
    return false;
  }
  const blocks = input.renderable.getChildren();
  const first = blocks[input.startBlock];
  const last = blocks[input.endBlockExclusive - 1];
  if (!first || !last) {
    return false;
  }
  const previous = blocks[input.startBlock - 1];
  const start = previous ? previous.y + previous.height : first.y;
  const end = last.y + last.height;
  input.beforeCommit?.();
  input.surface.commitRows(start, end, {
    trailingNewline: input.trailingNewline
  });
  return true;
}
function staticBody(commit, body, spaced) {
  if (spaced === 0 || body.type !== "text") {
    return body;
  }
  if (commit.kind !== "tool" || commit.phase !== "progress" || commit.toolState !== "completed") {
    return body;
  }
  if (!body.content.startsWith("\n")) {
    return body;
  }
  return {
    ...body,
    content: body.content.replace(/^\n/, "")
  };
}
class RunScrollbackStream {
  constructor(renderer, theme, options = {}) {
    this.renderer = renderer;
    this.theme = theme;
    this.markdown = options.markdown;
    this.treeSitterClient = options.treeSitterClient;
    this.wrote = options.wrote ?? false;
    this.shellOutput = options.shellOutput ?? (() => true);
    this.mono = options.mono ?? false;
    this.imagePreview = options.imagePreview ?? false;
    this.onThemeRelease = options.onThemeRelease;
  }
  tail;
  rendered;
  active;
  imageSurface;
  treeSitterClient;
  wrote;
  shellOutput;
  mono;
  imagePreview;
  markdown;
  destroyed = false;
  pendingThemes = [];
  pendingStyles = [];
  onThemeRelease;
  async setMono(mono) {
    if (this.mono === mono) return;
    const active = this.active;
    if (active?.body.type !== "markdown") await this.complete();
    this.mono = mono;
    if (active?.body.type !== "markdown") return;
    const next = this.createEntry(active.commit, active.body);
    this.active = { ...active, surface: next.surface, renderable: next.renderable, syntax: next.syntax };
    active.surface.destroy();
    active.syntax?.destroy();
    this.releasePendingThemes();
  }
  releasePendingThemes() {
    for (const style of this.pendingStyles.splice(0)) style.destroy();
    if (this.pendingThemes.length === 0) {
      return;
    }
    for (const theme of this.pendingThemes.splice(0)) this.onThemeRelease?.(theme);
  }
  setTheme(theme) {
    if (this.theme === theme) {
      return;
    }
    const previous = this.theme;
    this.theme = theme;
    const active = this.active;
    if (!active) {
      this.onThemeRelease?.(previous);
      return;
    }
    this.pendingThemes.push(previous);
    const style = entryLook(active.commit, theme.entry);
    if (active.renderable instanceof TextRenderable2) {
      active.renderable.fg = style.fg;
      active.renderable.attributes = style.attrs ?? 0;
      return;
    }
    active.renderable.fg = entryColor(active.commit, theme);
    const syntax = entrySyntax(theme, active.surface.renderContext.nativeScene);
    if (active.syntax) this.pendingStyles.push(active.syntax);
    active.syntax = syntax;
    active.renderable.syntaxStyle = syntax;
  }
  createEntry(commit, body) {
    const surface = this.renderer.createScrollbackSurface({
      startOnNewLine: entryFlags(commit).startOnNewLine
    });
    const style = entryLook(commit, this.theme.entry);
    const syntax = body.type === "text" ? void 0 : entrySyntax(this.theme, surface.renderContext.nativeScene);
    const treeSitterClient = body.type === "text" ? void 0 : this.treeSitterClient ??= getTreeSitterClient2();
    const renderable = body.type === "text" ? new TextRenderable2(surface.renderContext, {
      content: "",
      width: "100%",
      wrapMode: "word",
      fg: style.fg,
      attributes: style.attrs
    }) : body.type === "code" ? new CodeRenderable2(surface.renderContext, {
      content: "",
      filetype: body.filetype,
      syntaxStyle: syntax,
      width: "100%",
      wrapMode: "word",
      drawUnstyledText: false,
      streaming: true,
      fg: entryColor(commit, this.theme),
      treeSitterClient
    }) : new MarkdownRenderable(surface.renderContext, {
      content: "",
      syntaxStyle: syntax,
      width: "100%",
      streaming: true,
      tableOptions: this.mono ? monoMarkdownTableOptions : { style: "columns", widthMode: "content" },
      fg: entryColor(commit, this.theme),
      treeSitterClient
    });
    if (this.mono && renderable instanceof MarkdownRenderable) monoMarkdownRenderable(renderable);
    surface.root.add(renderable);
    const rows = separatorRows(this.rendered, commit, body);
    return {
      body,
      commit,
      surface,
      renderable,
      syntax,
      content: "",
      committedRows: 0,
      committedBlocks: 0,
      pendingSpacerRows: rows || (!this.rendered && this.wrote ? 1 : 0),
      rendered: false
    };
  }
  markRendered(commit) {
    if (!commit) {
      return;
    }
    this.rendered = commit;
  }
  writeSpacer(rows) {
    if (rows === 0) {
      return;
    }
    this.renderer.writeToScrollback(spacerWriter());
    this.wrote = false;
  }
  flushPendingSpacer(active) {
    this.writeSpacer(active.pendingSpacerRows);
    active.pendingSpacerRows = 0;
  }
  async flushActive(done, trailingNewline) {
    const active = this.active;
    if (!active) {
      return false;
    }
    if (active.body.type === "text") {
      if (!(active.renderable instanceof TextRenderable2)) {
        return false;
      }
      const renderable2 = active.renderable;
      renderable2.content = active.content;
      active.surface.render();
      this.releasePendingThemes();
      const targetRows = done ? active.surface.height : Math.max(active.committedRows, active.surface.height - 1);
      if (targetRows <= active.committedRows) {
        return false;
      }
      this.flushPendingSpacer(active);
      active.surface.commitRows(active.committedRows, targetRows, {
        trailingNewline: done && targetRows === active.surface.height ? trailingNewline : false
      });
      active.committedRows = targetRows;
      active.rendered = true;
      return true;
    }
    if (active.body.type === "code") {
      if (!(active.renderable instanceof CodeRenderable2)) {
        return false;
      }
      const renderable2 = active.renderable;
      renderable2.content = active.content;
      renderable2.streaming = !done;
      await active.surface.settle();
      this.releasePendingThemes();
      const targetRows = done ? active.surface.height : Math.max(active.committedRows, active.surface.height - 1);
      if (targetRows <= active.committedRows) {
        return false;
      }
      this.flushPendingSpacer(active);
      active.surface.commitRows(active.committedRows, targetRows, {
        trailingNewline: done && targetRows === active.surface.height ? trailingNewline : false
      });
      active.committedRows = targetRows;
      active.rendered = true;
      return true;
    }
    if (!(active.renderable instanceof MarkdownRenderable)) {
      return false;
    }
    const renderable = active.renderable;
    renderable.content = active.content;
    renderable.streaming = !done;
    await active.surface.settle();
    this.releasePendingThemes();
    const blockCount = renderable.getChildren().length;
    const targetBlockCount = done ? blockCount : Math.min(renderable.committedBlockCount, blockCount - 1);
    if (targetBlockCount <= active.committedBlocks) {
      return false;
    }
    if (commitMarkdownBlocks({
      surface: active.surface,
      renderable,
      startBlock: active.committedBlocks,
      endBlockExclusive: targetBlockCount,
      // Blocks followed by another end their rows; the gap above the next block goes out with that block.
      trailingNewline: done ? trailingNewline : true,
      beforeCommit: () => this.flushPendingSpacer(active)
    })) {
      active.committedBlocks = targetBlockCount;
      active.rendered = true;
      return true;
    }
    return false;
  }
  async finishActive(trailingNewline) {
    if (!this.active) {
      return void 0;
    }
    const active = this.active;
    try {
      await this.flushActive(true, trailingNewline);
    } finally {
      if (this.active === active) {
        this.active = void 0;
      }
      if (!active.surface.isDestroyed) {
        active.surface.destroy();
      }
      active.syntax?.destroy();
      this.releasePendingThemes();
    }
    return active.rendered ? active.commit : void 0;
  }
  async writeStreaming(commit, body) {
    if (!this.active || !sameEntryGroup(this.active.commit, commit) || this.active.body.type !== body.type) {
      this.markRendered(await this.finishActive(false));
      this.active = this.createEntry(commit, body);
    }
    this.active.body = body;
    this.active.commit = commit;
    this.active.content += body.content;
    await this.flushActive(false, false);
    if (this.active.rendered) {
      this.markRendered(this.active.commit);
    }
  }
  async writeImage(commit) {
    const surface = this.renderer.createScrollbackSurface(entryFlags(commit));
    this.imageSurface = surface;
    try {
      const image = new ImageRenderable2(surface.renderContext, {
        source: commit.image,
        fit: "fit",
        visible: false,
        alignSelf: "flex-start",
        flexShrink: 0
      });
      surface.root.add(image);
      await image.loadPromise;
      if (surface.isDestroyed) return;
      const body = entryBody(commit, { mono: this.mono });
      if (body.type !== "text") return;
      const style = entryLook(commit, this.theme.entry);
      const caption = new TextRenderable2(surface.renderContext, {
        content: body.content + (image.image ? "" : "\nNo preview"),
        width: "100%",
        wrapMode: "word",
        fg: style.fg,
        attributes: style.attrs,
        flexShrink: 0
      });
      surface.root.add(caption, 0);
      surface.render();
      if (image.image && !this.mono) {
        const resolution = this.renderer.resolution;
        const fitted = image.getFittedSize(
          Math.min(
            surface.width,
            resolution?.width ? Math.max(1, Math.floor(image.image.width * this.renderer.terminalWidth / resolution.width)) : Infinity
          ),
          Math.min(
            Math.max(0, this.renderer.terminalHeight - this.renderer.height - caption.height),
            resolution?.height ? Math.max(1, Math.floor(image.image.height * this.renderer.terminalHeight / resolution.height)) : Infinity
          ),
          image.cellAspectRatio
        );
        image.width = fitted.width;
        image.height = fitted.height;
        image.visible = fitted.width > 0 && fitted.height > 0;
        surface.render();
      }
      this.writeSpacer(separatorRows(this.rendered, commit, body) || (!this.rendered && this.wrote ? 1 : 0));
      surface.commitRows(0, surface.height, { trailingNewline: entryFlags(commit).trailingNewline });
      this.markRendered(commit);
    } finally {
      surface.destroy();
      this.imageSurface = void 0;
    }
  }
  async append(commit) {
    if (this.destroyed || this.renderer.isDestroyed) return;
    const same = sameEntryGroup(this.tail, commit);
    if (!same || commit.image) {
      this.markRendered(await this.finishActive(false));
    }
    if (this.destroyed || this.renderer.isDestroyed) return;
    if (commit.summary) {
      this.writeSpacer(1);
      this.renderer.writeToScrollback(turnSummaryWriter({ ...commit.summary, theme: this.theme, mono: this.mono }));
      this.markRendered(commit);
      this.tail = commit;
      return;
    }
    if (commit.image && this.imagePreview && !this.mono) {
      await this.writeImage(commit);
      this.tail = commit;
      return;
    }
    const body = entryBody(commit, { shellOutput: this.shellOutput(), mono: this.mono, markdown: this.markdown });
    if (body.type === "none") {
      if (entryDone(commit)) {
        this.markRendered(await this.finishActive(false));
      }
      this.tail = commit;
      return;
    }
    if (body.type !== "structured" && (entryCanStream(commit, body) || commit.kind === "tool" && commit.phase === "final" && body.type === "markdown")) {
      await this.writeStreaming(commit, body);
      if (entryDone(commit)) {
        this.markRendered(await this.finishActive(entryFlags(commit).trailingNewline));
      }
      this.tail = commit;
      return;
    }
    if (same) {
      this.markRendered(await this.finishActive(false));
    }
    const rows = separatorRows(this.rendered, commit, body);
    const spaced = rows || (!this.rendered && this.wrote ? 1 : 0);
    this.writeSpacer(spaced);
    this.renderer.writeToScrollback(
      entryWriter({
        commit,
        body: staticBody(commit, body, spaced),
        theme: this.theme,
        opts: { mono: this.mono }
      })
    );
    this.markRendered(commit);
    this.tail = commit;
  }
  resetActive() {
    if (!this.active) {
      return;
    }
    if (!this.active.surface.isDestroyed) {
      this.active.surface.destroy();
    }
    this.active.syntax?.destroy();
    this.active = void 0;
    this.releasePendingThemes();
  }
  async complete(trailingNewline = false) {
    this.markRendered(await this.finishActive(trailingNewline));
  }
  async writeTurnSummary(input) {
    await this.append(turnSummaryCommit(input));
  }
  destroy() {
    this.destroyed = true;
    this.imageSurface?.destroy();
    this.imageSurface = void 0;
    this.resetActive();
    this.releasePendingThemes();
  }
}

export { RunScrollbackStream };
