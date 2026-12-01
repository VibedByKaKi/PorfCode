import { useRenderer, useTerminalDimensions, createElement, insertNode, setProp, spread, mergeProps as mergeProps3, memo as memo2, use, insert, createComponent as createComponent2, effect, createTextNode } from '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { pathToFileURL } from 'node:url';
import fuzzysort from '../../../../../_virtual/fuzzysort.mjs';
import path__default from 'path';
import { a as l } from '../../../../../node_modules/.bun/remeda@2.26.0/node_modules/remeda/dist/chunk-JEUUQSE4.mjs';
import { createSignal, createEffect, createMemo, createResource, onMount, onCleanup, Index, Show } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { createStore } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/store/dist/store.mjs';
import { useEditorContext } from '../../context/editor.mjs';
import { useClient } from '../../context/client.mjs';
import { useData } from '../../context/data.mjs';
import { getScrollAcceleration } from '../../util/scroll.mjs';
import { useTuiPaths } from '../../context/runtime.mjs';
import { useConfig, useNewDesigns } from '../../config/index.mjs';
import { useLocation } from '../../context/location.mjs';
import { useTheme } from '../../context/theme.mjs';
import { SplitBorder } from '../../ui/border.mjs';
import { truncateMiddle, truncate } from '../../util/locale.mjs';
import { useFrecency } from '../../prompt/frecency.mjs';
import { deleteCells } from '../../prompt/content.mjs';
import { Keymap } from '../../context/keymap.mjs';
import { slashTriggerIndex, mentionTriggerIndex } from '../../prompt/display.mjs';
import { ID } from '../../../../schema/src/skill.mjs';
import { stringWidth } from '../../util/string-width.node.mjs';
import { parseFileLineRange, stripFileLineRange } from '../../prompt/parse.mjs';
import { moveSelection, reconcileSelectionWindow, revealSelectionOffset } from '../../ui/select-controller.mjs';
import { directoryAutocomplete, slashArgumentAutocomplete } from '../../prompt/directory-completion.mjs';
import { measureEditText2 } from '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';

