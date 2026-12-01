import { useRenderer, useTerminalDimensions, createElement, insertNode, use, setProp, insert, createComponent as createComponent2, effect, createTextNode, memo as memo2 } from '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { createSignal, createMemo, createEffect, on, onMount, Show, For, Switch, Match, onCleanup } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import path__default from 'path';
import { useLocal } from '../../context/local.mjs';
import { useTheme, useThemes } from '../../context/theme.mjs';
import { tint } from '../../theme/color.mjs';
import { createAnimatable, tween } from '../../ui/animation.mjs';
import { SplitBorder, EmptyBorder } from '../../ui/border.mjs';
import { useTuiPaths, useTuiTerminalEnvironment } from '../../context/runtime.mjs';
import { useClipboard } from '../../context/clipboard.mjs';
import { Spinner } from '../spinner.mjs';
import { useClient } from '../../context/client.mjs';
import { useRoute } from '../../context/route.mjs';
import { usePromptRef } from '../../context/prompt.mjs';
import { useSessionTabs } from '../../context/session-tabs.mjs';
import { useEvent } from '../../context/event.mjs';
import { useEditorContext, editorSelectionKey } from '../../context/editor.mjs';
import { openEditor } from '../../editor.mjs';
import { useExit } from '../../context/exit.mjs';
import { expandPromptInputPastedText, realignPromptInputMentions } from '../../prompt/mention.mjs';
import { parseSlashHead } from '../../prompt/parse.mjs';
import { createStore, produce, unwrap } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/store/dist/store.mjs';
import { emptyPrompt, usePromptHistory } from '../../prompt/history.mjs';
import { takeDraft, saveDraft, registerComposer, appendToSessionPrompt } from './draft-stash.mjs';
import { usePromptRestore } from '../../prompt/restore.mjs';
import { ID } from '../../../../schema/src/skill.mjs';
import { computePromptTraits } from '../../prompt/traits.mjs';
import { expandPastedTextPlaceholders, expandTrackedPastedText } from '../../prompt/part.mjs';
import { usePromptStash } from '../../prompt/stash.mjs';
import { DialogStash } from '../dialog-stash.mjs';
import { Autocomplete } from './autocomplete.mjs';
import { titlecase, truncateMiddle, takeWidth } from '../../util/locale.mjs';
import { errorMessage } from '../../util/error.mjs';
import { createColors, createFrames } from '../../ui/spinner.mjs';
import { useDialog } from '../../ui/dialog.mjs';
import { DialogIntegration } from '../dialog-integration.mjs';
import { useConnected } from '../use-connected.mjs';
import { useToast } from '../../ui/toast.mjs';
import { createFadeIn } from '../../util/signal.mjs';
import { DialogSkill } from '../dialog-skill.mjs';
import { useConfig, useCursorStyle, useNewDesigns } from '../../config/index.mjs';
import { usePromptMove } from './move.mjs';
import { promptFilesForServer, resolvePastedAttachments } from './local-attachment.mjs';
import { useData } from '../../context/data.mjs';
import { useLocation } from '../../context/location.mjs';
import { useArgs } from '../../context/args.mjs';
import { Keymap } from '../../context/keymap.mjs';
import { useInteractivity } from '../../context/interactivity.mjs';
import { abbreviateHome } from '../../util/path-format.mjs';
import { Slot } from '../../plugin/render.mjs';
import { preserveMentionlessPromptAttachments, deduplicatePromptImages, promptAttachmentLabel } from '../../prompt/attachment.mjs';
import { DialogImagePreview } from '../dialog-image-preview.mjs';
import { useDirectoryRecents } from '../../prompt/directory-recents.mjs';
import { directoryRecentValue } from '../../prompt/directory-completion.mjs';
import { useWorkingDirectoryActions } from '../../ui/working-directory-actions.mjs';
import { truncateFilePath } from '../../ui/file-path.mjs';
import { PromptMetadataRow } from './metadata.mjs';
import { useUsageLimits, limitLabel } from '../usage.mjs';
import { locationKey } from '../../../../client/src/solid/data.mjs';
import { decodePasteBytes2, measureEditText2, stripAnsiSequences2 } from '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';
import { normalizePromptContent } from '../../prompt/content.mjs';

