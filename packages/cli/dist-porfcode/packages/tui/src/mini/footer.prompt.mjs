import { useRenderer, useTerminalDimensions, createElement, insertNode, setProp, insert, createComponent as createComponent2, effect, createTextNode, use } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { normalizePromptContent, deleteCells } from '../prompt/content.mjs';
import { deduplicatePromptImages, promptAttachmentLabel } from '../prompt/attachment.mjs';
import { resolvePastedAttachments } from '../component/prompt/local-attachment.mjs';
import { createTuiClipboard } from '../clipboard.mjs';
import fuzzysort from '../../../../_virtual/fuzzysort.mjs';
import path__default from 'path';
import { pathToFileURL } from 'node:url';
import { createSignal, createMemo, createEffect, createResource, onCleanup, onMount, Show, For } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { stringWidth } from '../util/string-width.node.mjs';
import { errorMessage } from '../util/error.mjs';
import { createPromptHistory, EXIT_COMMANDS, promptCopy, isNewCommand, isCompactCommand, isExitCommand, movePromptHistory, pushPromptHistory } from './prompt.shared.mjs';
import { parseFileLineRange, stripFileLineRange, parseSlashHead } from '../prompt/parse.mjs';
import { Keymap } from '../context/keymap.mjs';
import { realignEditorPromptParts, resolveEditorSlashValue } from './prompt.editor.mjs';
import { FOOTER_MENU_ROWS, FOOTER_COMPACT_WIDTH, createFooterMenuState } from './footer.menu.mjs';
import { EmptyBorder } from '../ui/border.mjs';
import { StyledText2, fg2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';
import { decodePasteBytes2, stripAnsiSequences2, measureEditText2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';
import { slashTriggerIndex, mentionTriggerIndex } from '../prompt/display.mjs';

const AUTOCOMPLETE_ROWS = FOOTER_MENU_ROWS;
const TEXTAREA_MIN_ROWS = 1;
const TEXTAREA_MAX_ROWS = 6;
const PROMPT_MAX_ROWS = TEXTAREA_MAX_ROWS + AUTOCOMPLETE_ROWS;
function footerPromptLayout(height, lines = TEXTAREA_MIN_ROWS, options = 0, statusRows = 1, images = false) {
  const padding = height >= PROMPT_MAX_ROWS + 4 ? 1 : 0;
  const available = Math.max(1, height - 1 - statusRows - padding * 2);
  const preview = images && options === 0 ? Math.min(4, available - Math.min(TEXTAREA_MAX_ROWS, Math.max(1, lines))) : 0;
  const imageRows = preview >= 3 ? preview : 0;
  const textarea = Math.max(1, Math.min(TEXTAREA_MAX_ROWS, available - imageRows - (options > 0 ? 1 : 0)));
  const rows = Math.min(textarea, Math.max(1, lines));
  const menu = options > 0 ? Math.max(1, Math.min(AUTOCOMPLETE_ROWS, options, available - rows)) : 0;
  return {
    padding,
    textarea,
    menu,
    images: imageRows,
    rows: rows + menu + imageRows
  };
}
function emptyPrompt(shell) {
  return shell ? {
    text: "",
    parts: [],
    mode: "shell"
  } : {
    text: "",
    parts: []
  };
}
function parseSlashCommand(text, commands) {
  const head = parseSlashHead(text);
  if (!head || head.name.length === 0) {
    return {
      type: "none"
    };
  }
  if (!commands) {
    return {
      type: "pending"
    };
  }
  const item = commands.find((entry) => entry.name === head.name);
  if (!item) {
    return {
      type: "none"
    };
  }
  return {
    type: "command",
    command: {
      name: head.name,
      arguments: head.arguments,
      ...item.source ? {
        source: item.source
      } : {}
    }
  };
}
function selectedCommand(text, command) {
  if (!command) {
    return;
  }
  const head = parseSlashHead(text);
  if (!head || head.name !== command.name) {
    return;
  }
  return {
    name: command.name,
    arguments: head.arguments,
    ...command.source ? {
      source: command.source
    } : {}
  };
}
function RunPromptBody(props) {
  const renderer = useRenderer();
  let area;
  let pasteTick;
  const refreshPasteLayout = () => {
    if (pasteTick) {
      clearTimeout(pasteTick);
    }
    pasteTick = setTimeout(() => {
      pasteTick = void 0;
      if (!area || area.isDestroyed) {
        return;
      }
      area.invalidateIntrinsicSize();
      renderer.requestRender();
      void renderer.idle().then(() => {
        if (!area || area.isDestroyed) {
          return;
        }
        props.onContentChange();
      }).catch(() => {
      });
    }, 0);
  };
  onMount(() => {
    props.bind(area);
  });
  onCleanup(() => {
    if (pasteTick) {
      clearTimeout(pasteTick);
    }
    props.bind(void 0);
  });
  return (() => {
    var _el$ = createElement("box"), _el$2 = createElement("box"), _el$7 = createElement("textarea");
    insertNode(_el$, _el$2);
    setProp(_el$, "width", "100%");
    insertNode(_el$2, _el$7);
    setProp(_el$2, "border", ["left"]);
    setProp(_el$2, "paddingLeft", 1);
    setProp(_el$2, "paddingRight", 2);
    insert(_el$2, createComponent2(Show, {
      get when() {
        return props.layout().images > 0;
      },
      get children() {
        var _el$3 = createElement("box");
        setProp(_el$3, "width", "100%");
        setProp(_el$3, "flexDirection", "row");
        setProp(_el$3, "gap", 1);
        insert(_el$3, createComponent2(For, {
          get each() {
            return props.images().slice(0, 3).map((image) => image.uri);
          },
          children: (image, index) => {
            const [failed, setFailed] = createSignal(false);
            return (() => {
              var _el$8 = createElement("box");
              setProp(_el$8, "height", "100%");
              setProp(_el$8, "flexShrink", 1);
              insert(_el$8, createComponent2(Show, {
                get when() {
                  return !failed();
                },
                get fallback() {
                  return (() => {
                    var _el$0 = createElement("text");
                    insertNode(_el$0, createTextNode(`No preview`));
                    effect((_$p) => setProp(_el$0, "fg", props.theme().muted, _$p));
                    return _el$0;
                  })();
                },
                get children() {
                  var _el$9 = createElement("image");
                  setProp(_el$9, "source", image);
                  setProp(_el$9, "fit", "fit");
                  setProp(_el$9, "protocol", "auto");
                  setProp(_el$9, "width", "100%");
                  setProp(_el$9, "height", "100%");
                  setProp(_el$9, "onError", () => setFailed(true));
                  effect((_$p) => setProp(_el$9, "id", `mini-prompt-image-${index()}`, _$p));
                  return _el$9;
                }
              }));
              effect((_$p) => setProp(_el$8, "width", props.layout().images * 2, _$p));
              return _el$8;
            })();
          }
        }), null);
        insert(_el$3, createComponent2(Show, {
          get when() {
            return props.images().length > 3;
          },
          get children() {
            var _el$4 = createElement("text"), _el$5 = createTextNode(`+`), _el$6 = createTextNode(` more`);
            insertNode(_el$4, _el$5);
            insertNode(_el$4, _el$6);
            setProp(_el$4, "wrapMode", "none");
            setProp(_el$4, "truncate", true);
            insert(_el$4, () => props.images().length - 3, _el$6);
            effect((_$p) => setProp(_el$4, "fg", props.theme().muted, _$p));
            return _el$4;
          }
        }), null);
        effect((_$p) => setProp(_el$3, "height", props.layout().images, _$p));
        return _el$3;
      }
    }), _el$7);
    use((next) => {
      area = next;
    }, _el$7);
    setProp(_el$7, "width", "100%");
    setProp(_el$7, "minHeight", 1);
    setProp(_el$7, "wrapMode", "word");
    setProp(_el$7, "onPaste", (event) => {
      void props.onPaste(event).finally(refreshPasteLayout);
    });
    effect((_p$) => {
      var _v$ = props.layout().padding, _v$2 = props.layout().padding, _v$3 = props.rail(), _v$4 = {
        ...EmptyBorder,
        vertical: props.mono ? "|" : "┃"
      }, _v$5 = props.onSizeChange, _v$6 = props.layout().textarea, _v$7 = props.placeholder(), _v$8 = props.theme().muted, _v$9 = props.theme().text, _v$0 = props.theme().text, _v$1 = props.background(), _v$10 = props.background(), _v$11 = props.theme().text, _v$12 = props.cursorStyle, _v$13 = props.onSubmit, _v$14 = props.onKeyDown, _v$15 = props.onContentChange;
      _v$ !== _p$.e && (_p$.e = setProp(_el$, "paddingTop", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = setProp(_el$, "paddingBottom", _v$2, _p$.t));
      _v$3 !== _p$.a && (_p$.a = setProp(_el$2, "borderColor", _v$3, _p$.a));
      _v$4 !== _p$.o && (_p$.o = setProp(_el$2, "customBorderChars", _v$4, _p$.o));
      _v$5 !== _p$.i && (_p$.i = setProp(_el$2, "onSizeChange", _v$5, _p$.i));
      _v$6 !== _p$.n && (_p$.n = setProp(_el$7, "maxHeight", _v$6, _p$.n));
      _v$7 !== _p$.s && (_p$.s = setProp(_el$7, "placeholder", _v$7, _p$.s));
      _v$8 !== _p$.h && (_p$.h = setProp(_el$7, "placeholderColor", _v$8, _p$.h));
      _v$9 !== _p$.r && (_p$.r = setProp(_el$7, "textColor", _v$9, _p$.r));
      _v$0 !== _p$.d && (_p$.d = setProp(_el$7, "focusedTextColor", _v$0, _p$.d));
      _v$1 !== _p$.l && (_p$.l = setProp(_el$7, "backgroundColor", _v$1, _p$.l));
      _v$10 !== _p$.u && (_p$.u = setProp(_el$7, "focusedBackgroundColor", _v$10, _p$.u));
      _v$11 !== _p$.c && (_p$.c = setProp(_el$7, "cursorColor", _v$11, _p$.c));
      _v$12 !== _p$.w && (_p$.w = setProp(_el$7, "cursorStyle", _v$12, _p$.w));
      _v$13 !== _p$.m && (_p$.m = setProp(_el$7, "onSubmit", _v$13, _p$.m));
      _v$14 !== _p$.f && (_p$.f = setProp(_el$7, "onKeyDown", _v$14, _p$.f));
      _v$15 !== _p$.y && (_p$.y = setProp(_el$7, "onContentChange", _v$15, _p$.y));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0,
      o: void 0,
      i: void 0,
      n: void 0,
      s: void 0,
      h: void 0,
      r: void 0,
      d: void 0,
      l: void 0,
      u: void 0,
      c: void 0,
      w: void 0,
      m: void 0,
      f: void 0,
      y: void 0
    });
    return _el$;
  })();
}
function createPromptState(input) {
  const renderer = useRenderer();
  const term = useTerminalDimensions();
  const [lines, setLines] = createSignal(TEXTAREA_MIN_ROWS);
  const [statusRows, setStatusRows] = createSignal(1);
  const [shell, setShell] = createSignal(false);
  const placeholder = createMemo(() => {
    if (shell()) {
      return new StyledText2([fg2(input.theme().muted)('Run a command… "git status"')]);
    }
    if (!input.state().first) {
      return "";
    }
    return new StyledText2([fg2(input.theme().muted)(`Ask anything, / for commands, @ for context${input.mono() ? "..." : "…"}`)]);
  });
  let history = createPromptHistory(input.history?.());
  createEffect(() => {
    history = createPromptHistory(input.history?.());
  });
  let draft = {
    text: "",
    parts: []
  };
  let draftCursor = 0;
  let stash = {
    text: "",
    parts: []
  };
  let area;
  const measure = (text) => measureEditText2(text, {
    widthMethod: renderer.widthMethod
  });
  let tick = false;
  let prev = input.view();
  let type = 0;
  let parts = [];
  let marks = /* @__PURE__ */ new Map();
  const [draftParts, setDraftParts] = createSignal([]);
  const attachments = createMemo(() => draftParts().flatMap((part) => part.type === "file" ? [{
    uri: part.url,
    name: part.filename,
    description: part.description,
    mention: part.source?.text ? {
      start: part.source.text.start,
      end: part.source.text.end,
      text: part.source.text.value
    } : void 0
  }] : []));
  const images = createMemo(() => (deduplicatePromptImages(attachments()) ?? []).filter((file) => file.uri.startsWith("data:image/")));
  let clipboard;
  let pasteQueue;
  let applyingPaste = false;
  let disposed = false;
  let revision = 0;
  const [mode, setMode] = createSignal(false);
  const [at, setAt] = createSignal(0);
  const [query, setQuery] = createSignal("");
  const visible = createMemo(() => mode() !== false);
  const setShellMode = (value) => {
    revision += 1;
    setShell(value);
    draft = value ? {
      ...draft,
      mode: "shell"
    } : {
      text: draft.text,
      parts: structuredClone(draft.parts)
    };
  };
  const width = createMemo(() => Math.max(0, input.width() - (input.width() < FOOTER_COMPACT_WIDTH ? 2 : 4)));
  const agents = createMemo(() => {
    return input.agents().filter((item) => !item.hidden && item.mode !== "primary").map((item) => ({
      kind: "mention",
      display: "@" + item.name,
      value: item.id,
      part: {
        type: "agent",
        name: item.id,
        source: {
          start: 0,
          end: 0,
          value: ""
        }
      }
    }));
  });
  const references = createMemo(() => {
    return input.references().map((item) => ({
      kind: "mention",
      display: "@" + item.name,
      value: item.name,
      description: item.description ?? (item.source.type === "git" ? item.source.repository : item.source.path),
      part: {
        type: "file",
        mime: "application/x-directory",
        filename: item.name,
        url: pathToFileURL(item.path).href,
        source: {
          type: "file",
          path: item.name,
          text: {
            start: 0,
            end: 0,
            value: ""
          }
        }
      }
    }));
  });
  const [fileResults] = createResource(query, async (value) => {
    if (!visible() || mode() !== "mention") {
      return [];
    }
    const next = parseFileLineRange(value);
    const list = await input.findFiles(next.base);
    return list.map((item) => {
      const url = pathToFileURL(path__default.resolve(input.directory(), item));
      let filename = item;
      if (next.lineRange && !item.endsWith("/")) {
        filename = `${item}#${next.lineRange.startLine}${next.lineRange.endLine ? `-${next.lineRange.endLine}` : ""}`;
        url.searchParams.set("start", String(next.lineRange.startLine));
        if (next.lineRange.endLine !== void 0) {
          url.searchParams.set("end", String(next.lineRange.endLine));
        }
      }
      return {
        kind: "mention",
        display: "@" + filename,
        value: filename,
        directory: item.endsWith("/"),
        part: {
          type: "file",
          mime: item.endsWith("/") ? "application/x-directory" : "text/plain",
          filename,
          url: url.href,
          source: {
            type: "file",
            path: item,
            text: {
              start: 0,
              end: 0,
              value: ""
            }
          }
        }
      };
    });
  }, {
    initialValue: []
  });
  const files = createMemo(() => fileResults().map((item) => {
    const parts2 = item.value.split("/");
    const paths = parts2.slice(0, item.directory ? -1 : void 0).map((_, index) => "@" + parts2.slice(index).join("/"));
    return {
      ...item,
      display: paths.find((value) => stringWidth(value) <= width()) ?? paths.at(-1) ?? item.display
    };
  }));
  const mentionOptions = createMemo(() => [...agents(), ...files(), ...references()]);
  const slashOptions = createMemo(() => {
    const builtins = [{
      kind: "slash",
      action: "editor",
      name: "editor",
      display: "/editor",
      description: "compose in your external editor"
    }, {
      kind: "slash",
      action: "settings",
      name: "settings",
      display: "/settings",
      description: "configure Mini transcript output"
    }, {
      kind: "slash",
      name: "new",
      display: "/new",
      description: "start a new session"
    }, {
      kind: "slash",
      name: "compact",
      display: "/compact",
      description: "compact older session context to free space"
    }, ...EXIT_COMMANDS.map((name) => ({
      kind: "slash",
      name,
      display: `/${name}`,
      description: "close OpenCode"
    }))];
    const hidden = new Set(builtins.map((item) => item.name));
    return [...(input.commands() ?? []).filter((item) => !hidden.has(item.name)).map((item) => ({
      kind: "slash",
      name: item.name,
      display: `/${item.name}${item.source === "mcp" ? ":mcp" : ""}`,
      description: item.description
    })), ...builtins].sort((a, b) => a.display.localeCompare(b.display));
  });
  const options = createMemo(() => {
    const mixed = mode() === "slash" ? slashOptions() : mentionOptions();
    if (!query()) {
      return mixed;
    }
    const next = stripFileLineRange(query());
    if (mode() === "mention") {
      return [...fuzzysort.go(next, agents(), {
        keys: ["value", "display", "description"]
      }).map((item) => item.obj), ...files(), ...fuzzysort.go(next, references(), {
        keys: ["value", "display", "description"]
      }).map((item) => item.obj)];
    }
    return fuzzysort.go(next, mixed, {
      keys: [(item) => (item.kind === "mention" ? item.value : item.name).trimEnd(), "display", "description"]
    }).map((item) => item.obj);
  });
  const layout = createMemo(() => {
    term();
    return footerPromptLayout(renderer.terminalHeight, lines(), visible() ? Math.max(1, options().length) : 0, statusRows(), input.imagePreview === true && !input.mono() && !shell() && images().length > 0);
  });
  const menu = createFooterMenuState({
    count: () => options().length,
    limit: () => Math.max(1, layout().menu)
  });
  const hide = () => {
    setMode(false);
    setQuery("");
    menu.reset();
  };
  const syncRows = () => {
    if (!area || area.isDestroyed) {
      return;
    }
    setLines(Math.max(area.lineCount, area.virtualLineCount));
    input.onRows(layout().rows);
  };
  const scheduleRows = () => {
    if (tick) {
      return;
    }
    tick = true;
    queueMicrotask(() => {
      tick = false;
      syncRows();
    });
  };
  const syncParts = () => {
    if (!area || area.isDestroyed || type === 0) {
      return;
    }
    const next = parts.map((part) => part.type === "file" && !part.source?.text ? part : void 0);
    let tracked = 0;
    for (const item of area.extmarks.getAllForTypeId(type)) {
      const idx = marks.get(item.id);
      const part = idx === void 0 ? item.data : parts[idx];
      if (!part) {
        continue;
      }
      const text = area.getTextRange(item.start, item.end);
      const prev2 = part.type === "agent" ? part.source?.value ?? "@" + part.name : part.type === "skill" ? part.source?.value ?? "/" + part.id : part.source?.text.value ?? "@" + (part.filename ?? "");
      if (text !== prev2) {
        continue;
      }
      const copy = structuredClone(part);
      if (copy.type === "agent" || copy.type === "skill") {
        copy.source = {
          start: item.start,
          end: item.end,
          value: text
        };
      }
      if (copy.type === "file" && copy.source?.text) {
        copy.source.text.start = item.start;
        copy.source.text.end = item.end;
        copy.source.text.value = text;
      }
      if (idx === void 0) {
        next.push(copy);
        continue;
      }
      tracked += 1;
      next[idx] = copy;
    }
    const retained = next.filter((part) => part !== void 0);
    const stale = tracked !== marks.size || retained.length !== parts.length;
    parts = retained;
    if (stale) {
      restoreParts(retained);
    }
  };
  const clearParts = () => {
    if (area && !area.isDestroyed) {
      area.extmarks.clear();
    }
    parts = [];
    marks = /* @__PURE__ */ new Map();
    setDraftParts([]);
  };
  const restoreParts = (value) => {
    clearParts();
    parts = value.filter((item) => item.type === "file" || item.type === "agent" || item.type === "skill").map((item) => structuredClone(item));
    setDraftParts(parts);
    if (!area || area.isDestroyed || type === 0) {
      return;
    }
    const box = area;
    parts.forEach((item, idx) => {
      const start = item.type === "file" ? item.source?.text.start : item.source?.start;
      const end = item.type === "file" ? item.source?.text.end : item.source?.end;
      if (start === void 0 || end === void 0) {
        return;
      }
      const id = box.extmarks.create({
        start,
        end,
        virtual: true,
        typeId: type,
        data: item
      });
      marks.set(id, idx);
    });
  };
  const restore = (value, cursor = Infinity) => {
    revision += 1;
    draft = promptCopy(value);
    draftCursor = cursor;
    setShell(value.mode === "shell");
    if (!area || area.isDestroyed) {
      return;
    }
    hide();
    area.setText(value.text);
    restoreParts(value.parts);
    area.cursorOffset = Math.min(cursor, measure(value.text));
    scheduleRows();
    area.focus();
  };
  const resetDraft = () => {
    revision += 1;
    if (area && !area.isDestroyed) {
      area.setText("");
    }
    clearParts();
    hide();
    draft = emptyPrompt(shell());
    draftCursor = 0;
    if (!area || area.isDestroyed) {
      return;
    }
    scheduleRows();
    area.focus();
  };
  const refresh = () => {
    if (!area || area.isDestroyed) {
      return;
    }
    const cursor = area.cursorOffset;
    const beforeCursor = area.getTextRange(0, cursor);
    const slashAt = slashTriggerIndex(beforeCursor, renderer.widthMethod);
    const slash = slashAt === void 0 ? void 0 : {
      at: slashAt,
      value: area.getTextRange(slashAt + 1, cursor)
    };
    if (mode() === "slash") {
      if (slash === void 0) {
        hide();
        return;
      }
      setAt(slash.at);
      setQuery(slash.value);
      return;
    }
    if (slash !== void 0) {
      setAt(slash.at);
      menu.reset();
      setMode("slash");
      setQuery(slash.value);
      return;
    }
    if (visible() && mode() === "mention") {
      const query2 = area.getTextRange(at(), cursor);
      if (cursor <= at() || /\s/.test(query2)) {
        hide();
        return;
      }
      setQuery(area.getTextRange(at() + 1, cursor));
      return;
    }
    if (cursor === 0) {
      return;
    }
    const idx = mentionTriggerIndex(beforeCursor, renderer.widthMethod);
    if (idx !== void 0) {
      setAt(idx);
      menu.reset();
      setMode("mention");
      setQuery(area.getTextRange(idx + 1, cursor));
    }
  };
  const bind = (next) => {
    if (area === next) {
      return;
    }
    if (area && !area.isDestroyed) {
      draftCursor = area.cursorOffset;
      area.off("line-info-change", scheduleRows);
    }
    area = next;
    if (!area || area.isDestroyed) {
      return;
    }
    if (type === 0) {
      type = area.extmarks.registerType("run-direct-prompt-part");
    }
    area.on("line-info-change", scheduleRows);
    queueMicrotask(() => {
      if (!area || area.isDestroyed || !input.prompt()) {
        return;
      }
      restore(draft, draftCursor);
      refresh();
    });
  };
  const syncDraft = () => {
    if (!area || area.isDestroyed) {
      return;
    }
    syncParts();
    setDraftParts(parts);
    const command = shell() ? void 0 : selectedCommand(area.plainText, draft.command);
    draft = shell() ? {
      text: area.plainText,
      parts: structuredClone(parts),
      mode: "shell"
    } : {
      text: area.plainText,
      parts: structuredClone(parts),
      ...command ? {
        command
      } : {}
    };
  };
  const pasteAttachment = (file) => {
    if (!area || area.isDestroyed) return;
    syncDraft();
    const value = promptAttachmentLabel(attachments(), {
      uri: file.uri,
      name: file.filename
    });
    area.insertText(value + " ");
    const end = area.cursorOffset - 1;
    const start = end - measure(value);
    const part = {
      type: "file",
      url: file.uri,
      filename: file.filename,
      mime: file.uri.slice(5, file.uri.indexOf(";")),
      source: {
        type: "file",
        text: {
          start,
          end,
          value
        }
      }
    };
    const id = area.extmarks.create({
      start,
      end,
      virtual: true,
      typeId: type,
      data: part
    });
    marks.set(id, parts.length);
    parts.push(part);
    syncDraft();
  };
  const paste = (text) => {
    const next = (pasteQueue ?? Promise.resolve()).then(async () => {
      const target = area;
      if (disposed || !target || target.isDestroyed || !input.prompt()) return;
      const before = revision;
      const changed = () => disposed || area !== target || target.isDestroyed || revision !== before || !input.prompt();
      const content = text === void 0 ? await (input.clipboard ?? (clipboard ??= createTuiClipboard(renderer))).read() : {
        mime: "text/plain",
        data: text
      };
      if (!content || changed()) return;
      const image = content.mime.startsWith("image/");
      if (image && shell()) {
        input.onStatus("image attachments are unavailable in shell mode");
        return;
      }
      if (!image && content.mime !== "text/plain") return;
      const normalized = image ? content.data : stripAnsiSequences2(content.data).replace(/\r\n?/g, "\n");
      const files2 = image ? [{
        type: "file",
        uri: `data:${content.mime};base64,${content.data}`,
        filename: "clipboard"
      }] : shell() ? void 0 : await resolvePastedAttachments(normalized, process.platform);
      if (changed()) return;
      applyingPaste = true;
      try {
        files2?.forEach((file) => {
          if (file.type === "file") {
            pasteAttachment(file);
            return;
          }
          target.insertText(file.content);
        });
        if (!files2) target.insertText(normalized);
      } finally {
        applyingPaste = false;
      }
      hide();
      syncDraft();
      target.invalidateIntrinsicSize();
      renderer.requestRender();
      scheduleRows();
    }).catch((error) => {
      revision += 1;
      if (!disposed) input.onStatus(errorMessage(error));
    }).finally(() => {
      if (pasteQueue === next) pasteQueue = void 0;
    });
    pasteQueue = next;
    return next;
  };
  const onPaste = (event) => {
    event.preventDefault();
    return paste(event.bytes.length ? decodePasteBytes2(event.bytes) : void 0);
  };
  const push = (value) => {
    history = pushPromptHistory(history, value);
  };
  const move = (dir, event) => {
    if (!area || area.isDestroyed) {
      return false;
    }
    if (history.index === null && dir === -1) {
      stash = promptCopy(draft);
    }
    const next = movePromptHistory(history, dir, area.plainText, area.cursorOffset, renderer.widthMethod);
    if (!next.apply || next.text === void 0 || next.cursor === void 0) {
      return false;
    }
    history = next.state;
    const value = next.state.index === null ? stash : next.state.items[next.state.index] ?? {
      text: next.text,
      parts: []
    };
    restore(value, next.cursor);
    event.preventDefault();
    return true;
  };
  const historyCommand = (dir, event) => {
    if (move(dir, event)) return;
    if (!area || area.isDestroyed) return false;
    const endOffset = measure(area.plainText);
    if (dir === -1) {
      if (area.cursorOffset === 0) return false;
      if (area.visualCursor.visualRow === 0) {
        area.cursorOffset = 0;
        return;
      }
      area.moveCursorUp();
      return;
    }
    const end = typeof area.height === "number" && Number.isFinite(area.height) && area.height > 0 ? area.height - 1 : Math.max(0, (area.virtualLineCount ?? 1) - 1);
    if (area.cursorOffset === endOffset) return false;
    if (area.visualCursor.visualRow === end) {
      area.cursorOffset = endOffset;
      return;
    }
    area.moveCursorDown();
  };
  const requestExit = () => {
    const text = area && !area.isDestroyed ? area.plainText : draft.text;
    revision += 1;
    if (input.prompt() && (text.length > 0 || draft.parts.some((part) => part.type === "file"))) {
      input.onInputClear();
      resetDraft();
      return true;
    }
    return input.onExitRequest ? input.onExitRequest() : (input.onExit(), true);
  };
  const cancelAutocomplete = () => {
    if (!area || area.isDestroyed) {
      return;
    }
    deleteCells(area, at(), area.cursorOffset);
    hide();
    syncDraft();
    scheduleRows();
    area.focus();
  };
  const openEditor = async (inputValue) => {
    input.onInputClear();
    syncDraft();
    hide();
    const current = promptCopy(draft);
    try {
      const content = await input.onEditorOpen({
        value: inputValue?.value ?? current.text
      });
      if (content === void 0) {
        return;
      }
      const normalized = normalizePromptContent(content);
      restore({
        text: normalized,
        parts: realignEditorPromptParts(normalized, current.parts, renderer.widthMethod),
        ...current.mode ? {
          mode: current.mode
        } : {},
        ...current.command ? {
          command: current.command
        } : {}
      });
    } catch {
      restore(current);
      input.onStatus("failed to open editor");
    }
  };
  const select = (item, delivery = "steer") => {
    const next = options()[menu.selected()];
    if (!next || !area || area.isDestroyed) {
      return;
    }
    if (next.kind === "slash") {
      if (next.action === "editor") {
        void openEditor({
          value: resolveEditorSlashValue(area.plainText)
        });
        return;
      }
      if (next.action === "settings" && !shell()) {
        cancelAutocomplete();
        input.onSettings();
        return;
      }
      const cursor2 = area.cursorOffset;
      const head = parseSlashHead(area.plainText);
      const local = !shell() && (next.name === "new" || isExitCommand(`/${next.name}`));
      const separator = !shell() && !local && head && /\s/.test(area.plainText[head.end] ?? "") ? "" : " ";
      const text2 = `/${next.name}${separator}`;
      deleteCells(area, 0, shell() || !head ? cursor2 : measure(local ? area.plainText : area.plainText.slice(0, head.end)));
      area.insertText(text2);
      area.cursorOffset = measure(text2);
      hide();
      syncDraft();
      if (!shell()) {
        submitPrompt(promptCopy(draft), delivery);
        return;
      }
      scheduleRows();
      area.focus();
      return;
    }
    const cursor = area.cursorOffset;
    const append = "@" + next.value + (area.getTextRange(cursor, cursor + 1) === " " ? "" : " ");
    deleteCells(area, at(), cursor);
    area.insertText(append);
    const text = "@" + next.value;
    const startOffset = at();
    const endOffset = startOffset + measure(text);
    const part = structuredClone(next.part);
    if (part.type === "agent") {
      part.source = {
        start: startOffset,
        end: endOffset,
        value: text
      };
    }
    if (part.type === "file" && part.source?.text) {
      part.source.text.start = startOffset;
      part.source.text.end = endOffset;
      part.source.text.value = text;
    }
    if (part.type === "file") {
      const prev2 = parts.findIndex((item2) => item2.type === "file" && item2.url === part.url);
      if (prev2 !== -1) {
        const mark = [...marks.entries()].find((item2) => item2[1] === prev2)?.[0];
        if (mark !== void 0) {
          area.extmarks.delete(mark);
        }
        parts = parts.filter((_, idx) => idx !== prev2);
        marks = new Map([...marks.entries()].filter((item2) => item2[0] !== mark).map((item2) => [item2[0], item2[1] > prev2 ? item2[1] - 1 : item2[1]]));
      }
    }
    const id = area.extmarks.create({
      start: startOffset,
      end: endOffset,
      virtual: true,
      typeId: type,
      data: part
    });
    marks.set(id, parts.length);
    parts.push(part);
    hide();
    syncDraft();
    scheduleRows();
    area.focus();
  };
  const expand = () => {
    const next = options()[menu.selected()];
    if (!next || next.kind !== "mention" || !next.directory || !area || area.isDestroyed) {
      return;
    }
    deleteCells(area, at(), area.cursorOffset);
    area.insertText("@" + next.value);
    syncDraft();
    refresh();
  };
  const baseBindingsEnabled = () => {
    const current = input.view();
    if (current === "command") return false;
    if (current === "skill") return false;
    if (current === "model") return false;
    if (current === "variant") return false;
    if (current === "settings") return false;
    if (current === "queued-menu") return false;
    if (current === "subagent-menu") return false;
    return true;
  };
  Keymap.createLayer(() => ({
    enabled: baseBindingsEnabled(),
    commands: [{
      id: "prompt.clear",
      title: "Clear prompt or exit",
      group: "Prompt",
      run() {
        if (requestExit()) return;
        return false;
      }
    }]
  }));
  Keymap.createLayer(() => ({
    enabled: input.prompt(),
    commands: [{
      id: "prompt.paste",
      title: "Paste",
      group: "Prompt",
      run: () => paste()
    }, {
      id: "session.interrupt",
      title: "Interrupt session",
      group: "Session",
      run() {
        if (input.onInterrupt()) return;
        return false;
      }
    }]
  }));
  Keymap.createLayer(() => ({
    priority: 1,
    enabled: input.prompt() && (!visible() || mode() === "slash"),
    commands: [{
      id: "prompt.queue",
      title: "Queue prompt",
      group: "Prompt",
      palette: true,
      run() {
        onSubmit("queue");
      }
    }]
  }));
  Keymap.createLayer(() => ({
    priority: 1,
    enabled: input.prompt() && !visible(),
    commands: [{
      id: "prompt.editor",
      title: "Open editor",
      group: "Prompt",
      run() {
        void openEditor();
      }
    }]
  }));
  Keymap.createLayer(() => ({
    priority: 1,
    enabled: input.prompt() && !visible(),
    commands: [{
      id: "prompt.history.previous",
      title: "Previous prompt history",
      group: "Prompt",
      run(_input, event) {
        if (!event) return false;
        return historyCommand(-1, event);
      }
    }, {
      id: "prompt.history.next",
      title: "Next prompt history",
      group: "Prompt",
      run(_input, event) {
        if (!event) return false;
        return historyCommand(1, event);
      }
    }]
  }));
  Keymap.createLayer(() => ({
    enabled: input.prompt() && !visible(),
    commands: [{
      bind: "!",
      title: "Shell mode",
      group: "Prompt",
      run() {
        if (shell()) return false;
        if (!area || area.isDestroyed) return false;
        if (area.cursorOffset !== 0) return false;
        setShellMode(true);
      }
    }]
  }));
  Keymap.createLayer(() => ({
    enabled: input.prompt() && shell() && !visible(),
    commands: [{
      bind: "escape",
      title: "Exit shell mode",
      group: "Prompt",
      run: () => setShellMode(false)
    }, {
      bind: "backspace",
      title: "Exit shell mode",
      group: "Prompt",
      run() {
        if (!area || area.isDestroyed) return false;
        if (area.cursorOffset !== 0) return false;
        setShellMode(false);
      }
    }]
  }));
  Keymap.createLayer(() => ({
    enabled: input.prompt() && visible(),
    commands: [{
      id: "prompt.autocomplete.prev",
      title: "Previous autocomplete item",
      group: "Autocomplete",
      run: () => menu.move(-1)
    }, {
      id: "prompt.autocomplete.next",
      title: "Next autocomplete item",
      group: "Autocomplete",
      run: () => menu.move(1)
    }, {
      id: "prompt.autocomplete.hide",
      title: "Hide autocomplete",
      group: "Autocomplete",
      run: cancelAutocomplete
    }, {
      id: "prompt.autocomplete.select",
      title: "Select autocomplete item",
      group: "Autocomplete",
      run() {
        if (mode() === "slash" && options().length === 0) {
          hide();
          return;
        }
        select();
      }
    }, {
      id: "prompt.autocomplete.complete",
      title: "Complete autocomplete item",
      group: "Autocomplete",
      run() {
        if (mode() === "slash" && options().length === 0) {
          hide();
          return;
        }
        const item = options()[menu.selected()];
        if (item?.kind === "mention" && item.directory) {
          expand();
          return;
        }
        select();
      }
    }]
  }));
  const onKeyDown = (event) => {
    if (input.state().phase === "idle" && event.name.toLowerCase() === "escape") {
      input.onInputClear();
    }
  };
  let submitting = false;
  const submitPrompt = (next, delivery = "steer") => {
    if (!area || area.isDestroyed) {
      draft = promptCopy(next);
      draftCursor = Infinity;
    }
    if (visible()) {
      if (mode() !== "slash" || options().length > 0) {
        select(void 0, delivery);
        return;
      }
      hide();
    }
    if (submitting) return;
    if (!next.text.trim() && !next.parts.some((part) => part.type === "file")) {
      const queued = delivery === "steer" ? input.queuedPrompts()[0] : void 0;
      if (queued) {
        submitting = true;
        void input.onQueuedPromptSteer(queued.messageID).finally(() => {
          submitting = false;
        });
        return;
      }
      input.onStatus(input.state().phase === "running" ? "waiting for current response" : "empty prompt ignored");
      return;
    }
    const command = next.mode === "shell" ? void 0 : selectedCommand(next.text, next.command);
    if (delivery === "queue" && (next.mode === "shell" || isNewCommand(next.text) || isCompactCommand(next.text) || isExitCommand(next.text) || next.text.trim().toLowerCase() === "/settings")) {
      input.onStatus("this prompt cannot be queued");
      return;
    }
    if (!command && next.mode !== "shell" && isExitCommand(next.text)) {
      input.onExit();
      return;
    }
    if (!command && next.mode !== "shell" && next.text.trim().toLowerCase() === "/settings") {
      resetDraft();
      input.onSettings();
      return;
    }
    const parsed = command || next.parts.some((part) => part.type === "skill") || next.mode === "shell" || isNewCommand(next.text) ? void 0 : parseSlashCommand(next.text, input.commands());
    if (parsed?.type === "pending") {
      input.onStatus("loading commands");
      return;
    }
    const submit = command ? {
      ...next,
      command,
      delivery
    } : parsed?.type === "command" ? {
      ...next,
      command: parsed.command,
      delivery
    } : {
      ...next,
      delivery
    };
    const shellMode = next.mode === "shell";
    submitting = true;
    resetDraft();
    queueMicrotask(async () => {
      try {
        if (await input.onSubmit(submit)) {
          push(next);
          if (shellMode) {
            setShellMode(false);
            draft = emptyPrompt(false);
          }
          return;
        }
        restore(next);
      } finally {
        submitting = false;
      }
    });
  };
  const onSubmit = (delivery = "steer") => {
    if (pasteQueue) {
      const before = revision;
      void pasteQueue.then(() => {
        if (revision === before) onSubmit(delivery);
      });
      return;
    }
    if (disposed || !input.prompt()) return;
    syncDraft();
    submitPrompt(promptCopy(draft), delivery);
  };
  const submitText = (text) => {
    submitPrompt({
      text,
      parts: []
    });
  };
  onCleanup(() => {
    disposed = true;
    void clipboard?.dispose().catch(() => {
    });
    if (area && !area.isDestroyed) {
      area.off("line-info-change", scheduleRows);
    }
  });
  createEffect(() => {
    setStatusRows(input.statusRows());
  });
  createEffect(() => {
    input.width();
    layout();
    if (input.prompt()) {
      scheduleRows();
    }
  });
  createEffect(() => {
    query();
    menu.reset();
  });
  createEffect(() => {
    input.state().phase;
    if (!input.prompt() || !area || area.isDestroyed || input.state().phase !== "idle") {
      return;
    }
    queueMicrotask(() => {
      if (!area || area.isDestroyed) {
        return;
      }
      area.focus();
    });
  });
  createEffect(() => {
    const kind = input.view();
    if (kind === prev) {
      return;
    }
    if (prev === "prompt") {
      syncDraft();
    }
    hide();
    prev = kind;
  });
  return {
    placeholder,
    shell,
    visible,
    options,
    selected: menu.selected,
    offset: menu.offset,
    rows: menu.rows,
    images,
    layout,
    requestExit,
    onSubmit: () => onSubmit(),
    submitText,
    openEditor,
    onKeyDown,
    onPaste,
    onContentChange: () => {
      if (!applyingPaste && area && area.plainText !== draft.text) revision += 1;
      input.onInputClear();
      syncDraft();
      refresh();
      scheduleRows();
    },
    onSizeChange: scheduleRows,
    current: () => {
      syncDraft();
      return promptCopy(draft);
    },
    replacePrompt: restore,
    bind
  };
}

export { PROMPT_MAX_ROWS, RunPromptBody, TEXTAREA_MIN_ROWS, createPromptState, footerPromptLayout, selectedCommand };