function Autocomplete(props) {
  const editor = useEditorContext();
  const renderer = useRenderer();
  const client = useClient();
  const data = useData();
  const keymap = Keymap.use();
  const keymapCommands = Keymap.useCommands();
  const theme = useTheme();
  const dimensions = useTerminalDimensions();
  const frecency = useFrecency();
  const config = useConfig().data;
  const newDesigns = useNewDesigns();
  const paths = useTuiPaths();
  const location = useLocation();
  const [store, setStore] = createStore({
    index: 0,
    selected: 0,
    visible: false
  });
  const [positionTick, setPositionTick] = createSignal(0);
  const [dismissedValue, setDismissedValue] = createSignal();
  const [confirming, setConfirming] = createSignal();
  createEffect(() => {
    if (!store.visible) return;
    const popMode = keymap.mode.push("autocomplete");
    onCleanup(popMode);
  });
  createEffect(() => {
    if (store.visible) {
      let lastPos = {
        x: 0,
        y: 0,
        width: 0
      };
      const interval = setInterval(() => {
        const anchor = props.anchor();
        if (anchor.x !== lastPos.x || anchor.y !== lastPos.y || anchor.width !== lastPos.width) {
          lastPos = {
            x: anchor.x,
            y: anchor.y,
            width: anchor.width
          };
          setPositionTick((t) => t + 1);
        }
      }, 50);
      onCleanup(() => clearInterval(interval));
    }
  });
  const position = createMemo(() => {
    if (!store.visible) return {
      x: 0,
      y: 0,
      width: 0
    };
    dimensions();
    positionTick();
    const anchor = props.anchor();
    const parent = anchor.parent;
    const parentX = parent?.x ?? 0;
    const parentY = parent?.y ?? 0;
    return {
      x: anchor.x - parentX,
      y: anchor.y - parentY,
      width: anchor.width
    };
  });
  const filter = createMemo(() => {
    if (!store.visible) return;
    props.value;
    return props.input().getTextRange(store.visible === "directory" ? store.index : store.index + 1, props.input().cursorOffset);
  });
  const [search, setSearch] = createSignal("");
  createEffect(() => {
    const next = filter();
    setSearch(next ? next : "");
  });
  function insertPart(text, part) {
    if (part.type === "skill" && props.hasSkill(part.value.id)) return;
    const input = props.input();
    const currentCursorOffset = input.cursorOffset;
    const needsSpace = input.getTextRange(currentCursorOffset, currentCursorOffset + 1) !== " ";
    const prefix = "@";
    const append = prefix + text + (needsSpace ? " " : "");
    deleteCells(input, store.index, currentCursorOffset);
    input.insertText(append);
    const virtualText = prefix + text;
    const extmarkStart = store.index;
    const extmarkEnd = extmarkStart + measureEditText2(virtualText, {
      widthMethod: renderer.widthMethod
    });
    const styleId = part.type === "file" ? props.fileStyleId : part.type === "skill" ? props.skillStyleId : props.agentStyleId;
    const extmarkId = input.extmarks.create({
      start: extmarkStart,
      end: extmarkEnd,
      virtual: true,
      styleId,
      typeId: props.promptPartTypeId(),
      data: {
        [part.type]: part.value
      }
    });
    props.setPrompt((draft) => {
      if (part.type === "file") {
        const files2 = draft.files ??= [];
        const existingIndex = files2.findIndex((file) => file.uri === part.value.uri);
        if (existingIndex !== -1) {
          const existing = files2[existingIndex];
          if (existing?.mention) {
            existing.mention.start = extmarkStart;
            existing.mention.end = extmarkEnd;
            existing.mention.text = virtualText;
          }
          return;
        }
        if (part.value.mention) {
          part.value.mention.start = extmarkStart;
          part.value.mention.end = extmarkEnd;
          part.value.mention.text = virtualText;
        }
        const index2 = files2.length;
        files2.push(part.value);
        props.setExtmark({
          type: "file",
          index: index2
        }, extmarkId);
        return;
      }
      if (part.type === "skill") {
        const skills = draft.skills ??= [];
        if (skills.some((skill) => skill.id === part.value.id)) return;
        if (part.value.mention) {
          part.value.mention.start = extmarkStart;
          part.value.mention.end = extmarkEnd;
          part.value.mention.text = virtualText;
        }
        const index2 = skills.length;
        skills.push(part.value);
        props.setExtmark({
          type: "skill",
          index: index2
        }, extmarkId);
        return;
      }
      const agents2 = draft.agents ??= [];
      if (part.value.mention) {
        part.value.mention.start = extmarkStart;
        part.value.mention.end = extmarkEnd;
        part.value.mention.text = virtualText;
      }
      const index = agents2.length;
      agents2.push(part.value);
      props.setExtmark({
        type: "agent",
        index
      }, extmarkId);
    });
    if (part.type === "file" && part.path) frecency.updateFrecency(part.path);
  }
  function createFilePart(item, filePath, lineRange) {
    const urlObj = pathToFileURL(filePath);
    const filename = lineRange && item.type !== "directory" ? `${item.path}#${lineRange.startLine}${lineRange.endLine ? `-${lineRange.endLine}` : ""}` : item.path;
    if (lineRange && item.type !== "directory") {
      urlObj.searchParams.set("start", String(lineRange.startLine));
      if (lineRange.endLine !== void 0) {
        urlObj.searchParams.set("end", String(lineRange.endLine));
      }
    }
    return {
      filename,
      part: {
        type: "file",
        path: item.path,
        value: {
          uri: urlObj.href,
          name: filename,
          mention: {
            start: 0,
            end: 0,
            text: ""
          }
        }
      }
    };
  }
  const references = createMemo(() => data.location.reference.list() ?? []);
  const referenceMatch = createMemo(() => {
    if (store.visible !== "reference") return;
    const base = parseFileLineRange(search()).base;
    const slash = base.indexOf("/");
    const alias = slash === -1 ? base : base.slice(0, slash);
    return references().find((item) => !item.hidden && item.name === alias);
  });
  function normalizeMentionPath(filePath) {
    const baseDir = location.current?.directory || data.location.info()?.directory || paths.cwd;
    const absolute = path__default.resolve(filePath);
    const relative = path__default.relative(baseDir, absolute);
    if (relative && !relative.startsWith("..") && !path__default.isAbsolute(relative)) {
      return relative.split(path__default.sep).join("/");
    }
    return absolute.split(path__default.sep).join("/");
  }
  function insertFileMention(input) {
    const item = normalizeMentionPath(input.filePath);
    const lineRange = {
      startLine: input.lineStart,
      endLine: input.lineEnd > input.lineStart ? input.lineEnd : void 0
    };
    const {
      filename,
      part
    } = createFilePart({
      path: item,
      type: "file"
    }, input.filePath, lineRange);
    const index = store.visible === "reference" ? store.index : props.input().cursorOffset;
    setStore("visible", false);
    setStore("index", index);
    insertPart(filename, part);
  }
  function insertDirectory(directory) {
    const input = props.input();
    deleteCells(input, store.index, input.cursorOffset);
    input.insertText(directory);
  }
  const [files] = createResource(() => ({
    query: search(),
    location: location.current,
    visible: store.visible
  }), async (input, info) => {
    if (!input.visible || input.visible === "command") return {
      options: [],
      failed: false,
      mode: input.visible,
      query: input.query,
      resolved: true
    };
    if (referenceMatch()) return {
      options: [],
      failed: false,
      mode: input.visible,
      query: input.query,
      resolved: true
    };
    const {
      lineRange,
      base
    } = parseFileLineRange(input.query ?? "");
    const requestLocation = {
      directory: input.location?.directory
    };
    const width = props.anchor().width - 4;
    if (input.visible === "directory") {
      const result2 = await directoryAutocomplete(client.api.file, {
        ...requestLocation,
        directory: requestLocation.directory ?? paths.cwd
      }, base, paths.home).catch(() => void 0);
      if (!result2) return info.value?.mode === input.visible ? {
        ...info.value,
        failed: true
      } : {
        options: [],
        failed: true,
        mode: input.visible,
        query: input.query,
        resolved: false
      };
      return {
        options: result2.map((item) => ({
          display: truncateMiddle(item.value, width),
          value: item.value,
          isDirectory: true,
          path: item.value,
          absolute: item.absolute,
          onSelect: () => insertDirectory(item.value)
        })),
        failed: false,
        mode: input.visible,
        query: input.query,
        resolved: true
      };
    }
    const result = await client.api.file.find({
      query: base,
      limit: 20,
      location: requestLocation
    }).then((result2) => result2, () => void 0);
    if (!result) return info.value?.mode === input.visible ? {
      ...info.value,
      failed: true
    } : {
      options: [],
      failed: true,
      mode: input.visible,
      query: input.query,
      resolved: false
    };
    const options2 = [];
    options2.push(...result.data.map((item) => {
      const {
        filename,
        part
      } = createFilePart(item, path__default.join(result.location.directory, item.path), lineRange);
      return {
        display: truncateMiddle(filename, width),
        value: filename,
        isDirectory: item.type === "directory",
        path: item.path,
        onSelect: () => {
          insertPart(filename, part);
        }
      };
    }));
    return {
      options: options2,
      failed: false,
      mode: input.visible,
      query: input.query,
      resolved: true
    };
  }, {
    initialValue: {
      options: [],
      failed: false,
      mode: false,
      query: "",
      resolved: false
    }
  });
  const visibleFiles = createMemo(() => {
    const value = files.loading ? files.latest : files();
    if (value?.mode === store.visible) return value;
    return {
      options: [],
      failed: false,
      query: "",
      resolved: false
    };
  });
  const agents = createMemo(() => {
    return (data.location.agent.list() ?? []).filter((agent) => !agent.hidden && agent.mode !== "primary").map((agent) => ({
      display: "@" + agent.id,
      kind: "agent",
      onSelect: () => {
        insertPart(agent.id, {
          type: "agent",
          value: {
            name: agent.id,
            mention: {
              start: 0,
              end: 0,
              text: ""
            }
          }
        });
      }
    }));
  });
  const skillOptions = createMemo(() => (data.location.skill.list(location.current) ?? []).map((skill) => ({
    display: "@" + skill.id,
    description: skill.description,
    kind: "skill",
    onSelect: () => {
      insertPart(skill.id, {
        type: "skill",
        value: {
          id: ID.make(skill.id),
          mention: {
            start: 0,
            end: 0,
            text: ""
          }
        }
      });
    }
  })));
  const referenceAliases = createMemo(() => references().filter((reference) => !reference.hidden).map((reference) => ({
    display: "@" + reference.name,
    kind: "reference",
    description: ` ${reference.source.type === "git" ? reference.source.repository : reference.source.path}`,
    onSelect: () => {
      insertPart(reference.name, {
        type: "file",
        path: reference.name,
        value: {
          uri: pathToFileURL(reference.path).href,
          name: reference.name,
          mention: {
            start: 0,
            end: 0,
            text: ""
          }
        }
      });
    }
  })));
  function insertSlash(name) {
    const newText = `/${name} `;
    const cursor = props.input().logicalCursor;
    props.input().deleteRange(0, 0, cursor.row, cursor.col);
    props.input().insertText(newText);
    props.input().cursorOffset = measureEditText2(newText, {
      widthMethod: renderer.widthMethod
    });
  }
  const commands = createMemo(() => {
    const results = keymapCommands().flatMap((command) => {
      const slash = command.slash;
      if (!slash) return [];
      return [slash.name, ...slash.aliases ?? []].map((name) => ({
        display: `/${name}`,
        description: command.description ?? command.title,
        onSelect: slash.arguments ? () => insertSlash(name) : command.run
      }));
    });
    const commandNames = /* @__PURE__ */ new Set();
    for (const serverCommand of data.location.command.list(location.current) ?? []) {
      commandNames.add(serverCommand.name);
      results.push({
        display: "/" + serverCommand.name,
        description: serverCommand.description,
        queueable: true,
        onSelect: () => insertSlash(serverCommand.name)
      });
    }
    results.sort((a, b) => a.display.localeCompare(b.display));
    const max = l(results, [(x) => x.display.length, "desc"])?.display.length;
    if (!max) return results;
    return results.map((item) => ({
      ...item,
      display: item.display.padEnd(max + 2)
    }));
  });
  const supplementalDirectoryOptions = createMemo(() => {
    const results = visibleFiles();
    if (store.visible !== "directory" || !results.resolved) return [];
    const width = props.anchor().width - 4;
    return (props.directoryOptions?.(results.query) ?? []).map((item) => {
      const value = item.value;
      return {
        ...item,
        display: truncateMiddle(item.display, width),
        onSelect: item.onSelect ?? (value ? () => insertDirectory(value) : void 0)
      };
    });
  });
  const options = createMemo(() => {
    const fileSearch = visibleFiles();
    const referenceMatchValue = referenceMatch();
    const agentsValue = agents();
    const referenceAliasesValue = referenceAliases();
    const commandsValue = commands();
    const searchValue = search();
    if (store.visible === "directory") {
      const supplemental = supplementalDirectoryOptions();
      const paths2 = new Set(supplemental.map((item) => item.absolute));
      return [...supplemental, ...fileSearch.options.filter((item) => !paths2.has(item.absolute))];
    }
    if (store.visible === "reference" && referenceMatchValue) {
      return referenceAliasesValue.filter((item) => item.display === `@${referenceMatchValue.name}`);
    }
    const fileOptions = store.visible === "reference" ? fileSearch.options : [];
    const nonFileOptions = store.visible === "reference" ? [...skillOptions(), ...referenceAliasesValue, ...agentsValue] : store.index === 0 ? [...commandsValue] : [];
    if (!searchValue) {
      return [...nonFileOptions, ...fileOptions];
    }
    const fuzziedNonFiles = fuzzysort.go(stripFileLineRange(searchValue), nonFileOptions, {
      keys: [
        (obj) => stripFileLineRange((obj.value ?? obj.display).trimEnd()),
        // Match description for slash commands only; for "@" it surfaced unrelated items.
        ...store.visible === "command" ? ["description"] : [],
        (obj) => obj.aliases?.join(" ") ?? ""
      ],
      threshold: store.visible === "reference" ? 0.5 : 0,
      limit: 10,
      scoreFn: (objResults) => {
        const displayResult = objResults[0];
        let score = objResults.score;
        const prefix = store.visible === "reference" ? "@" : store.visible === "command" ? "/" : "";
        if (displayResult && displayResult.target.startsWith(prefix + searchValue)) {
          score *= 2;
        }
        const frecencyScore = objResults.obj.path ? frecency.getFrecency(objResults.obj.path) : 0;
        return score * (1 + frecencyScore);
      }
    }).map((arr) => arr.obj);
    return [...fuzziedNonFiles, ...fileOptions].slice(0, 10);
  });
  createEffect(() => {
    filter();
    setStore("selected", 0);
    setConfirming(void 0);
  });
  function move(direction) {
    if (!store.visible) return;
    if (!options().length) return;
    moveTo(moveSelection(store.selected, {
      count: options().length,
      delta: direction,
      policy: "wrap"
    }));
  }
  function moveTo(next) {
    if (next !== store.selected) setConfirming(void 0);
    setStore("selected", next);
    if (!scroll) return;
    const offset = revealSelectionOffset(scroll.scrollTop, {
      count: options().length,
      limit: Math.min(height(), options().length),
      selected: next
    });
    if (offset === scroll.scrollTop) return;
    scroll.scrollBy(offset - scroll.scrollTop);
  }
  function syncSelectionWindow() {
    if (!scroll) return;
    const selected = reconcileSelectionWindow(store.selected, {
      count: options().length,
      limit: Math.min(height(), options().length),
      offset: scroll.scrollTop
    });
    if (selected === store.selected) return;
    setConfirming(void 0);
    setStore("selected", selected);
  }
  function select() {
    const selected = options()[store.selected];
    if (!selected) return;
    if (store.visible !== "directory") {
      hide(true);
      selected.onSelect?.();
      return;
    }
    selected.onSelect?.();
    setDismissedValue(props.input().plainText);
    hide(true);
  }
  function triggerDestructive() {
    const action = options()[store.selected]?.destructive;
    if (!action) return false;
    if (confirming() !== action.id) {
      setConfirming(action.id);
      return;
    }
    action.run();
    setStore("selected", Math.max(0, Math.min(store.selected, options().length - 2)));
    setConfirming(void 0);
  }
  function expandDirectory() {
    const selected = options()[store.selected];
    if (!selected) return;
    const input = props.input();
    const currentCursorOffset = input.cursorOffset;
    const displayText = (selected.value ?? selected.display).trimEnd();
    const selectedPath = displayText.startsWith("@") ? displayText.slice(1) : displayText;
    if (store.visible === "directory") {
      insertDirectory(selectedPath.endsWith(path__default.sep) ? selectedPath : selectedPath + path__default.sep);
      setStore("selected", 0);
      return;
    }
    deleteCells(input, store.index, currentCursorOffset);
    input.insertText("@" + selectedPath + "/");
    setStore("selected", 0);
  }
  Keymap.createLayer(() => ({
    mode: "autocomplete",
    target: props.input,
    enabled: () => Boolean(store.visible),
    bindings: ["prompt.queue"],
    commands: [{
      id: "prompt.autocomplete.prev",
      title: "Previous autocomplete item",
      group: "Autocomplete",
      run() {
        move(-1);
      }
    }, {
      id: "prompt.autocomplete.next",
      title: "Next autocomplete item",
      group: "Autocomplete",
      run() {
        move(1);
      }
    }, {
      id: "prompt.autocomplete.hide",
      title: "Hide autocomplete",
      group: "Autocomplete",
      run() {
        hide();
      }
    }, {
      id: "prompt.clear",
      title: "Dismiss autocomplete",
      group: "Autocomplete",
      run() {
        hide(true);
      }
    }, {
      id: "prompt.autocomplete.select",
      title: "Select autocomplete item",
      group: "Autocomplete",
      run() {
        select();
      }
    }, {
      id: "prompt.autocomplete.complete",
      title: "Complete autocomplete item",
      group: "Autocomplete",
      run() {
        const selected = options()[store.selected];
        if (selected?.isDirectory) {
          expandDirectory();
          return;
        }
        select();
      }
    }, {
      id: "prompt.autocomplete.destructive",
      title: "Confirm autocomplete action",
      group: "Autocomplete",
      bind: "ctrl+d",
      run: triggerDestructive
    }]
  }));
  function show(mode, index = props.input().cursorOffset) {
    setStore({
      visible: mode,
      index
    });
  }
  function hide(removeToken = false) {
    if (removeToken && store.visible === "command") {
      const input = props.input();
      deleteCells(input, store.index, input.cursorOffset);
      props.setPrompt((draft) => {
        draft.text = input.plainText;
      });
    }
    setConfirming(void 0);
    setStore("visible", false);
  }
  onMount(() => {
    const unsubscribeMention = editor.onMention((mention) => {
      insertFileMention(mention);
    });
    onCleanup(() => {
      unsubscribeMention();
    });
    props.ref({
      get visible() {
        return store.visible;
      },
      completeQueueableCommand() {
        if (store.visible !== "command" || !options()[store.selected]?.queueable) return false;
        select();
        return true;
      },
      onInput(value) {
        if (dismissedValue() === value) return;
        setDismissedValue(void 0);
        const input = props.input();
        const offset = input.cursorOffset;
        const beforeCursor = input.getTextRange(0, offset);
        const argument = slashArgumentAutocomplete(beforeCursor, renderer.widthMethod, keymapCommands(), props.argumentAutocomplete);
        if (argument?.type === "directory") {
          show("directory", argument.index);
          return;
        }
        if (store.visible) {
          if (
            // Typed text before the trigger
            props.input().cursorOffset <= store.index || // There is a space between the trigger and the cursor
            props.input().getTextRange(store.index, props.input().cursorOffset).match(/\s/)
          ) {
            hide();
          }
          return;
        }
        if (offset === 0) return;
        const slash = slashTriggerIndex(beforeCursor, renderer.widthMethod);
        if (slash === 0) {
          show("command");
          setStore("index", slash);
          return;
        }
        const idx = mentionTriggerIndex(beforeCursor, renderer.widthMethod);
        if (idx !== void 0) {
          show("reference");
          setStore("index", idx);
        }
      }
    });
  });
  const height = createMemo(() => {
    const count = options().length || 1;
    if (!store.visible) return Math.min(10, count);
    positionTick();
    return Math.min(10, count, Math.max(1, props.anchor().y));
  });
  let scroll;
  onCleanup(() => scroll?.verticalScrollBar.off("change", syncSelectionWindow));
  const scrollAcceleration = createMemo(() => getScrollAcceleration(config));
  const emptyMessage = createMemo(() => {
    const fileSearch = visibleFiles();
    if (store.visible === "command") return "No matching commands";
    if (store.visible === "directory") {
      if (files.loading) return "Searching…";
      if (fileSearch.failed) return "Could not search directories. Keep typing to try again.";
      return "No matching directories";
    }
    if (files.loading) return "Searching…";
    if (fileSearch.failed) return "Could not search files. Keep typing to try again.";
    return "No matching files, agents, or references";
  });
  const emptyError = createMemo(() => store.visible === "reference" && !files.loading && visibleFiles().failed);
  const rowBackground = () => newDesigns() ? theme.background.raised.high : void 0;
  const labels = {
    skill: "skill",
    agent: "agent",
    reference: "reference"
  };
  return (() => {
    var _el$ = createElement("box"), _el$2 = createElement("scrollbox");
    insertNode(_el$, _el$2);
    setProp(_el$, "position", "absolute");
    setProp(_el$, "zIndex", 100);
    spread(_el$, mergeProps3({
      get visible() {
        return store.visible !== false;
      },
      get top() {
        return position().y - height();
      },
      get left() {
        return position().x;
      },
      get width() {
        return position().width;
      }
    }, SplitBorder, {
      get border() {
        return memo2(() => !!newDesigns())() ? ["right"] : SplitBorder.border;
      },
      get borderColor() {
        return theme.border.base;
      }
    }), true);
    use((r) => {
      scroll?.verticalScrollBar.off("change", syncSelectionWindow);
      scroll = r;
      scroll.verticalScrollBar.on("change", syncSelectionWindow);
    }, _el$2);
    setProp(_el$2, "scrollbarOptions", {
      visible: false
    });
    insert(_el$2, createComponent2(Index, {
      get each() {
        return memo2(() => !!store.visible)() ? options() : [];
      },
      get fallback() {
        return createComponent2(AutocompleteRail, {
          get enabled() {
            return newDesigns();
          },
          get children() {
            var _el$3 = createElement("box"), _el$4 = createElement("text");
            insertNode(_el$3, _el$4);
            setProp(_el$3, "paddingLeft", 1);
            setProp(_el$3, "paddingRight", 1);
            insert(_el$4, (() => {
              var _c$ = memo2(() => !!newDesigns());
              return () => _c$() ? truncate(emptyMessage(), Math.max(1, position().width - 4)) : emptyMessage();
            })());
            effect((_p$) => {
              var _v$4 = newDesigns() ? 1 : void 0, _v$5 = rowBackground(), _v$6 = emptyError() ? theme.text.feedback.error.base : theme.text.muted, _v$7 = newDesigns() ? "none" : void 0;
              _v$4 !== _p$.e && (_p$.e = setProp(_el$3, "flexGrow", _v$4, _p$.e));
              _v$5 !== _p$.t && (_p$.t = setProp(_el$3, "backgroundColor", _v$5, _p$.t));
              _v$6 !== _p$.a && (_p$.a = setProp(_el$4, "fg", _v$6, _p$.a));
              _v$7 !== _p$.o && (_p$.o = setProp(_el$4, "wrapMode", _v$7, _p$.o));
              return _p$;
            }, {
              e: void 0,
              t: void 0,
              a: void 0,
              o: void 0
            });
            return _el$3;
          }
        });
      },
      children: (option, index) => {
        const destructive = () => option().destructive;
        const label = () => {
          const kind = option().kind;
          return kind ? labels[kind] : void 0;
        };
        const contentWidth = () => {
          const text = label();
          return Math.max(1, position().width - 4 - (text ? stringWidth(text) + 2 : 0));
        };
        const confirmingAction = () => {
          const action = destructive();
          return action !== void 0 && action.id === confirming();
        };
        return createComponent2(AutocompleteRail, {
          get enabled() {
            return newDesigns();
          },
          get color() {
            return memo2(() => !!confirmingAction())() ? theme.text.feedback.error.base : memo2(() => index === store.selected)() ? theme.text.formfield.focused : void 0;
          },
          get children() {
            var _el$5 = createElement("box"), _el$6 = createElement("text");
            insertNode(_el$5, _el$6);
            setProp(_el$5, "paddingLeft", 1);
            setProp(_el$5, "paddingRight", 1);
            setProp(_el$5, "flexDirection", "row");
            setProp(_el$5, "onMouseMove", () => moveTo(index));
            setProp(_el$5, "onMouseDown", () => moveTo(index));
            setProp(_el$5, "onMouseUp", () => select());
            setProp(_el$6, "flexShrink", 0);
            setProp(_el$6, "wrapMode", "none");
            insert(_el$6, () => truncateMiddle(confirmingAction() ? destructive()?.confirm ?? "" : option().display, contentWidth()));
            insert(_el$5, createComponent2(Show, {
              get when() {
                return memo2(() => !!!confirmingAction())() && option().description;
              },
              get children() {
                var _el$7 = createElement("text");
                setProp(_el$7, "wrapMode", "none");
                setProp(_el$7, "flexShrink", 1);
                setProp(_el$7, "minWidth", 0);
                insert(_el$7, () => " " + option().description?.replace(/\s+/g, " ").trim());
                effect((_$p) => setProp(_el$7, "fg", index === store.selected ? theme.text.action.primary.focused : theme.text.muted, _$p));
                return _el$7;
              }
            }), null);
            insert(_el$5, createComponent2(Show, {
              get when() {
                return memo2(() => !!!confirmingAction())() && label();
              },
              get children() {
                return [(() => {
                  var _el$8 = createElement("box");
                  setProp(_el$8, "flexGrow", 1);
                  setProp(_el$8, "minWidth", 2);
                  return _el$8;
                })(), (() => {
                  var _el$9 = createElement("text");
                  setProp(_el$9, "flexShrink", 0);
                  insert(_el$9, label);
                  effect((_$p) => setProp(_el$9, "fg", index === store.selected ? theme.text.action.primary.focused : theme.text.muted, _$p));
                  return _el$9;
                })()];
              }
            }), null);
            effect((_p$) => {
              var _v$8 = newDesigns() ? 1 : void 0, _v$9 = confirmingAction() ? theme.background.action.destructive.focused : index === store.selected ? theme.background.action.primary.focused : rowBackground(), _v$0 = confirmingAction() ? theme.text.action.destructive.focused : index === store.selected ? theme.text.action.primary.focused : theme.text.base;
              _v$8 !== _p$.e && (_p$.e = setProp(_el$5, "flexGrow", _v$8, _p$.e));
              _v$9 !== _p$.t && (_p$.t = setProp(_el$5, "backgroundColor", _v$9, _p$.t));
              _v$0 !== _p$.a && (_p$.a = setProp(_el$6, "fg", _v$0, _p$.a));
              return _p$;
            }, {
              e: void 0,
              t: void 0,
              a: void 0
            });
            return _el$5;
          }
        });
      }
    }));
    effect((_p$) => {
      var _v$ = newDesigns() ? void 0 : theme.background.raised.high, _v$2 = height(), _v$3 = scrollAcceleration();
      _v$ !== _p$.e && (_p$.e = setProp(_el$2, "backgroundColor", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = setProp(_el$2, "height", _v$2, _p$.t));
      _v$3 !== _p$.a && (_p$.a = setProp(_el$2, "scrollAcceleration", _v$3, _p$.a));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0
    });
    return _el$;
  })();
}
function AutocompleteRail(props) {
  const theme = useTheme();
  return createComponent2(Show, {
    get when() {
      return props.enabled;
    },
    get fallback() {
      return props.children;
    },
    get children() {
      var _el$0 = createElement("box"), _el$1 = createElement("text");
      insertNode(_el$0, _el$1);
      setProp(_el$0, "flexDirection", "row");
      insertNode(_el$1, createTextNode(`┃`));
      setProp(_el$1, "width", 1);
      setProp(_el$1, "flexShrink", 0);
      insert(_el$0, () => props.children, null);
      effect((_$p) => setProp(_el$1, "fg", props.color ?? theme.border.base, _$p));
      return _el$0;
    }
  });
}

export { Autocomplete };