const DRAFT_RETENTION_MIN_CHARS = 20;
const revealedPromptMetadata = /* @__PURE__ */ new WeakSet();
function randomIndex(count) {
  if (count <= 0) return 0;
  return Math.floor(Math.random() * count);
}
function PromptInterruptStatus(props) {
  const ignition = createAnimatable({
    level: 0
  }, {
    enabled: () => props.animations ?? false,
    transition: tween({
      duration: 0.22
    })
  });
  createEffect(on(() => props.armed, (armed) => {
    if (!armed || !props.animations) return ignition.jump({
      level: 0
    });
    ignition.jump({
      level: 0.75
    });
    ignition.animate({
      level: 0
    });
  }, {
    defer: true
  }));
  const armedColor = createMemo(() => {
    const level = ignition.value().level;
    if (level === 0 || !props.flash) return props.warning;
    return tint(props.warning, props.flash, level);
  });
  return (() => {
    var _el$ = createElement("text"), _el$2 = createTextNode(`esc `), _el$4 = createElement("span");
    insertNode(_el$, _el$2);
    insertNode(_el$, _el$4);
    setProp(_el$, "wrapMode", "none");
    setProp(_el$, "truncate", true);
    setProp(_el$, "flexShrink", 1);
    insert(_el$4, () => props.armed ? "again to interrupt" : "interrupt");
    effect((_p$) => {
      var _v$ = props.armed ? armedColor() : props.text, _v$2 = {
        fg: props.armed ? armedColor() : props.subdued
      };
      _v$ !== _p$.e && (_p$.e = setProp(_el$, "fg", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = setProp(_el$4, "style", _v$2, _p$.t));
      return _p$;
    }, {
      e: void 0,
      t: void 0
    });
    return _el$;
  })();
}
function hasEditorRangeSelection(selection) {
  return selection.selection.start.line !== selection.selection.end.line || selection.selection.start.character !== selection.selection.end.character;
}
function getEditorRangeLabel(selection) {
  if (!hasEditorRangeSelection(selection)) return;
  if (selection.selection.start.line === selection.selection.end.line) return `#${selection.selection.start.line}`;
  return `#${selection.selection.start.line}-${selection.selection.end.line}`;
}
function formatEditorContext(selection) {
  const selected = selection.ranges.filter(hasEditorRangeSelection);
  if (selected.length === 0) return `<system-update>Note: The user opened the file "${selection.filePath}". This may or may not be relevant to the current task.</system-update>
`;
  const ranges = selected.map((range, index) => {
    const prefix = selected.length > 1 ? `Selection ${index + 1}: ` : "";
    return `Note: The user selected ${prefix}${getEditorRangeLabel(range)} from "${selection.filePath}". \`\`\`${range.text}\`\`\`

`;
  });
  return `<system-update>${ranges.join("\n")} This may or may not be relevant to the current task.</system-update>
`;
}
function argumentSlash(input, commands) {
  const head = parseSlashHead(input, /\s/);
  if (!head) return;
  const command = commands.find((command2) => command2.slash?.arguments && (command2.slash.name === head.name || command2.slash.aliases?.includes(head.name) === true));
  if (!command) return;
  return {
    command,
    input: head.arguments
  };
}
function Prompt(props) {
  let input;
  let anchor;
  const [inputTarget, setInputTarget] = createSignal();
  const enabled = useInteractivity();
  const disabled = () => props.disabled || !enabled();
  const leader = Keymap.useLeaderActive();
  const muted = () => leader() || props.muted;
  const local = useLocal();
  const paths = useTuiPaths();
  const terminalEnvironment = useTuiTerminalEnvironment();
  const clipboard = useClipboard();
  const client = useClient();
  const editor = useEditorContext();
  const route = useRoute();
  const promptRef = usePromptRef();
  const sessionTabs = useSessionTabs();
  const data = useData();
  const directoryRecents = useDirectoryRecents();
  const keymapCommands = Keymap.useCommands();
  const currentLocation = useLocation();
  const args = useArgs();
  const config = useConfig().data;
  const cursorStyle = useCursorStyle();
  const dialog = useDialog();
  const toast = useToast();
  const status = createMemo(() => data.session.status(props.sessionID ?? ""));
  const stash = usePromptStash();
  const keymap = Keymap.use();
  const renderer = useRenderer();
  const measure = (text) => measureEditText2(text, {
    widthMethod: renderer.widthMethod
  });
  const exit = useExit();
  const dimensions = useTerminalDimensions();
  const theme = useTheme();
  const newDesigns = useNewDesigns();
  const {
    currentSyntax: syntax
  } = useThemes();
  const animationsEnabled = createMemo(() => config.animations ?? true);
  const list = createMemo(() => props.placeholders?.normal ?? []);
  const shell = createMemo(() => props.placeholders?.shell ?? []);
  const fileContextEnabled = createMemo(() => config.prompt?.editor ?? true);
  const [dismissedEditorSelectionKey, setDismissedEditorSelectionKey] = createSignal();
  const editorContext = createMemo(() => {
    const selection = fileContextEnabled() ? editor.selection() : void 0;
    if (!selection) return;
    return editorSelectionKey(selection) === dismissedEditorSelectionKey() ? void 0 : selection;
  });
  const editorPath = createMemo(() => editorContext()?.filePath);
  const editorSelectionLabel = createMemo(() => {
    const ranges = editorContext()?.ranges;
    if (!ranges) return;
    const first = ranges.find(hasEditorRangeSelection) ?? ranges[0];
    if (!first) return;
    return [getEditorRangeLabel(first), ranges.length > 1 ? `+${ranges.length - 1}` : void 0].filter(Boolean).join(" ");
  });
  const editorFileLabel = createMemo(() => {
    const value = editorPath();
    if (!value) return;
    const filename = path__default.basename(value);
    const file = /^index\.[^./]+$/.test(filename) ? [path__default.basename(path__default.dirname(value)), filename].filter(Boolean).join("/") : filename;
    return `${file.split(path__default.sep).join("/")}${editorSelectionLabel() ?? ""}`;
  });
  const editorFileLabelDisplay = createMemo(() => {
    const file = editorFileLabel();
    if (!file) return;
    return truncateMiddle(file, Math.max(12, Math.min(48, Math.floor(dimensions().width / 3))));
  });
  const editorContextLabelState = createMemo(() => editor.labelState());
  const [auto, setAuto] = createSignal();
  const move = usePromptMove({
    projectID: () => (props.sessionID ? data.session.get(props.sessionID)?.projectID : void 0) ?? data.location.info()?.project.id,
    sessionID: () => props.sessionID
  });
  const [pendingDirectory, setPendingDirectory] = createSignal();
  Keymap.createLayer(() => ({
    mode: "global",
    enabled: !disabled(),
    commands: [{
      id: "session.cd",
      title: "Change working directory",
      slash: {
        name: "cd",
        arguments: true
      },
      run: async (input2) => {
        if (!input2?.trim()) {
          toast.show({
            message: "Directory is required",
            variant: "error"
          });
          return;
        }
        const sessionID = props.sessionID;
        const session = sessionID ? data.session.get(sessionID) : void 0;
        const sourceProjectID = session?.projectID ?? data.location.info()?.project.id;
        const value = input2.trim();
        const expanded = value === "~" ? paths.home : value.startsWith("~/") ? path__default.join(paths.home, value.slice(2)) : value;
        const directory = path__default.resolve(session?.location.directory ?? currentLocation.current?.directory ?? data.location.default().directory, expanded);
        if (!sessionID) {
          setPendingDirectory(directory);
          const location = await client.api.location.get({
            location: {
              directory
            }
          }).catch((error2) => {
            toast.show({
              title: "Failed to change directory",
              message: errorMessage(error2),
              variant: "error"
            });
            return void 0;
          });
          if (!location) {
            setPendingDirectory(void 0);
            return;
          }
          if (sourceProjectID) directoryRecents.touch(sourceProjectID, location.directory);
          currentLocation.set(location);
          setPendingDirectory(void 0);
          return;
        }
        const error = await client.api.session.move({
          sessionID,
          directory: input2
        }).then(() => void 0, (error2) => error2);
        if (error) {
          toast.show({
            title: "Failed to change directory",
            message: errorMessage(error),
            variant: "error"
          });
          return;
        }
        if (sourceProjectID) directoryRecents.touch(sourceProjectID, directory);
      }
    }]
  }));
  const [cursorVersion, setCursorVersion] = createSignal(0);
  const connected = useConnected();
  function promptModelWarning() {
    toast.show({
      variant: "warning",
      message: "Connect an integration to send prompts",
      duration: 3e3
    });
    if (!connected()) {
      dialog.replace(() => createComponent2(DialogIntegration, {}));
    }
  }
  function dismissEditorContext() {
    setDismissedEditorSelectionKey(editorSelectionKey(editorContext()));
    editor.clearSelection();
  }
  const fileStyleId = syntax().getStyleId("extmark.file");
  const agentStyleId = syntax().getStyleId("extmark.agent");
  const skillStyleId = syntax().getStyleId("extmark.skill");
  const pasteStyleId = syntax().getStyleId("extmark.paste");
  let promptPartTypeId = 0;
  const event = useEvent();
  event.on("tui.prompt.append", (evt, {
    directory
  }) => {
    if (directory !== (currentLocation.current?.directory ?? data.location.default().directory)) return;
    if (!input || input.isDestroyed) return;
    input.insertText(evt.data.text);
    input.gotoBufferEnd();
  });
  createEffect(() => {
    if (!input || input.isDestroyed) return;
    input.cursorColor = disabled() ? theme.background.raised.base : theme.text.base;
  });
  const [store, setStore] = createStore({
    placeholder: randomIndex(list().length),
    prompt: emptyPrompt(),
    mode: "normal",
    extmarkToPart: /* @__PURE__ */ new Map(),
    interrupt: 0
  });
  const history = usePromptHistory(() => ({
    ...unwrap(store.prompt),
    mode: store.mode
  }));
  let disposed = false;
  let pasteQueue = Promise.resolve();
  function enqueuePaste(run) {
    pasteQueue = pasteQueue.then(async () => {
      if (disposed || input.isDestroyed || disabled()) return;
      const before = {
        sessionID: props.sessionID,
        mode: store.mode,
        text: input.plainText
      };
      await run(() => disposed || input.isDestroyed || disabled() || props.sessionID !== before.sessionID || store.mode !== before.mode || input.plainText !== before.text);
    }).catch((error) => {
      if (!disposed) toast.error(error);
    });
    return pasteQueue;
  }
  const restorePrompt = usePromptRestore();
  async function interrupt(sessionID) {
    const takeBack = !store.prompt.text.trim() && data.session.pending.list(sessionID).length === 0;
    const result = await client.api.session.interrupt({
      sessionID,
      resume: true
    });
    if (!takeBack || !result.interrupted) return;
    await client.api.experimental.session.wait({
      sessionID
    });
    const messages = data.session.message.list(sessionID);
    const index = messages.findLastIndex((message2) => message2.type === "user");
    const message = messages[index];
    if (message?.type !== "user") return;
    const answered = messages.slice(index + 1).some((item) => {
      if (item.type === "shell" || item.type === "compaction" || item.type === "synthetic") return true;
      return item.type === "assistant" && item.content.some((part) => part.type === "tool" || part.type === "text" && part.text.trim());
    });
    if (answered) return;
    const restored = await restorePrompt(message);
    await client.api.session.revert.stage({
      sessionID,
      messageID: message.id,
      files: false
    });
    await client.api.session.revert.commit({
      sessionID
    });
    appendToSessionPrompt(sessionID, restored, renderer.widthMethod);
  }
  const imageAttachments = createMemo(() => (deduplicatePromptImages(store.prompt.files) ?? []).filter((file) => file.uri.startsWith("data:image/")));
  const imagePreviewHeight = createMemo(() => Math.max(4, Math.min(8, Math.floor(dimensions().height / 4))));
  const imagePreviewWidth = createMemo(() => imagePreviewHeight() * 2);
  const visibleImageAttachments = createMemo(() => imageAttachments().slice(0, 3));
  function openImagePreview(initial) {
    const images = imageAttachments();
    if (images.length === 0) return;
    dialog.replace(() => createComponent2(DialogImagePreview, {
      images,
      initial
    }));
  }
  createEffect(on(() => props.sessionID, () => {
    setStore("placeholder", randomIndex(list().length));
  }, {
    defer: true
  }));
  const promptCommands = createMemo(() => [{
    title: "Clear prompt",
    name: "prompt.clear",
    category: "Prompt",
    palette: void 0,
    run: () => {
      clearPrompt();
      dialog.clear();
    }
  }, {
    title: "Submit prompt",
    name: "prompt.submit",
    category: "Prompt",
    palette: void 0,
    run: async (_input, event2) => {
      event2?.preventDefault();
      event2?.stopPropagation();
      if (!input.focused) return;
      const handled = await submit();
      if (!handled) return;
      dialog.clear();
    }
  }, {
    title: "Queue prompt",
    name: "prompt.queue",
    category: "Prompt",
    run: async (_input, event2) => {
      event2?.preventDefault();
      event2?.stopPropagation();
      if (!input.focused) return;
      if (auto()?.visible && !auto()?.completeQueueableCommand()) return;
      const handled = await submit("queue");
      if (!handled) return;
      dialog.clear();
    }
  }, {
    title: "Remove editor context",
    name: "prompt.editor_context.clear",
    category: "Prompt",
    enabled: Boolean(editorContext()),
    run: () => {
      dismissEditorContext();
      dialog.clear();
    }
  }, {
    title: "Paste",
    name: "prompt.paste",
    category: "Prompt",
    palette: void 0,
    run: (_input, event2) => {
      event2?.preventDefault();
      event2?.stopPropagation();
      return enqueuePaste(async (changed) => {
        const content = await clipboard.read();
        if (changed()) return;
        if (content?.mime.startsWith("image/")) {
          pasteAttachment({
            filename: "clipboard",
            uri: `data:${content.mime};base64,${content.data}`
          });
          return;
        }
        if (content?.mime === "text/plain") {
          await pasteInputText(content.data, changed);
        }
      });
    }
  }, {
    title: "View image attachments",
    name: "prompt.images.view",
    category: "Prompt",
    enabled: imageAttachments().length > 0,
    run: () => openImagePreview(0)
  }, {
    title: "Interrupt session",
    name: "session.interrupt",
    category: "Session",
    palette: void 0,
    enabled: status() === "running",
    run: () => {
      if (auto()?.visible) return;
      if (!input.focused) return;
      if (store.mode === "shell") {
        setStore("mode", "normal");
        return;
      }
      if (!props.sessionID) return;
      setStore("interrupt", store.interrupt + 1);
      setTimeout(() => {
        setStore("interrupt", 0);
      }, 5e3);
      if (store.interrupt >= 2) {
        void interrupt(props.sessionID).catch((error) => toast.show({
          message: errorMessage(error),
          variant: "error",
          duration: 5e3
        }));
        setStore("interrupt", 0);
      }
      dialog.clear();
    }
  }, {
    title: "Background blocking tools",
    name: "session.background",
    category: "Session",
    palette: void 0,
    enabled: status() === "running",
    run: () => {
      if (auto()?.visible) return;
      if (!input.focused) return;
      if (!props.sessionID) return;
      void client.api.session.background({
        sessionID: props.sessionID
      });
      dialog.clear();
    }
  }, {
    title: "Open editor",
    category: "Session",
    name: "prompt.editor",
    slash: {
      name: "editor"
    },
    run: async () => {
      dialog.clear();
      const editorPrompt = expandPromptInputPastedText(store.prompt, store.prompt.pasted, renderer.widthMethod);
      const value = editorPrompt.text;
      const content = await openEditor({
        renderer,
        value,
        cwd: (data.location.info()?.project.directory === "/" ? void 0 : data.location.info()?.project.directory) || data.location.default().directory || paths.cwd
      }).catch((error) => {
        toast.show({
          title: "Failed to open editor",
          message: errorMessage(error),
          variant: "error"
        });
      });
      if (!content) return;
      const normalized = normalizePromptContent(content);
      input.setText(normalized);
      setStore("prompt", {
        ...realignPromptInputMentions(normalized, editorPrompt, renderer.widthMethod),
        pasted: []
      });
      restoreExtmarksFromPrompt(store.prompt);
      input.cursorOffset = measure(normalized);
    }
  }, {
    title: "Skills",
    name: "prompt.skills",
    category: "Prompt",
    slash: {
      name: "skills"
    },
    run: () => {
      dialog.replace(() => createComponent2(DialogSkill, {
        get location() {
          return currentLocation.ref;
        },
        onSelect: (skill) => {
          if (store.prompt.skills?.some((item) => item.id === skill)) return;
          const text = `@${skill}`;
          const start = input.cursorOffset;
          const end = start + measure(text);
          input.insertText(text + " ");
          const part = {
            id: ID.make(skill),
            mention: {
              start,
              end,
              text
            }
          };
          const extmarkId = input.extmarks.create({
            start,
            end,
            virtual: true,
            styleId: skillStyleId,
            typeId: promptPartTypeId,
            data: {
              skill: part
            }
          });
          setStore(produce((draft) => {
            draft.prompt.text = input.plainText;
            const skills = draft.prompt.skills ??= [];
            const index = skills.length;
            skills.push(part);
            draft.extmarkToPart.set(extmarkId, {
              type: "skill",
              index
            });
          }));
        }
      }));
    }
  }, {
    title: "Manage workspaces",
    desc: "Manage workspaces",
    name: "session.move",
    category: "Session",
    slash: {
      name: "worktrees"
    },
    run: () => {
      move.open();
    }
  }].map(({
    name,
    category,
    ...command
  }) => ({
    id: name,
    group: category,
    bind: false,
    palette: true,
    ...command
  })));
  Keymap.createLayer(() => ({
    mode: "global",
    enabled: !disabled(),
    commands: promptCommands()
  }));
  Keymap.createLayer(() => ({
    priority: 1,
    enabled: !disabled(),
    bindings: ["prompt.queue"]
  }));
  Keymap.createLayer(() => ({
    enabled: !disabled(),
    bindings: ["prompt.submit", "prompt.editor", "prompt.editor_context.clear", "prompt.images.view", "prompt.stash", "prompt.stash.pop", "prompt.stash.list", "prompt.skills", "session.interrupt", "session.background", "session.move"]
  }));
  const ref = {
    get focused() {
      return !disabled() && input.focused;
    },
    get current() {
      return store.prompt;
    },
    get mode() {
      return store.mode;
    },
    focus() {
      if (disabled()) return;
      input.focus();
    },
    blur() {
      input.blur();
    },
    setMode(mode) {
      setStore("mode", mode);
    },
    set(prompt) {
      history.reset();
      input.setText(prompt.text);
      setStore("prompt", prompt);
      restoreExtmarksFromPrompt(prompt);
      input.gotoBufferEnd();
    },
    reset() {
      resetComposer();
    },
    submit() {
      void submit();
    }
  };
  function resetComposer() {
    history.reset();
    input.extmarks.clear();
    setStore("prompt", emptyPrompt());
    setStore("extmarkToPart", /* @__PURE__ */ new Map());
    input.clear();
  }
  const stashSessionID = props.sessionID;
  onMount(() => {
    onCleanup(registerComposer(stashSessionID, ref));
    const saved = takeDraft(stashSessionID);
    if (store.prompt.text) return;
    if (saved && saved.prompt.text) {
      input.setText(saved.prompt.text);
      setStore("prompt", saved.prompt);
      restoreExtmarksFromPrompt(saved.prompt);
      input.cursorOffset = Math.min(saved.cursor, measure(saved.prompt.text));
    }
  });
  onCleanup(() => {
    disposed = true;
    if (store.prompt.text) {
      saveDraft(stashSessionID, {
        prompt: unwrap(store.prompt),
        cursor: input.cursorOffset
      });
    }
    setInputTarget(void 0);
    props.ref?.(void 0);
  });
  createEffect(() => {
    if (!input || input.isDestroyed) return;
    if (props.visible === false || disabled() || dialog.stack.length > 0) {
      if (input.focused) input.blur();
      input.focusable = false;
      return;
    }
    input.focusable = true;
    if (!input.focused) input.focus();
  });
  createEffect(() => {
    if (!input || input.isDestroyed) return;
    input.traits = {
      ...input.traits,
      ...computePromptTraits({
        mode: store.mode,
        autocompleteVisible: !!auto()?.visible
      })
    };
  });
  function restoreExtmarksFromPrompt(prompt) {
    input.extmarks.clear();
    setStore("extmarkToPart", /* @__PURE__ */ new Map());
    const parts = [...(prompt.files ?? []).map((part, index) => ({
      mention: part.mention,
      ref: {
        type: "file",
        index
      },
      styleId: fileStyleId,
      data: {
        file: unwrap(part)
      }
    })), ...(prompt.agents ?? []).map((part, index) => ({
      mention: part.mention,
      ref: {
        type: "agent",
        index
      },
      styleId: agentStyleId,
      data: {
        agent: unwrap(part)
      }
    })), ...(prompt.skills ?? []).map((part, index) => ({
      mention: part.mention,
      ref: {
        type: "skill",
        index
      },
      styleId: skillStyleId,
      data: {
        skill: unwrap(part)
      }
    })), ...prompt.pasted.map((part, index) => ({
      mention: part.source,
      ref: {
        type: "pasted",
        index
      },
      styleId: pasteStyleId,
      data: {
        pasted: part.text,
        label: part.source.text
      }
    }))];
    parts.forEach(({
      mention,
      ref: ref2,
      styleId,
      data: data2
    }) => {
      if (mention?.text) {
        const extmarkId = input.extmarks.create({
          start: mention.start,
          end: mention.end,
          virtual: true,
          styleId,
          typeId: promptPartTypeId,
          data: data2
        });
        setStore("extmarkToPart", (map) => {
          const newMap = new Map(map);
          newMap.set(extmarkId, ref2);
          return newMap;
        });
      }
    });
  }
  function rebindChip(prompt, data2) {
    const copy = (part) => ({
      ...part,
      mention: part.mention && {
        ...part.mention
      }
    });
    if (data2?.file && !prompt.files?.some((file) => file.uri === data2.file?.uri)) return {
      type: "file",
      index: (prompt.files ??= []).push(copy(data2.file)) - 1
    };
    if (data2?.agent) return {
      type: "agent",
      index: (prompt.agents ??= []).push(copy(data2.agent)) - 1
    };
    if (data2?.skill) return {
      type: "skill",
      index: (prompt.skills ??= []).push(copy(data2.skill)) - 1
    };
  }
  function syncExtmarksWithPromptParts() {
    const allExtmarks = input.extmarks.getAllForTypeId(promptPartTypeId);
    setStore(produce((draft) => {
      const newMap = /* @__PURE__ */ new Map();
      const fileExtmarks = /* @__PURE__ */ new Map();
      const files = [];
      const agents = [];
      const skills = [];
      const pasted = [];
      for (const extmark of allExtmarks) {
        if (typeof extmark.data?.pasted === "string" && typeof extmark.data?.label === "string") {
          if (input.getTextRange(extmark.start, extmark.end) !== extmark.data.label) {
            input.extmarks.delete(extmark.id);
            continue;
          }
          newMap.set(extmark.id, {
            type: "pasted",
            index: pasted.length
          });
          pasted.push({
            text: extmark.data.pasted,
            source: {
              start: extmark.start,
              end: extmark.end,
              text: extmark.data.label
            }
          });
          continue;
        }
        const ref2 = draft.extmarkToPart.get(extmark.id) ?? rebindChip(draft.prompt, extmark.data);
        if (!ref2) continue;
        if (ref2.type === "file") {
          const part = draft.prompt.files?.[ref2.index];
          if (!part?.mention) continue;
          part.mention.start = extmark.start;
          part.mention.end = extmark.end;
          files.push(part);
          fileExtmarks.set(extmark.id, part);
          continue;
        }
        if (ref2.type === "agent") {
          const part = draft.prompt.agents?.[ref2.index];
          if (!part?.mention) continue;
          part.mention.start = extmark.start;
          part.mention.end = extmark.end;
          const index = agents.length;
          agents.push(part);
          newMap.set(extmark.id, {
            type: "agent",
            index
          });
          continue;
        }
        if (ref2.type === "skill") {
          const part = draft.prompt.skills?.[ref2.index];
          if (!part?.mention) continue;
          part.mention.start = extmark.start;
          part.mention.end = extmark.end;
          const index = skills.length;
          skills.push(part);
          newMap.set(extmark.id, {
            type: "skill",
            index
          });
        }
      }
      const nextFiles = preserveMentionlessPromptAttachments(draft.prompt.files, files);
      const fileIndices = new Map(nextFiles.map((file, index) => [file, index]));
      for (const [extmark, file] of fileExtmarks) {
        const index = fileIndices.get(file);
        if (index !== void 0) newMap.set(extmark, {
          type: "file",
          index
        });
      }
      const same = (next, prev) => next.length === (prev?.length ?? 0) && next.every((part, index) => part === prev?.[index]);
      draft.extmarkToPart = newMap;
      if (!same(nextFiles, draft.prompt.files)) draft.prompt.files = nextFiles;
      if (!same(agents, draft.prompt.agents)) draft.prompt.agents = agents;
      if (!same(skills, draft.prompt.skills)) draft.prompt.skills = skills;
      if (!same(pasted, draft.prompt.pasted)) draft.prompt.pasted = pasted;
    }));
  }
  function restoreStash(prompt) {
    ref.set(prompt);
    setStore("mode", prompt.mode ?? "normal");
  }
  const stashCommands = createMemo(() => [{
    title: "Stash prompt",
    name: "prompt.stash",
    category: "Prompt",
    enabled: !!store.prompt.text,
    run: () => {
      if (!store.prompt.text) return;
      stash.push({
        prompt: {
          ...store.prompt,
          mode: store.mode
        }
      });
      resetComposer();
      setStore("mode", "normal");
      dialog.clear();
    }
  }, {
    title: "Stash pop",
    name: "prompt.stash.pop",
    category: "Prompt",
    enabled: stash.list().length > 0,
    run: () => {
      const entry = stash.pop();
      if (entry) restoreStash(entry.prompt);
      dialog.clear();
    }
  }, {
    title: "Stash list",
    name: "prompt.stash.list",
    category: "Prompt",
    enabled: stash.list().length > 0,
    run: () => {
      dialog.replace(() => createComponent2(DialogStash, {
        onSelect: (entry) => restoreStash(entry.prompt)
      }));
    }
  }].map(({
    name,
    category,
    ...command
  }) => ({
    id: name,
    group: category,
    bind: false,
    palette: true,
    ...command
  })));
  Keymap.createLayer(() => ({
    mode: "global",
    enabled: !disabled(),
    commands: stashCommands()
  }));
  Keymap.createLayer(() => {
    return {
      target: inputTarget,
      enabled: inputTarget() !== void 0 && !disabled(),
      bindings: ["prompt.paste"]
    };
  });
  Keymap.createLayer(() => {
    return {
      target: inputTarget,
      enabled: inputTarget() !== void 0 && !disabled() && store.prompt.text !== "",
      bindings: ["prompt.clear"]
    };
  });
  Keymap.createLayer(() => {
    return {
      target: inputTarget,
      enabled: (() => {
        cursorVersion();
        return inputTarget() !== void 0 && !disabled() && store.mode === "normal" && !auto()?.visible && input?.visualCursor.offset === 0;
      })(),
      commands: [{
        bind: "!",
        title: "Shell mode",
        group: "Prompt",
        run: () => {
          setStore("placeholder", randomIndex(shell().length));
          setStore("mode", "shell");
        }
      }]
    };
  });
  Keymap.createLayer(() => {
    return {
      priority: 1,
      target: inputTarget,
      enabled: inputTarget() !== void 0 && !disabled() && store.mode === "shell",
      commands: [{
        bind: "escape",
        title: "Exit shell mode",
        group: "Prompt",
        run: () => setStore("mode", "normal")
      }, {
        bind: "ctrl+c",
        title: "Exit shell mode",
        group: "Prompt",
        enabled: () => store.prompt.text === "",
        run: () => setStore("mode", "normal")
      }]
    };
  });
  Keymap.createLayer(() => {
    return {
      target: inputTarget,
      enabled: (() => {
        cursorVersion();
        return inputTarget() !== void 0 && !disabled() && store.mode === "shell" && input?.visualCursor.offset === 0;
      })(),
      commands: [{
        bind: "backspace",
        title: "Exit shell mode",
        group: "Prompt",
        run: () => setStore("mode", "normal")
      }]
    };
  });
  Keymap.createLayer(() => {
    return {
      priority: 1,
      target: inputTarget,
      enabled: (() => {
        cursorVersion();
        return inputTarget() !== void 0 && !disabled() && !auto()?.visible && input !== void 0;
      })(),
      commands: [{
        id: "prompt.history.previous",
        title: "Previous prompt history",
        group: "Prompt",
        run() {
          if (input.cursorOffset !== 0) {
            if (input.scrollY + input.visualCursor.visualRow === 0) {
              input.cursorOffset = 0;
              return;
            }
            input.moveCursorUp();
            return;
          }
          const item = history.move(-1, input.plainText);
          if (!item) return false;
          input.setText(item.text);
          setStore("prompt", item);
          setStore("mode", item.mode ?? "normal");
          restoreExtmarksFromPrompt(item);
          input.cursorOffset = 0;
        }
      }]
    };
  });
  Keymap.createLayer(() => {
    return {
      priority: 1,
      target: inputTarget,
      enabled: (() => {
        cursorVersion();
        return inputTarget() !== void 0 && !disabled() && !auto()?.visible && input !== void 0;
      })(),
      commands: [{
        id: "prompt.history.next",
        title: "Next prompt history",
        group: "Prompt",
        run() {
          const end = measure(input.plainText);
          if (input.cursorOffset !== end) {
            if (input.scrollY + input.visualCursor.visualRow === Math.max(0, input.editorView.getTotalVirtualLineCount() - 1)) {
              input.cursorOffset = end;
              return;
            }
            input.moveCursorDown();
            return;
          }
          const item = history.move(1, input.plainText);
          if (!item) return false;
          input.setText(item.text);
          setStore("prompt", item);
          setStore("mode", item.mode ?? "normal");
          restoreExtmarksFromPrompt(item);
          input.cursorOffset = measure(item.text);
        }
      }]
    };
  });
  Keymap.createLayer(() => ({
    priority: 1,
    target: inputTarget,
    enabled: () => inputTarget() !== void 0 && !disabled() && !auto()?.visible && input !== void 0 && input.scrollY + input.visualCursor.visualRow < input.editorView.getTotalVirtualLineCount() - 1,
    bindings: ["input.move.down"]
  }));
  let submitting = false;
  async function submit(delivery = "steer") {
    if (disabled()) return false;
    if (submitting) return false;
    submitting = true;
    try {
      return await submitInner(delivery);
    } finally {
      submitting = false;
    }
  }
  async function submitInner(delivery) {
    if (input && !input.isDestroyed && input.plainText !== store.prompt.text) {
      setStore("prompt", "text", input.plainText);
      syncExtmarksWithPromptParts();
    }
    if (move.creating()) return false;
    if (auto()?.visible) return false;
    const trimmed = store.prompt.text.trim();
    if (!trimmed && (!props.sessionID || store.mode === "shell" || delivery === "queue")) return delivery === "steer" ? await props.onEmptySubmit?.() === true : false;
    const exitWord = trimmed === "exit" || trimmed === "quit" || trimmed === ":q";
    const inputText = expandTrackedPastedText(store.prompt.text, input.extmarks.getAllForTypeId(promptPartTypeId).flatMap((extmark) => {
      const ref2 = store.extmarkToPart.get(extmark.id);
      if (ref2?.type !== "pasted") return [];
      const part = store.prompt.pasted[ref2.index];
      if (!part) return [];
      return [{
        start: extmark.start,
        end: extmark.end,
        text: part.text
      }];
    }), renderer.widthMethod);
    const slash = argumentSlash(inputText, keymapCommands());
    if (delivery === "queue" && (store.mode === "shell" || exitWord || slash)) {
      toast.show({
        message: "This prompt cannot be queued",
        variant: "warning"
      });
      return false;
    }
    if (exitWord) {
      void exit();
      return true;
    }
    if (slash) {
      clearPrompt();
      await slash.command.run(slash.input);
      return true;
    }
    const slashHead = parseSlashHead(inputText, /\s/);
    const isCommand = slashHead !== void 0 && (data.location.command.list(currentLocation.ref) ?? []).some((command) => command.name === slashHead.name);
    const editorSelection = editorContext();
    const pendingEditorSelection = editorSelection && editor.labelState() === "pending" ? editorSelection : void 0;
    if (delivery === "queue" && pendingEditorSelection) {
      toast.show({
        message: "Editor context cannot be queued",
        variant: "warning"
      });
      return false;
    }
    const agent = local.agent.current();
    if (!agent) return false;
    const selection = local.model.selection();
    if (!selection) {
      void promptModelWarning();
      return false;
    }
    const usesModel = !props.sessionID || store.mode !== "shell";
    if (usesModel && !local.model.available(selection)) {
      toast.show({
        title: "Model unavailable",
        message: `${selection.providerID}/${selection.modelID} is not available in this session's location`,
        variant: "warning"
      });
      return false;
    }
    const currentMode = store.mode;
    const entry = {
      ...store.prompt,
      mode: currentMode
    };
    if (trimmed) {
      resetComposer();
      props.onSubmit?.();
    }
    const restoreEntry = () => {
      if (disposed || input.isDestroyed || input.plainText !== "") return;
      input.setText(entry.text);
      setStore("prompt", entry);
      setStore("mode", entry.mode ?? "normal");
      restoreExtmarksFromPrompt(entry);
      input.cursorOffset = measure(entry.text);
    };
    const fail = (title, error) => {
      toast.show({
        title,
        message: errorMessage(error),
        variant: "error"
      });
      restoreEntry();
    };
    const attempt = async (title, run) => {
      return run().then(() => true, (error) => {
        fail(title, error);
        return false;
      });
    };
    const variant = selection.variant;
    let sessionID = props.sessionID;
    let session = sessionID ? data.session.get(sessionID) : void 0;
    let finishMoveProgress = false;
    let newSession;
    if (sessionID == null) {
      const directory = await move.getDirectory();
      if (move.pending() && !directory) {
        restoreEntry();
        return false;
      }
      finishMoveProgress = Boolean(move.progress());
      const location = currentLocation.ref ?? data.location.default();
      const newSessionID = args.takeNewSessionID();
      const created = data.session.create({
        id: newSessionID,
        location: directory ? {
          directory
        } : location,
        agent: agent.id,
        model: {
          providerID: selection.providerID,
          id: selection.modelID,
          variant
        }
      });
      if (newSessionID !== void 0) created.request.catch(() => args.restoreNewSessionID(newSessionID));
      sessionID = created.id;
      session = data.session.get(created.id);
      newSession = {
        gate: created.request.then(async (info) => {
          if (terminalEnvironment.variables !== void 0) {
            await client.api.session.environment({
              sessionID: created.id,
              variables: terminalEnvironment.variables
            });
          }
        }),
        recover: (error) => {
          toast.show({
            title: data.session.get(created.id) ? "Failed to set up session" : "Creating a session failed",
            message: errorMessage(error),
            variant: "error"
          });
          const active = route.data.type === "session" && route.data.sessionID === created.id ? promptRef.current : void 0;
          const current = active?.current;
          const draft = current?.text ? {
            prompt: {
              ...unwrap(current)
            },
            cursor: Infinity
          } : takeDraft(created.id) ?? {
            prompt: entry,
            cursor: Infinity
          };
          saveDraft(void 0, draft);
          active?.reset();
          if (sessionTabs.enabled()) {
            sessionTabs.close(created.id);
          } else if (route.data.type === "session" && route.data.sessionID === created.id) {
            route.navigate({
              type: "home"
            });
          }
        }
      };
    }
    const target = sessionID;
    const prepareAgent = async () => {
      if (!session) {
        await data.session.sync(target);
        session = data.session.get(target);
      }
      if (session?.agent !== agent.id) {
        await client.api.session.switchAgent({
          sessionID: target,
          agent: agent.id
        });
      }
    };
    const commitModel = () => {
      const model = {
        providerID: selection.providerID,
        id: selection.modelID,
        variant
      };
      const cancelCommit = local.model.trackSessionCommit(target, model, agent.id);
      return client.api.session.switchModel({
        sessionID: target,
        model
      }).catch((error) => {
        cancelCommit();
        throw new Error(`Failed to switch model: ${errorMessage(error)}`, {
          cause: error
        });
      });
    };
    const commitSelection = async () => {
      await prepareAgent();
      await commitModel();
    };
    if (!trimmed) {
      await attempt("Failed to prepare session", async () => {
        await commitSelection();
        await props.onEmptySubmit?.();
      });
      return true;
    }
    history.append(entry);
    if (currentMode === "shell") {
      move.startSubmit();
      const send = () => client.api.session.shell({
        sessionID: target,
        command: inputText
      });
      void (newSession ? newSession.gate.then(send) : send()).catch((error) => newSession ? newSession.recover(error) : fail("Failed to run shell command", error));
      setStore("mode", "normal");
    } else if (slashHead && isCommand) {
      const send = async () => {
        await commitSelection();
        return client.api.session.command({
          sessionID: target,
          name: slashHead.name,
          text: slashHead.arguments,
          files: promptFilesForServer(entry.files, terminalEnvironment.localServer === true),
          agents: entry.agents,
          skills: entry.skills?.length ? entry.skills : void 0,
          delivery
        });
      };
      void (newSession ? newSession.gate.then(send) : send()).catch((error) => newSession ? newSession.recover(error) : fail("Failed to run command", error));
    } else {
      move.startSubmit();
      if (!await attempt("Failed to prepare session", prepareAgent)) return true;
      if (session?.revert && !await attempt("Failed to commit revert", () => client.api.session.revert.commit({
        sessionID: target
      }))) return false;
      if (pendingEditorSelection) {
        const send = () => client.api.session.synthetic({
          sessionID: target,
          text: formatEditorContext(pendingEditorSelection),
          resume: false
        });
        if (newSession) newSession.gate = newSession.gate.then(send);
        else if (!await attempt("Failed to send editor context", send)) return false;
      }
      data.session.prompt({
        sessionID: target,
        text: inputText,
        files: promptFilesForServer(entry.files, terminalEnvironment.localServer === true),
        agents: entry.agents,
        skills: entry.skills?.length ? entry.skills : void 0,
        delivery,
        gate: newSession?.gate,
        // Commit the captured selection after earlier admissions, including
        // compaction setup. Cached state may still precede their SSE echoes;
        // the server makes an unchanged selection a no-op.
        prepare: commitModel
      }).catch((error) => newSession ? newSession.recover(error) : fail("Failed to send prompt", error));
      if (pendingEditorSelection) editor.markSelectionSent();
    }
    if (!props.sessionID) {
      if (pendingEditorSelection) editor.preserveSelectionFromNewSession();
      if (!disposed && !input.isDestroyed && store.prompt.text) {
        saveDraft(sessionID, {
          prompt: {
            ...unwrap(store.prompt)
          },
          cursor: input.cursorOffset
        });
        resetComposer();
      }
      route.navigate({
        type: "session",
        sessionID
      });
    }
    if (finishMoveProgress) move.finishSubmit();
    return true;
  }
  function pasteText(text, virtualText) {
    const currentOffset = input.cursorOffset;
    const extmarkStart = currentOffset;
    const extmarkEnd = extmarkStart + measure(virtualText);
    input.insertText(virtualText + " ");
    const extmarkId = input.extmarks.create({
      start: extmarkStart,
      end: extmarkEnd,
      virtual: true,
      styleId: pasteStyleId,
      typeId: promptPartTypeId,
      data: {
        pasted: text,
        label: virtualText
      }
    });
    setStore(produce((draft) => {
      const index = draft.prompt.pasted.length;
      draft.prompt.pasted.push({
        text,
        source: {
          start: extmarkStart,
          end: extmarkEnd,
          text: virtualText
        }
      });
      draft.extmarkToPart.set(extmarkId, {
        type: "pasted",
        index
      });
    }));
  }
  function expandPastedText(extmarkId) {
    const extmark = input.extmarks.get(extmarkId);
    const ref2 = store.extmarkToPart.get(extmarkId);
    if (!extmark || ref2?.type !== "pasted") return false;
    const part = store.prompt.pasted[ref2.index];
    if (!part) return false;
    input.setSelection(extmark.start, extmark.end);
    input.insertText(part.text);
    return true;
  }
  async function pasteInputText(text, changed) {
    const normalizedText = stripAnsiSequences2(text).replace(/\r\n?/g, "\n");
    const pastedContent = normalizedText.trim();
    const attachments = await resolvePastedAttachments(pastedContent, terminalEnvironment.platform);
    if (changed()) return;
    if (attachments) {
      attachments.forEach((attachment) => {
        if (attachment.type === "text") {
          pasteText(attachment.content, `[SVG: ${attachment.filename || "image"}]`);
          return;
        }
        pasteAttachment(attachment);
      });
      return;
    }
    const lineCount = (pastedContent.match(/\n/g)?.length ?? 0) + 1;
    if ((lineCount >= 3 || pastedContent.length > 150) && config.prompt?.paste !== "full") {
      const extmark = input.extmarks.getAllForTypeId(promptPartTypeId).find((extmark2) => {
        const ref2 = store.extmarkToPart.get(extmark2.id);
        return (extmark2.end === input.cursorOffset || extmark2.end + 1 === input.cursorOffset) && ref2?.type === "pasted" && store.prompt.pasted[ref2.index]?.text === pastedContent;
      });
      if (extmark && expandPastedText(extmark.id)) return;
      pasteText(pastedContent, `[Pasted ~${lineCount} lines]`);
      return;
    }
    input.insertText(normalizedText);
  }
  function pasteAttachment(file) {
    const currentOffset = input.cursorOffset;
    const extmarkStart = currentOffset;
    const virtualText = promptAttachmentLabel(store.prompt.files, {
      uri: file.uri,
      name: file.filename
    });
    const extmarkEnd = extmarkStart + measure(virtualText);
    const textToInsert = virtualText + " ";
    input.insertText(textToInsert);
    const part = {
      uri: file.uri,
      name: file.filename,
      path: file.path,
      mention: {
        start: extmarkStart,
        end: extmarkEnd,
        text: virtualText
      }
    };
    const extmarkId = input.extmarks.create({
      start: extmarkStart,
      end: extmarkEnd,
      virtual: true,
      styleId: pasteStyleId,
      typeId: promptPartTypeId,
      data: {
        file: part
      }
    });
    setStore(produce((draft) => {
      const files = draft.prompt.files ??= [];
      const index = files.length;
      files.push(part);
      draft.extmarkToPart.set(extmarkId, {
        type: "file",
        index
      });
    }));
  }
  function clearPrompt() {
    if (store.prompt.text.trim().length >= DRAFT_RETENTION_MIN_CHARS || store.prompt.pasted.length > 0 || (store.prompt.files?.length ?? 0) > 0 || (store.prompt.agents?.length ?? 0) > 0) {
      history.append({
        ...store.prompt,
        mode: store.mode
      });
    }
    resetComposer();
  }
  const promptDisplay = createMemo((previous) => {
    const location = currentLocation.ref ?? data.location.default();
    const sessionLocation = props.sessionID ? data.session.get(props.sessionID)?.location : location;
    if (!sessionLocation || locationKey(sessionLocation) !== locationKey(location)) return previous;
    const loading = data.location.agent.list(location) === void 0 || !local.model.catalogReady;
    const error = currentLocation.error;
    const failed = error && locationKey(error.location) === locationKey(location);
    if (loading && !failed) return previous;
    const agent = local.agent.current();
    const model = local.model.parsed();
    return {
      agentLabel: agent ? titlecase(agent.id) : void 0,
      agentColor: agent ? local.agent.color(agent.id) : void 0,
      modelLabel: model.model,
      providerLabel: model.provider,
      variant: local.model.variant.current(),
      speed: local.model.speed.current()
    };
  }, {
    agentLabel: void 0,
    agentColor: void 0,
    modelLabel: local.model.parsed().model,
    providerLabel: local.model.parsed().provider,
    variant: void 0,
    speed: void 0
  });
  const limits = useUsageLimits();
  createEffect(() => {
    const selected = local.model.current();
    if (selected && limits.served(selected.providerID) && limits.info() === void 0) limits.load();
  });
  const limit = createMemo(() => {
    const selected = local.model.current();
    const model = limits.models().find((item) => item.providerID === selected?.providerID && item.id === selected?.modelID);
    return model ? limitLabel(limits.usage(model), model) : void 0;
  });
  const highlight = createMemo(() => {
    if (muted()) return theme.border.base;
    if (store.mode === "shell")
      return newDesigns() ? (theme.categorical[1] ?? theme.categorical[0])[400] : theme.text.action.primary.selected;
    return promptDisplay().agentColor ?? theme.border.base;
  });
  const agentLabel = createMemo(() => store.mode === "shell" ? "Shell" : promptDisplay().agentLabel);
  const animateMetadata = !revealedPromptMetadata.has(local);
  const metadataAnimationsEnabled = () => animationsEnabled() && animateMetadata;
  const agentMetaAlpha = createFadeIn(() => !!agentLabel(), metadataAnimationsEnabled);
  const modelMetaAlpha = createFadeIn(() => !!promptDisplay().agentLabel && store.mode === "normal", metadataAnimationsEnabled);
  const variantMetaAlpha = createFadeIn(() => !!promptDisplay().agentLabel && store.mode === "normal" && !!promptDisplay().variant, metadataAnimationsEnabled);
  createEffect(() => {
    if (agentLabel()) revealedPromptMetadata.add(local);
  });
  const borderHighlight = createMemo(() => tint(theme.border.base, highlight(), agentMetaAlpha()));
  const footerInput = () => ({
    sessionID: props.sessionID,
    mode: store.mode,
    showDetails: store.interrupt === 0 || dimensions().width >= 80
  });
  const placeholderText = createMemo(() => {
    const value = (() => {
      if (store.mode === "shell") {
        if (!shell().length) return void 0;
        return `Run a command… "${shell()[store.placeholder % shell().length]}"`;
      }
      if (!list().length) return void 0;
      return `Ask anything… "${list()[store.placeholder % list().length]}"`;
    })();
    if (!value) return void 0;
    const width = dimensions().width < 44 ? dimensions().width - 5 : Math.min(75, dimensions().width - 4) - 5;
    return takeWidth(value, Math.max(1, width)).trimEnd();
  });
  const footerLocation = createMemo(() => {
    if (!props.sessionID) {
      return currentLocation.ref ?? data.location.default();
    }
    if (status() !== "idle") return;
    return data.session.get(props.sessionID)?.location;
  });
  const locationLabel = createMemo(() => {
    const pending = pendingDirectory();
    const location = pending ? {
      directory: pending
    } : footerLocation();
    if (!location) return;
    const directory = abbreviateHome(location.directory, paths.home);
    const branch = data.location.vcs.info(location)?.branch.current;
    return branch ? `${directory}:${branch}` : directory;
  });
  const [locationWidth, setLocationWidth] = createSignal(dimensions().width);
  const locationLabelDisplay = createMemo(() => {
    const label = locationLabel();
    if (!label) return;
    return truncateFilePath(label, locationWidth());
  });
  const locationActions = useWorkingDirectoryActions({
    directory: () => footerLocation()?.directory,
    onMove: () => void move.open()
  });
  const spinnerDef = createMemo(() => {
    const color = promptDisplay().agentColor ?? theme.border.base;
    return {
      frames: createFrames({
        color,
        style: "blocks",
        inactiveFactor: 0.6,
        // enableFading: false,
        minAlpha: 0.3
      }),
      color: createColors({
        color,
        inactiveFactor: 0.6,
        // enableFading: false,
        minAlpha: 0.3
      })
    };
  });
  const maxHeight = createMemo(() => Math.max(6, Math.floor(dimensions().height / 3)));
  const promptBg = createMemo(() => theme.decrease(theme.background.raised.base));
  return [(() => {
    var _el$5 = createElement("box"), _el$6 = createElement("box"), _el$7 = createElement("box"), _el$11 = createElement("textarea"), _el$12 = createElement("box"), _el$13 = createElement("box"), _el$14 = createElement("box"), _el$15 = createElement("box");
    insertNode(_el$5, _el$6);
    insertNode(_el$5, _el$13);
    insertNode(_el$5, _el$15);
    use((r) => anchor = r, _el$5);
    setProp(_el$5, "width", "100%");
    insertNode(_el$6, _el$7);
    setProp(_el$6, "width", "100%");
    setProp(_el$6, "border", ["left"]);
    insertNode(_el$7, _el$11);
    insertNode(_el$7, _el$12);
    setProp(_el$7, "paddingTop", 1);
    setProp(_el$7, "flexShrink", 0);
    setProp(_el$7, "flexGrow", 1);
    setProp(_el$7, "width", "100%");
    insert(_el$7, createComponent2(Show, {
      get when() {
        return memo2(() => !!config.prompt?.image_preview)() && visibleImageAttachments().length > 0;
      },
      get children() {
        var _el$8 = createElement("box");
        setProp(_el$8, "width", "100%");
        setProp(_el$8, "flexDirection", "row");
        setProp(_el$8, "flexShrink", 0);
        setProp(_el$8, "justifyContent", "flex-start");
        setProp(_el$8, "gap", 1);
        setProp(_el$8, "paddingBottom", 1);
        insert(_el$8, createComponent2(For, {
          get each() {
            return visibleImageAttachments();
          },
          children: (file, index) => {
            const [failed, setFailed] = createSignal(false);
            return (() => {
              var _el$23 = createElement("box");
              setProp(_el$23, "flexShrink", 1);
              setProp(_el$23, "onMouseUp", (event2) => {
                if (event2.button !== 0) return;
                event2.stopPropagation();
                openImagePreview(index());
              });
              insert(_el$23, createComponent2(Show, {
                get when() {
                  return !failed();
                },
                get fallback() {
                  return (() => {
                    var _el$25 = createElement("box"), _el$26 = createElement("text");
                    insertNode(_el$25, _el$26);
                    setProp(_el$25, "width", "100%");
                    setProp(_el$25, "height", "100%");
                    setProp(_el$25, "alignItems", "center");
                    setProp(_el$25, "justifyContent", "center");
                    insertNode(_el$26, createTextNode(`No preview`));
                    effect((_$p) => setProp(_el$26, "fg", theme.text.muted, _$p));
                    return _el$25;
                  })();
                },
                get children() {
                  var _el$24 = createElement("image");
                  setProp(_el$24, "fit", "cover");
                  setProp(_el$24, "protocol", "auto");
                  setProp(_el$24, "width", "100%");
                  setProp(_el$24, "height", "100%");
                  setProp(_el$24, "onError", () => setFailed(true));
                  effect((_p$) => {
                    var _v$23 = `prompt-image-preview-${index()}`, _v$24 = file.uri;
                    _v$23 !== _p$.e && (_p$.e = setProp(_el$24, "id", _v$23, _p$.e));
                    _v$24 !== _p$.t && (_p$.t = setProp(_el$24, "source", _v$24, _p$.t));
                    return _p$;
                  }, {
                    e: void 0,
                    t: void 0
                  });
                  return _el$24;
                }
              }));
              effect((_p$) => {
                var _v$25 = imagePreviewWidth(), _v$26 = imagePreviewHeight(), _v$27 = imagePreviewWidth();
                _v$25 !== _p$.e && (_p$.e = setProp(_el$23, "width", _v$25, _p$.e));
                _v$26 !== _p$.t && (_p$.t = setProp(_el$23, "height", _v$26, _p$.t));
                _v$27 !== _p$.a && (_p$.a = setProp(_el$23, "flexBasis", _v$27, _p$.a));
                return _p$;
              }, {
                e: void 0,
                t: void 0,
                a: void 0
              });
              return _el$23;
            })();
          }
        }), null);
        insert(_el$8, createComponent2(Show, {
          get when() {
            return imageAttachments().length > visibleImageAttachments().length;
          },
          get children() {
            var _el$9 = createElement("box"), _el$0 = createElement("text"), _el$1 = createTextNode(`+`), _el$10 = createTextNode(` more`);
            insertNode(_el$9, _el$0);
            setProp(_el$9, "width", 8);
            setProp(_el$9, "flexBasis", 8);
            setProp(_el$9, "flexShrink", 1);
            setProp(_el$9, "alignItems", "center");
            setProp(_el$9, "justifyContent", "center");
            setProp(_el$9, "onMouseUp", (event2) => {
              if (event2.button !== 0) return;
              event2.stopPropagation();
              openImagePreview(visibleImageAttachments().length);
            });
            insertNode(_el$0, _el$1);
            insertNode(_el$0, _el$10);
            setProp(_el$0, "wrapMode", "none");
            setProp(_el$0, "truncate", true);
            insert(_el$0, () => imageAttachments().length - visibleImageAttachments().length, _el$10);
            effect((_p$) => {
              var _v$3 = imagePreviewHeight(), _v$4 = theme.text.muted;
              _v$3 !== _p$.e && (_p$.e = setProp(_el$9, "height", _v$3, _p$.e));
              _v$4 !== _p$.t && (_p$.t = setProp(_el$0, "fg", _v$4, _p$.t));
              return _p$;
            }, {
              e: void 0,
              t: void 0
            });
            return _el$9;
          }
        }), null);
        effect((_$p) => setProp(_el$8, "height", imagePreviewHeight() + 1, _$p));
        return _el$8;
      }
    }), _el$11);
    use((r) => {
      input = r;
      Object.assign(r, {
        getClipboardText: (text) => {
          const range = r.getSelection();
          if (!range || text !== r.getSelectedText()) {
            return expandPastedTextPlaceholders(text, store.prompt.pasted);
          }
          const parts = store.prompt.pasted.flatMap(({
            source,
            text: text2
          }) => {
            if (source.start < range.start || source.end > range.end) return [];
            return [{
              start: source.start - range.start,
              end: source.end - range.start,
              text: text2
            }];
          });
          return expandTrackedPastedText(text, parts, renderer.widthMethod);
        }
      });
      setInputTarget(r);
      if (promptPartTypeId === 0) {
        promptPartTypeId = input.extmarks.registerType("prompt-part");
      }
      props.ref?.(ref);
    }, _el$11);
    setProp(_el$11, "width", "100%");
    setProp(_el$11, "minHeight", 1);
    setProp(_el$11, "onContentChange", () => {
      const value = input.plainText;
      setStore("prompt", "text", value);
      auto()?.onInput(value);
      syncExtmarksWithPromptParts();
      setCursorVersion((value2) => value2 + 1);
    });
    setProp(_el$11, "onCursorChange", () => setCursorVersion((value) => value + 1));
    setProp(_el$11, "onKeyDown", (e) => {
      if (disabled()) {
        e.preventDefault();
        return;
      }
    });
    setProp(_el$11, "onSubmit", () => {
      if (disabled()) return;
      setTimeout(() => setTimeout(() => submit(), 0), 0);
    });
    setProp(_el$11, "onPaste", (event2) => {
      if (disabled()) {
        event2.preventDefault();
        return;
      }
      const normalizedText = decodePasteBytes2(event2.bytes).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
      if (event2.bytes.byteLength === 0) {
        keymap.dispatch("prompt.paste");
        return;
      }
      event2.preventDefault();
      void enqueuePaste((changed) => pasteInputText(normalizedText, changed));
    });
    setProp(_el$11, "onMouseDown", (r) => {
      if (disabled()) {
        r.preventDefault();
        return;
      }
      if (r.button !== 0) return;
      r.target?.focus();
      const extmark = input.extmarks.getAtOffset(input.cursorOffset).find((item) => store.extmarkToPart.get(item.id)?.type === "pasted");
      if (!extmark || !expandPastedText(extmark.id)) return;
      r.preventDefault();
      r.stopPropagation();
    });
    setProp(_el$11, "focusedBackgroundColor", "transparent");
    setProp(_el$12, "flexDirection", "row");
    setProp(_el$12, "flexShrink", 0);
    setProp(_el$12, "paddingTop", 1);
    setProp(_el$12, "gap", 1);
    setProp(_el$12, "justifyContent", "space-between");
    insert(_el$12, createComponent2(PromptMetadataRow, {
      get mode() {
        return store.mode;
      },
      get agent() {
        return agentLabel();
      },
      get auto() {
        return local.permission.mode === "autoaccept";
      },
      get model() {
        return promptDisplay().modelLabel;
      },
      get provider() {
        return promptDisplay().providerLabel;
      },
      get variant() {
        return promptDisplay().variant;
      },
      get speed() {
        return promptDisplay().speed;
      },
      get limit() {
        return limit();
      },
      get muted() {
        return !!muted();
      },
      get highlight() {
        return highlight();
      },
      get agentAlpha() {
        return agentMetaAlpha();
      },
      get modelAlpha() {
        return modelMetaAlpha();
      },
      get variantAlpha() {
        return variantMetaAlpha();
      }
    }));
    insertNode(_el$13, _el$14);
    setProp(_el$13, "height", 1);
    setProp(_el$13, "border", ["left"]);
    setProp(_el$14, "height", 1);
    setProp(_el$14, "border", ["bottom"]);
    setProp(_el$15, "width", "100%");
    setProp(_el$15, "flexDirection", "row");
    setProp(_el$15, "justifyContent", "space-between");
    setProp(_el$15, "gap", 2);
    insert(_el$15, createComponent2(Slot, {
      path: "prompt.footer",
      get input() {
        return footerInput();
      },
      get children() {
        return [createComponent2(Slot, {
          path: "prompt.footer.status",
          get input() {
            return footerInput();
          },
          get children() {
            var _el$16 = createElement("box");
            setProp(_el$16, "flexGrow", 1);
            setProp(_el$16, "flexShrink", 1);
            setProp(_el$16, "minWidth", 0);
            setProp(_el$16, "onSizeChange", function() {
              const width = this.width;
              queueMicrotask(() => setLocationWidth(width));
            });
            insert(_el$16, createComponent2(Switch, {
              get children() {
                return [createComponent2(Match, {
                  get when() {
                    return status() === "running";
                  },
                  get children() {
                    var _el$17 = createElement("box"), _el$18 = createElement("box");
                    insertNode(_el$17, _el$18);
                    setProp(_el$17, "flexDirection", "row");
                    setProp(_el$17, "gap", 1);
                    setProp(_el$17, "flexGrow", 1);
                    setProp(_el$17, "justifyContent", "flex-start");
                    setProp(_el$18, "marginLeft", 1);
                    insert(_el$18, createComponent2(Show, {
                      get when() {
                        return config.animations ?? true;
                      },
                      get fallback() {
                        return (() => {
                          var _el$28 = createElement("text");
                          insertNode(_el$28, createTextNode(`[⋯]`));
                          effect((_$p) => setProp(_el$28, "fg", theme.text.muted, _$p));
                          return _el$28;
                        })();
                      },
                      get children() {
                        var _el$19 = createElement("spinner");
                        setProp(_el$19, "interval", 40);
                        effect((_p$) => {
                          var _v$5 = spinnerDef().color, _v$6 = spinnerDef().frames;
                          _v$5 !== _p$.e && (_p$.e = setProp(_el$19, "color", _v$5, _p$.e));
                          _v$6 !== _p$.t && (_p$.t = setProp(_el$19, "frames", _v$6, _p$.t));
                          return _p$;
                        }, {
                          e: void 0,
                          t: void 0
                        });
                        return _el$19;
                      }
                    }));
                    insert(_el$17, createComponent2(PromptInterruptStatus, {
                      get armed() {
                        return store.interrupt > 0;
                      },
                      get animations() {
                        return animationsEnabled();
                      },
                      get text() {
                        return theme.text.base;
                      },
                      get subdued() {
                        return theme.text.muted;
                      },
                      get warning() {
                        return theme.text.feedback.warning.base;
                      },
                      get flash() {
                        return theme.decrease(theme.text.feedback.warning.base, 2);
                      }
                    }), null);
                    return _el$17;
                  }
                }), createComponent2(Match, {
                  get when() {
                    return move.progress();
                  },
                  children: (progress) => (() => {
                    var _el$30 = createElement("box");
                    setProp(_el$30, "paddingLeft", 3);
                    setProp(_el$30, "height", 1);
                    setProp(_el$30, "minHeight", 0);
                    setProp(_el$30, "flexShrink", 1);
                    insert(_el$30, createComponent2(Spinner, {
                      get color() {
                        return theme.hue.accent[500];
                      },
                      get children() {
                        return [memo2(() => progress()), (() => {
                          var _el$31 = createElement("span");
                          insert(_el$31, () => ".".repeat(move.creatingDots()));
                          effect((_$p) => setProp(_el$31, "style", {
                            fg: theme.text.muted
                          }, _$p));
                          return _el$31;
                        })()];
                      }
                    }));
                    return _el$30;
                  })()
                }), createComponent2(Match, {
                  get when() {
                    return move.pendingNew();
                  },
                  get children() {
                    var _el$20 = createElement("box"), _el$21 = createElement("text");
                    insertNode(_el$20, _el$21);
                    setProp(_el$20, "paddingLeft", 3);
                    setProp(_el$20, "height", 1);
                    setProp(_el$20, "minHeight", 0);
                    setProp(_el$20, "flexShrink", 1);
                    insertNode(_el$21, createTextNode(`(new worktree)`));
                    setProp(_el$21, "wrapMode", "none");
                    setProp(_el$21, "truncate", true);
                    effect((_$p) => setProp(_el$21, "fg", theme.hue.accent[500], _$p));
                    return _el$20;
                  }
                }), createComponent2(Match, {
                  when: true,
                  get children() {
                    return createComponent2(Show, {
                      get when() {
                        return locationLabelDisplay();
                      },
                      get fallback() {
                        return createElement("text");
                      },
                      children: (location) => (() => {
                        var _el$33 = createElement("text");
                        setProp(_el$33, "id", "prompt.footer.location");
                        setProp(_el$33, "wrapMode", "none");
                        setProp(_el$33, "truncate", true);
                        setProp(_el$33, "flexGrow", 1);
                        setProp(_el$33, "flexShrink", 1);
                        insert(_el$33, location);
                        effect((_p$) => {
                          var _v$28 = locationActions.hovered() ? theme.text.base : theme.text.muted, _v$29 = locationActions.onMouseOver, _v$30 = locationActions.onMouseOut, _v$31 = locationActions.onMouseUp;
                          _v$28 !== _p$.e && (_p$.e = setProp(_el$33, "fg", _v$28, _p$.e));
                          _v$29 !== _p$.t && (_p$.t = setProp(_el$33, "onMouseOver", _v$29, _p$.t));
                          _v$30 !== _p$.a && (_p$.a = setProp(_el$33, "onMouseOut", _v$30, _p$.a));
                          _v$31 !== _p$.o && (_p$.o = setProp(_el$33, "onMouseUp", _v$31, _p$.o));
                          return _p$;
                        }, {
                          e: void 0,
                          t: void 0,
                          a: void 0,
                          o: void 0
                        });
                        return _el$33;
                      })()
                    });
                  }
                })];
              }
            }));
            return _el$16;
          }
        }), createComponent2(Slot, {
          path: "prompt.footer.file",
          get input() {
            return footerInput();
          },
          get children() {
            return createComponent2(Show, {
              get when() {
                return memo2(() => editorContextLabelState() !== "none")() ? editorFileLabelDisplay() : void 0;
              },
              children: (file) => (() => {
                var _el$34 = createElement("text");
                setProp(_el$34, "wrapMode", "none");
                setProp(_el$34, "truncate", true);
                setProp(_el$34, "flexShrink", 1);
                insert(_el$34, file);
                effect((_$p) => setProp(_el$34, "fg", editorContextLabelState() === "pending" ? theme.hue.accent[500] : theme.text.muted, _$p));
                return _el$34;
              })()
            });
          }
        })];
      }
    }));
    effect((_p$) => {
      var _v$7 = props.visible !== false, _v$8 = borderHighlight(), _v$9 = {
        ...SplitBorder.customBorderChars,
        bottomLeft: "╹"
      }, _v$0 = dimensions().width < 44 ? 1 : 2, _v$1 = dimensions().width < 44 ? 1 : 2, _v$10 = promptBg(), _v$11 = placeholderText(), _v$12 = theme.text.muted, _v$13 = muted() ? theme.text.muted : theme.text.base, _v$14 = muted() ? theme.text.muted : theme.text.base, _v$15 = maxHeight(), _v$16 = cursorStyle(), _v$17 = disabled() ? theme.background.raised.base : theme.text.base, _v$18 = syntax(), _v$19 = borderHighlight(), _v$20 = {
        ...EmptyBorder,
        vertical: promptBg().a !== 0 ? "╹" : " "
      }, _v$21 = promptBg(), _v$22 = promptBg().a !== 0 ? {
        ...EmptyBorder,
        horizontal: "▀"
      } : {
        ...EmptyBorder,
        horizontal: " "
      };
      _v$7 !== _p$.e && (_p$.e = setProp(_el$5, "visible", _v$7, _p$.e));
      _v$8 !== _p$.t && (_p$.t = setProp(_el$6, "borderColor", _v$8, _p$.t));
      _v$9 !== _p$.a && (_p$.a = setProp(_el$6, "customBorderChars", _v$9, _p$.a));
      _v$0 !== _p$.o && (_p$.o = setProp(_el$7, "paddingLeft", _v$0, _p$.o));
      _v$1 !== _p$.i && (_p$.i = setProp(_el$7, "paddingRight", _v$1, _p$.i));
      _v$10 !== _p$.n && (_p$.n = setProp(_el$7, "backgroundColor", _v$10, _p$.n));
      _v$11 !== _p$.s && (_p$.s = setProp(_el$11, "placeholder", _v$11, _p$.s));
      _v$12 !== _p$.h && (_p$.h = setProp(_el$11, "placeholderColor", _v$12, _p$.h));
      _v$13 !== _p$.r && (_p$.r = setProp(_el$11, "textColor", _v$13, _p$.r));
      _v$14 !== _p$.d && (_p$.d = setProp(_el$11, "focusedTextColor", _v$14, _p$.d));
      _v$15 !== _p$.l && (_p$.l = setProp(_el$11, "maxHeight", _v$15, _p$.l));
      _v$16 !== _p$.u && (_p$.u = setProp(_el$11, "cursorStyle", _v$16, _p$.u));
      _v$17 !== _p$.c && (_p$.c = setProp(_el$11, "cursorColor", _v$17, _p$.c));
      _v$18 !== _p$.w && (_p$.w = setProp(_el$11, "syntaxStyle", _v$18, _p$.w));
      _v$19 !== _p$.m && (_p$.m = setProp(_el$13, "borderColor", _v$19, _p$.m));
      _v$20 !== _p$.f && (_p$.f = setProp(_el$13, "customBorderChars", _v$20, _p$.f));
      _v$21 !== _p$.y && (_p$.y = setProp(_el$14, "borderColor", _v$21, _p$.y));
      _v$22 !== _p$.g && (_p$.g = setProp(_el$14, "customBorderChars", _v$22, _p$.g));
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
      y: void 0,
      g: void 0
    });
    return _el$5;
  })(), createComponent2(Autocomplete, {
    get sessionID() {
      return props.sessionID;
    },
    argumentAutocomplete: (command) => command.id === "session.cd" ? "directory" : void 0,
    directoryOptions: (query) => {
      if (query !== "") return [];
      const projectID = (props.sessionID ? data.session.get(props.sessionID)?.projectID : void 0) ?? data.location.info()?.project.id;
      if (!projectID) return [];
      return directoryRecents.list(projectID).map((item) => {
        const value = directoryRecentValue(item.directory, paths.home);
        return {
          display: value,
          value,
          description: "recent",
          isDirectory: true,
          path: value,
          absolute: item.directory,
          destructive: {
            id: item.directory,
            confirm: "Press ctrl+d to confirm",
            run: () => directoryRecents.remove(projectID, item.directory)
          }
        };
      });
    },
    ref: (r) => {
      setAuto(() => r);
    },
    anchor: () => anchor,
    input: () => input,
    setPrompt: (cb) => {
      setStore("prompt", produce(cb));
    },
    setExtmark: (part, extmarkId) => {
      setStore("extmarkToPart", (map) => {
        const newMap = new Map(map);
        newMap.set(extmarkId, part);
        return newMap;
      });
    },
    get value() {
      return store.prompt.text;
    },
    fileStyleId,
    agentStyleId,
    skillStyleId,
    hasSkill: (id) => store.prompt.skills?.some((skill) => skill.id === id) ?? false,
    promptPartTypeId: () => promptPartTypeId
  })];
}

export { Prompt, PromptInterruptStatus };
