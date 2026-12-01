import { useRenderer, useTerminalDimensions, createComponent as createComponent2, createElement, insertNode, setProp, insert, use, effect, createTextNode, memo as memo2 } from '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createMemo, createEffect, createSignal, on, onCleanup, Show, For, Switch, Match, batch, Index } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import path__default from 'node:path';
import { EOL, tmpdir } from 'node:os';
import { mkdir, writeFile } from 'node:fs/promises';
import { useRouteData, useRoute } from '../../context/route.mjs';
import { createStore, reconcile } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/store/dist/store.mjs';
import { useData } from '../../context/data.mjs';
import { SplitBorder } from '../../ui/border.mjs';
import { useSessionLinks } from '../../ui/session-link.mjs';
import { useTuiPaths, useTuiTerminalEnvironment } from '../../context/runtime.mjs';
import { Spinner } from '../../component/spinner.mjs';
import { PatchDiff } from '../../component/patch-diff.mjs';
import { useTheme, useThemes } from '../../context/theme.mjs';
import '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { Prompt } from '../../component/prompt/index.mjs';
import { mediaHashFromUri } from '../../../../client/src/promise/media.mjs';
import { useLocal } from '../../context/local.mjs';
import { time, datetime, titlecase, truncateWidth, number, truncate } from '../../util/locale.mjs';
import { FilePath } from '../../ui/file-path.mjs';
import { toolDisplayContent, toolDisplayMetadata, finiteNumber, executeCallSummary, primitiveInputSummary, canonicalToolName, executeCalls } from '../../util/tool-display.mjs';
import { DialogExecute } from './dialog-execute.mjs';
import { RetryProvider } from '../../component/retry-provider.mjs';
import { useClient } from '../../context/client.mjs';
import { useEditorContext } from '../../context/editor.mjs';
import { useDialog } from '../../ui/dialog.mjs';
import { clickedLink } from '../../ui/link.mjs';
import { DialogSelect } from '../../ui/dialog-select.mjs';
import { DialogSessionRename } from '../../component/dialog-session-rename.mjs';
import { TodoItem } from '../../component/todo-item.mjs';
import { DialogImagePreview } from '../../component/dialog-image-preview.mjs';
import { createMediaSource } from '../../component/media-source.mjs';
import { statusLabel } from '../../component/dialog-workspace-file-changes.mjs';
import { DialogMessage } from './dialog-message.mjs';
import { DialogFork } from './dialog-fork.mjs';
import { DialogTimeline } from './dialog-timeline.mjs';
import { DialogGoUpsell } from '../../component/dialog-go-upsell.mjs';
import { useUsageAlerts, useLimitNotice, UsageLimitNotice } from '../../component/usage.mjs';
import { useStorage } from '../../context/storage.mjs';
import { Composer } from './composer/index.mjs';
import { busyTab, busyCounts } from './composer/tabs.mjs';
import { filetype } from '../../util/filetype.mjs';
import parsers from '../../parsers-config.mjs';
import { errorMessage } from '../../util/error.mjs';
import { useToast } from '../../ui/toast.mjs';
import stripAnsi from '../../../../../node_modules/.bun/strip-ansi@7.1.2/node_modules/strip-ansi/index.mjs';
import { usePromptRef } from '../../context/prompt.mjs';
import { usePromptRestore } from '../../prompt/restore.mjs';
import { appendToSessionPrompt } from '../../component/prompt/draft-stash.mjs';
import { deduplicateVisibleImages } from '../../prompt/attachment.mjs';
import { useEpilogue } from '../../context/epilogue.mjs';
import { normalizePath } from '../../util/path.mjs';
import { PermissionPrompt } from './permission.mjs';
import { FormPrompt } from './form.mjs';
import { DialogExportOptions } from '../../ui/dialog-export-options.mjs';
import { DialogExportResult } from '../../ui/dialog-export-result.mjs';
import { useConfig, useSessionFindExperiment, useNewDesigns } from '../../config/index.mjs';
import { useClipboard } from '../../context/clipboard.mjs';
import { nextThinkingMode } from '../../context/thinking.mjs';
import { getScrollAcceleration } from '../../util/scroll.mjs';
import { collapseShellOutput, collapseToolOutput } from '../../util/collapse-tool-output.mjs';
import { Keymap } from '../../context/keymap.mjs';
import { usePathFormatter } from '../../context/path-format.mjs';
import { useLocation } from '../../context/location.mjs';
import { Slot } from '../../plugin/render.mjs';
import { usePlugin } from '../../plugin/context.mjs';
import { createSessionRows, sessionRowID, completeGroupBoundary, messageBoundaryIDs, cacheReuseDrop, resolvePart } from './rows.mjs';
import { switchLabel } from '../../util/model.mjs';
import { messageNavigationSlack, findMessageBoundary } from './message-navigation.mjs';
import { stringWidth } from '../../util/string-width.node.mjs';
import { useArgs } from '../../context/args.mjs';
import { withTimestampedFallback } from '../../../../util/src/session-title-fallback.mjs';
import { legacy, duration as duration$1, tokensPerSecond } from '../../../../util/src/session-turn.mjs';
import { tail } from '../../../../util/src/text-boundary.mjs';
import { useSessionTabs } from '../../context/session-tabs.mjs';
import { createSingleFlight } from '../../util/single-flight.mjs';
import { createDelayedPresence } from '../../util/delayed-presence.mjs';
import { SessionLocationMissing } from './location-missing.mjs';
import { isRecord } from '../../util/record.mjs';
import { parseTodos } from '../../util/todo.mjs';
import { createHistoryPrepend } from './history.mjs';
import { context, use as use$1 } from './render-context.mjs';
import { TextPart, ReasoningPart, INLINE_TOOL_ICON_WIDTH, InlineToolRow, toolDisplay } from './message-parts.mjs';
import { defaultVerbosity } from './grouping/session.mjs';
import { SessionGroupView } from './group-view.mjs';
import { useEntryAnchor } from './anchor-view.mjs';
import { groupID, createTimelineAnchors, containsAnchor } from './anchors.mjs';
import { rowsBefore, rowsAfter, rowWeight } from './mount-budget.mjs';
import { findPattern, sameFindMatch, findMatches, findParts } from './find.mjs';
import { FindBar, FindText, useFindHighlight } from './find-view.mjs';
import { TextAttributes2 } from '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';
import { SPINNER_FRAMES } from '../../component/spinner-frames.mjs';
import { addDefaultParsers2 } from '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';
import { duration } from '../../../../util/src/duration.mjs';

addDefaultParsers2(parsers.parsers);
const NAVIGATION_SLACK_ID = "session-navigation-slack";
const BACKGROUND_TOOL_HINT_DELAY = 3e3;
const TRANSCRIPT_TAIL_ROWS = 40;
const TRANSCRIPT_BACKFILL_CHUNK = 60;
function Session(props) {
  const epilogue = useEpilogue();
  const clipboard = useClipboard();
  const paths = useTuiPaths();
  const writeExport = async (file, content) => {
    await mkdir(path__default.dirname(file), {
      recursive: true
    });
    await writeFile(file, content);
  };
  const route = useRouteData();
  const sessionID = route.sessionID;
  const {
    navigate
  } = useRoute();
  const data = useData();
  const local = useLocal();
  const args = useArgs();
  const configState = useConfig();
  const config = configState.data;
  const theme = useTheme();
  const promptRef = usePromptRef();
  const session = createMemo(() => data.session.get(route.sessionID));
  const messages = () => data.session.message.list(route.sessionID);
  const messageIndexes = createMemo(() => new Map(messages().map((message, index) => [message.id, index])));
  const legacy$1 = createMemo(() => legacy(messages()));
  const messagesBeforeRevert = () => {
    const messageID = session()?.revert?.messageID;
    if (!messageID) return messages();
    const index = messages().findIndex((message) => message.id === messageID);
    return index === -1 ? messages() : messages().slice(0, index);
  };
  const messagesFromRevert = () => {
    const messageID = session()?.revert?.messageID;
    if (!messageID) return [];
    const index = messages().findIndex((message) => message.id === messageID);
    return index === -1 ? [] : messages().slice(index);
  };
  const currentLocation = useLocation();
  const location = createMemo(() => session()?.location ?? currentLocation.ref);
  createEffect(() => currentLocation.set(location()));
  createEffect(() => {
    const title = truncate(session()?.title ?? "", 50);
    epilogue.session({
      title,
      sessionID: session()?.id
    });
  });
  onCleanup(() => epilogue.session());
  const descendantSessionIDs = createMemo(() => {
    if (session()?.parentID) return [];
    return data.session.family(route.sessionID).filter((id) => id !== route.sessionID);
  });
  const permissions = createMemo(() => {
    return [route.sessionID, ...descendantSessionIDs()].flatMap((sessionID2) => data.session.permission.list(sessionID2) ?? []);
  });
  const promptedPermissions = createMemo(() => local.permission.mode === "autoaccept" ? [] : permissions());
  const promptedPermission = createMemo((previous) => {
    const requests = promptedPermissions();
    return requests.find((request) => request.id === previous?.id) ?? requests[0];
  });
  const forms = createMemo(() => {
    const global = data.session.form.list("global", location()) ?? [];
    if (session()?.parentID) return global;
    return [route.sessionID, ...descendantSessionIDs()].flatMap((sessionID2) => data.session.form.list(sessionID2) ?? []).concat(global);
  });
  const pendingUsers = createMemo(() => data.session.pending.list(route.sessionID).flatMap((item) => item.type === "user" ? [item] : []));
  const pendingDeliveries = createMemo(() => new Map(pendingUsers().map((item) => [item.id, item.delivery])));
  const queuedPrompts = createMemo(() => pendingUsers().flatMap((item) => item.delivery === "queue" ? [{
    id: item.id,
    text: item.payload.text,
    payload: item.payload
  }] : []));
  const openingTab = () => busyTab(busyCounts({
    data,
    sessionID: route.sessionID,
    location: location()
  }));
  const [composer, setComposer] = createStore({
    open: false,
    tab: void 0
  });
  const composerVisible = createMemo(() => promptedPermissions().length === 0 && (composer.open || !!session()?.parentID && forms().length === 0));
  props.onTerminalPicker?.(() => setComposer({
    open: true,
    tab: "terminals"
  }));
  onCleanup(() => props.onTerminalPicker?.(void 0));
  createEffect(() => {
    if (props.promptMuted && composer.open) setComposer("open", false);
  });
  const disabled = createMemo(() => promptedPermissions().length > 0 || forms().length > 0);
  const renderer = useRenderer();
  const dimensions = useTerminalDimensions();
  const thinkingMode = createMemo(() => config.session?.thinking ?? "hide");
  const showScrollbar = createMemo(() => config.session?.scrollbar ?? false);
  const markdownMode = createMemo(() => config.session?.markdown ?? "rendered");
  const diffWrapMode = createMemo(() => config.diffs?.wrap ?? "word");
  const groupExploration = createMemo(() => config.session?.grouping !== "none");
  const verbosity = createMemo(() => config.session?.verbosity ?? defaultVerbosity);
  const groupExpanded = (groupID2, kind) => sessionTabs.groupExpanded(sessionID, groupID2) ?? (verbosity() === "high" && (kind === "exploration" || kind === "instructions"));
  const groupedKind = (kind) => kind === "reasoning" ? thinkingMode() === "hide" : kind === "exploration" ? groupExploration() : true;
  Keymap.createLayer(() => ({
    priority: 10,
    enabled: () => props.sidebarVisible && dimensions().width - props.verticalTabsWidth <= 120 && !disabled(),
    commands: [{
      bind: "escape,ctrl+c",
      title: "Close sidebar",
      group: "Session",
      run: props.onToggleSidebar
    }]
  }));
  const contentWidth = createMemo(() => (props.width ?? dimensions().width - props.verticalTabsWidth) - 4);
  const models = createMemo(() => data.location.model.list(location()) ?? []);
  const scrollAcceleration = createMemo(() => getScrollAcceleration(config));
  const toast = useToast();
  const restorePrompt = usePromptRestore();
  const client = useClient();
  const autoApproved = /* @__PURE__ */ new Set();
  createEffect(() => {
    if (local.permission.mode !== "autoaccept") return;
    permissions().forEach((request) => {
      if (autoApproved.has(request.id)) return;
      autoApproved.add(request.id);
      void data.session.permission.reply({
        sessionID: request.sessionID,
        decision: "once",
        requestID: request.id
      }).catch((error) => {
        autoApproved.delete(request.id);
        toast.error(error);
      });
    });
  });
  const editor = useEditorContext();
  const [rowsSynced, setRowsSynced] = createSignal(false);
  const rows = createSessionRows(
    () => route.sessionID,
    (id) => {
      if (id === sessionID) setRowsSynced(true);
    },
    // A scroll-triggered history load joins this boundary load instead of publishing its own page.
    () => pinAbove()
  );
  const boundaries = createMemo(() => messageBoundaryIDs(rows, messages()));
  const anchors = createTimelineAnchors();
  const [navigationMessage, setNavigationMessage] = createSignal();
  const [navigationSlack, setNavigationSlack] = createSignal(0);
  const [firstJump, setFirstJump] = createSignal();
  const [synced, setSynced] = createSignal(false);
  const sessionTabs = useSessionTabs();
  const [awayFromBottom, setAwayFromBottom] = createSignal(false);
  const [latestHovered, setLatestHovered] = createSignal(false);
  let ensureAllRowsPending;
  createEffect(() => {
    if (!awayFromBottom()) setLatestHovered(false);
  });
  const clearMessageNavigation = () => {
    ensureAllRowsPending?.splice(0);
    prependHistory.cancel();
    firstJump()?.();
    setFirstJump(void 0);
    setNavigationSlack(0);
    setNavigationMessage(void 0);
  };
  createEffect(on(() => [dimensions().width, dimensions().height, props.verticalTabsWidth], (_, previous) => {
    if (!previous) return;
    clearMessageNavigation();
    if (scroll && !scroll.isDestroyed) updateAwayFromBottom();
  }));
  createEffect(on([descendantSessionIDs, () => client.connection.status()], ([sessionIDs, status]) => {
    if (status !== "connected") return;
    void Promise.allSettled(sessionIDs.flatMap((sessionID2) => [data.session.permission.sync(sessionID2), data.session.form.sync(sessionID2)]));
  }));
  createEffect(() => {
    if (client.connection.status() !== "connected") return;
    setSynced(false);
    const sessionID2 = route.sessionID;
    void (async () => {
      await Promise.all([data.session.sync(sessionID2, {
        children: true
      }), data.session.permission.sync(sessionID2).catch(() => void 0), data.session.form.sync(sessionID2).catch(() => void 0)]);
      const info = data.session.get(sessionID2);
      if (!info) {
        toast.show({
          message: `Session not found: ${sessionID2}`,
          variant: "error",
          duration: 5e3
        });
        sessionTabs.enabled() ? sessionTabs.close(sessionID2) : navigate({
          type: "home"
        });
        return;
      }
      editor.reconnect(info.location.directory);
      void data.job.sync(data.session.root(sessionID2)).catch(() => void 0);
      setSynced(true);
    })().catch((error) => {
      if (route.sessionID !== sessionID2) return;
      toast.show({
        message: errorMessage(error),
        variant: "error",
        duration: 5e3
      });
      sessionTabs.enabled() ? sessionTabs.close(sessionID2) : navigate({
        type: "home"
      });
    });
  });
  let seeded = false;
  let sent = false;
  let restored = false;
  let scroll;
  createEffect(() => {
    if (restored || !synced() || !rowsSynced() || !scroll || scroll.isDestroyed) return;
    restored = true;
    if (!isAwayFromBottom()) restoreScrollPosition();
  });
  let awayTimer;
  onCleanup(() => {
    if (awayTimer) clearTimeout(awayTimer);
    props.scrollRef?.(void 0);
    prependHistory.cancel();
    firstJump()?.();
    if (!scroll || scroll.isDestroyed) return;
    scroll.verticalScrollBar.off("change", updateAwayFromBottom);
    scroll.content.off("resize", contentResized);
    saveScrollAnchor(true);
  });
  const [prompt, setPrompt] = createSignal();
  const bind = (r) => {
    setPrompt(r);
    promptRef.set(r);
    if (seeded || !route.prompt || !r) return;
    seeded = true;
    r.set(route.prompt);
  };
  const afterLayout = (continuation) => {
    if (!scroll || scroll.isDestroyed) return;
    scroll.afterLayout(() => {
      if (!scroll.isDestroyed) continuation();
    });
  };
  const pinAbove = () => {
    if (!scroll || scroll.isDestroyed) return;
    if (scroll.stickyScroll && scroll.scrollTop >= scroll.scrollHeight - scroll.viewport.height) return;
    const node = scroll.getChildren().find((node2) => node2.height > 0 && node2.y + node2.height > scroll.viewport.y);
    if (node) afterLayout(scroll.anchor(node));
  };
  const [hiddenRows, setHiddenRows] = createSignal();
  const [visibleRowsEnd, setVisibleRowsEnd] = createSignal();
  const weights = createMemo(() => rows.map((row) => rowWeight(row, {
    expanded: groupExpanded,
    grouped: groupedKind
  })));
  const hidden = createMemo(() => Math.min(hiddenRows() ?? Infinity, rowsBefore(weights(), rows.length, TRANSCRIPT_TAIL_ROWS)));
  const visibleEnd = createMemo(() => Math.max(hidden(), Math.min(visibleRowsEnd() ?? rows.length, rows.length)));
  const visibleRows = createMemo(() => rows.slice(hidden(), visibleEnd()));
  const prependHistory = createHistoryPrepend({
    sessionID: () => route.sessionID,
    more: (id) => data.session.message.more(id),
    loadMore: async (id) => {
      const beforePublish = () => {
        if (route.sessionID === id) pinAbove();
      };
      await data.session.message.loadMore(id, {
        beforePublish
      });
      await completeGroupBoundary({
        rows,
        messages: () => data.session.message.list(id).length,
        more: () => data.session.message.more(id),
        loadMore: () => data.session.message.loadMore(id, {
          beforePublish
        }),
        active: () => route.sessionID === id
      });
    },
    afterLayout,
    active: (id) => route.sessionID === id && Boolean(scroll && !scroll.isDestroyed),
    scrollBy: (amount) => {
      scroll.scrollBy(amount);
      updateAwayFromBottom();
    }
  });
  let revealingOlderRows = false;
  const revealOlderRows = (scrollBy = 0) => {
    const current = hidden();
    if (revealingOlderRows || !scroll || scroll.isDestroyed || scroll.scrollTop > scroll.viewport.height) return false;
    if (current === 0) return prependHistory(scrollBy);
    revealingOlderRows = true;
    scroll.stickyScroll = false;
    pinAbove();
    setHiddenRows(rowsBefore(weights(), current, TRANSCRIPT_BACKFILL_CHUNK));
    afterLayout(() => {
      scroll.scrollBy(scrollBy);
      scroll.stickyScroll = !navigationMessage();
      revealingOlderRows = false;
    });
    return true;
  };
  let revealingNewerRows = false;
  const revealNewerRows = (scrollBy = 0) => {
    const current = visibleEnd();
    if (revealingNewerRows || current === rows.length || !scroll || scroll.isDestroyed || scroll.scrollTop + scroll.viewport.height < scroll.scrollHeight - scroll.viewport.height) return false;
    revealingNewerRows = true;
    const next = rowsAfter(weights(), current, TRANSCRIPT_BACKFILL_CHUNK);
    setVisibleRowsEnd(next === rows.length ? void 0 : next);
    afterLayout(() => {
      revealingNewerRows = false;
      scroll.scrollBy(scrollBy);
      updateAwayFromBottom();
    });
    return true;
  };
  const ensureAllRows = (continuation) => {
    if (firstJump()) clearMessageNavigation();
    if (!ensureAllRowsPending && hidden() === 0 && visibleEnd() === rows.length) return continuation();
    if (ensureAllRowsPending) {
      ensureAllRowsPending.push(continuation);
      return;
    }
    const pending = [continuation];
    ensureAllRowsPending = pending;
    setHiddenRows(0);
    setVisibleRowsEnd(void 0);
    afterLayout(() => {
      if (ensureAllRowsPending === pending) ensureAllRowsPending = void 0;
      pending.forEach((continuation2) => continuation2());
      updateAwayFromBottom();
    });
  };
  function isAwayFromBottom() {
    if (revealingOlderRows || revealingNewerRows || ensureAllRowsPending || navigationMessage() || navigationSlack() || firstJump()) return true;
    if (visibleEnd() < rows.length) return true;
    return scroll.scrollTop < Math.max(0, scroll.scrollHeight - scroll.viewport.height);
  }
  function contentResized() {
    if (awayFromBottom()) updateAwayFromBottom();
  }
  function updateAwayFromBottom() {
    const preserveWindow = revealingOlderRows || revealingNewerRows || !!ensureAllRowsPending || !!firstJump();
    if (isAwayFromBottom()) setHiddenRows((current) => current ?? hidden());
    if (awayTimer) clearTimeout(awayTimer);
    awayTimer = setTimeout(() => {
      awayTimer = void 0;
      if (!scroll || scroll.isDestroyed) return;
      const away = preserveWindow || isAwayFromBottom();
      setAwayFromBottom(away);
      if (!away) {
        if (!renderer.getSelection()) setHiddenRows(void 0);
        scroll.stickyScroll = true;
      }
      saveScrollAnchor();
    });
  }
  function saveScrollAnchor(unmounting = false) {
    if (!restored) return;
    const mounted = anchors.list();
    if (unmounting && !mounted.length) return;
    if (!isAwayFromBottom()) {
      sessionTabs.setScrollAnchor(sessionID, void 0);
      return;
    }
    let first;
    let anchor;
    for (const child of mounted) {
      const item = {
        target: child.target,
        screenY: child.node.y - scroll.viewport.y
      };
      first ??= item;
      const inset = item.target.type === "group" || data.session.message.get(sessionID, item.target.ref.messageID)?.type === "assistant" ? 1 : 0;
      if (item.screenY <= inset && (!anchor || item.screenY > anchor.screenY)) anchor = item;
    }
    anchor ??= first;
    if (anchor) sessionTabs.setScrollAnchor(sessionID, anchor);
    else sessionTabs.setScrollAnchor(sessionID, void 0);
  }
  function restoreScrollPosition() {
    const anchor = sessionTabs.scrollAnchor(sessionID);
    const index = anchor ? rows.findIndex((row) => containsAnchor(row, anchor.target)) : -1;
    if (!anchor || index === -1) {
      scroll.scrollTo(scroll.scrollHeight);
      setAwayFromBottom(false);
      return;
    }
    setHiddenRows(rowsBefore(weights(), index, TRANSCRIPT_BACKFILL_CHUNK));
    const end = rowsAfter(weights(), index, TRANSCRIPT_BACKFILL_CHUNK);
    setVisibleRowsEnd(end === rows.length ? void 0 : end);
    scroll.stickyScroll = false;
    const restore = () => afterLayout(() => {
      const boundary = anchors.get(anchor.target);
      if (!boundary) {
        sessionTabs.setScrollAnchor(sessionID, void 0);
        scroll.stickyScroll = true;
        scroll.scrollTo(scroll.scrollHeight);
        setAwayFromBottom(false);
        return;
      }
      const contentY = scroll.scrollTop + boundary.node.y - scroll.viewport.y;
      const target = contentY - anchor.screenY;
      const maximum = Math.max(0, scroll.scrollHeight - scroll.viewport.height);
      if (target > maximum && visibleEnd() < rows.length) {
        const next = rowsAfter(weights(), visibleEnd(), TRANSCRIPT_BACKFILL_CHUNK);
        setVisibleRowsEnd(next === rows.length ? void 0 : next);
        restore();
        return;
      }
      if (target > maximum) {
        setNavigationSlack(messageNavigationSlack({
          top: target,
          viewportHeight: scroll.viewport.height,
          scrollHeight: scroll.scrollHeight,
          currentSlack: scroll.getRenderable(NAVIGATION_SLACK_ID)?.height ?? 0
        }));
        restore();
        return;
      }
      scroll.scrollTo(target);
      updateAwayFromBottom();
    });
    restore();
  }
  createEffect(() => {
    const current = prompt();
    if (sent || !current || !synced() || !local.model.ready || !local.model.catalogReady) return;
    if (!local.agent.current() || !local.model.current()) return;
    if (!args.prompt || route.prompt?.text !== args.prompt || current.current.text !== args.prompt) return;
    sent = true;
    current.submit();
  });
  const dialog = useDialog();
  const storage = useStorage();
  const [goUpsell, updateGoUpsell] = storage.store("go-upsell", {
    initial: {}
  });
  const [goUpsellMemory, updateGoUpsellMemory] = storage.memory("go-upsell", {
    initial: {}
  });
  const handledLimits = /* @__PURE__ */ new Set();
  useUsageAlerts(() => route.sessionID);
  let sessionDisposed = false;
  onCleanup(() => {
    sessionDisposed = true;
  });
  onCleanup(data.on("session.step.failed", async (event) => {
    const type = event.data.error.type;
    if (event.data.sessionID !== route.sessionID) return;
    if (type !== "provider.free-limit" && type !== "provider.go-limit") return;
    if (handledLimits.has(event.data.assistantMessageID)) return;
    handledLimits.add(event.data.assistantMessageID);
    const empty = (ref) => !!ref && !ref.current.text.trim() && !ref.current.files?.length && !ref.current.agents?.length && !ref.current.skills?.length && !ref.current.pasted.length;
    if (!empty(prompt())) return;
    const list = messages();
    const end = list.findIndex((item) => item.id === event.data.assistantMessageID);
    let recalled;
    for (let i = end - 1; i >= 0 && !recalled; i--) {
      const item = list[i];
      if (!item || item.type === "shell" || item.type === "idle") break;
      if (item.type === "user" && !data.session.input.has(route.sessionID, item.id)) recalled = item;
    }
    const restored2 = recalled ? await restorePrompt(recalled).catch((error) => {
      toast.show({
        message: errorMessage(error),
        variant: "error",
        duration: 5e3
      });
      return null;
    }) : void 0;
    if (restored2 === null || sessionDisposed || route.sessionID !== event.data.sessionID) return;
    const current = prompt();
    if (!empty(current) || current.mode !== "normal") return;
    if (restored2) current.set(restored2);
    if (type === "provider.go-limit" || dialog.stack.length > 0) return;
    if (goUpsell.dontShow || goUpsellMemory.dontShow) return;
    const now = Date.now();
    const seen = Math.max(goUpsell.lastSeenAt ?? 0, goUpsellMemory.lastSeenAt ?? 0);
    if (seen > 0 && now - seen < 864e5) return;
    const expectedText = current.current.text;
    const expectedFiles = current.current.files?.length ?? 0;
    const expectedAgents = current.current.agents?.length ?? 0;
    const expectedSkills = current.current.skills?.length ?? 0;
    const expectedPasted = current.current.pasted.length;
    const hasRecalledPrompt = () => {
      const active = prompt();
      return Boolean(!sessionDisposed && route.sessionID === event.data.sessionID && active && active.current.text === expectedText && (active.current.files?.length ?? 0) === expectedFiles && (active.current.agents?.length ?? 0) === expectedAgents && (active.current.skills?.length ?? 0) === expectedSkills && active.current.pasted.length === expectedPasted);
    };
    const canOpen = () => Boolean(hasRecalledPrompt() && dialog.stack.length === 0 && !goUpsell.dontShow && !goUpsellMemory.dontShow);
    const previousSeen = goUpsellMemory.lastSeenAt;
    updateGoUpsellMemory((draft) => {
      draft.lastSeenAt = now;
    });
    let claimed = false;
    void updateGoUpsell((draft) => {
      if (draft.dontShow) {
        updateGoUpsellMemory((mem) => {
          mem.dontShow = true;
          mem.lastSeenAt = draft.lastSeenAt ?? previousSeen;
        });
        return;
      }
      if ((draft.lastSeenAt ?? 0) > 0 && now - (draft.lastSeenAt ?? 0) < 864e5) {
        updateGoUpsellMemory((mem) => {
          mem.lastSeenAt = draft.lastSeenAt;
        });
        return;
      }
      if (!canOpen()) {
        updateGoUpsellMemory((mem) => {
          mem.lastSeenAt = previousSeen;
        });
        return;
      }
      draft.lastSeenAt = now;
      claimed = true;
    }).catch(() => {
      claimed = true;
    }).then(() => {
      if (!claimed || !canOpen()) return;
      dialog.replace(() => createComponent2(DialogGoUpsell, {
        get reset() {
          return freeLimitReset(event.data.error.retryAfterMs, event.created);
        },
        canContinue: hasRecalledPrompt,
        onDontShowAgain: () => {
          updateGoUpsellMemory((draft) => {
            draft.dontShow = true;
          });
          void updateGoUpsell((draft) => {
            draft.dontShow = true;
          }).catch(() => void 0);
        },
        onSubscribe: () => {
          prompt()?.submit();
        }
      }));
    });
  }));
  const runPendingAction = createSingleFlight();
  const requestPending = async (action, inboxID, failureLabel) => {
    const request = action === "steer" ? client.api.session.inbox.update({
      sessionID,
      inboxID,
      delivery: "steer"
    }) : action === "queue" ? client.api.session.inbox.update({
      sessionID,
      inboxID,
      delivery: "queue"
    }) : client.api.session.inbox.cancel({
      sessionID,
      inboxID
    });
    const error = await request.then(() => void 0, (error2) => error2);
    if (!error) return true;
    const label = failureLabel ?? (action === "cancel" ? "delete" : action);
    toast.show({
      title: `Failed to ${label} pending prompt`,
      message: errorMessage(error),
      variant: "error"
    });
    return false;
  };
  const mutatePending = async (action, inboxID) => await runPendingAction(inboxID, () => requestPending(action, inboxID)) ?? false;
  const undoPending = (inboxID, message, failureLabel) => runPendingAction(inboxID, async () => {
    const restored2 = await restorePrompt(message);
    if (!await requestPending("cancel", inboxID, failureLabel)) return;
    return {
      composer: appendToSessionPrompt(sessionID, restored2, renderer.widthMethod)
    };
  });
  const openQueuedPrompts = () => dialog.replace(() => createComponent2(DialogSelect, {
    title: "Queued prompts",
    searchInTitle: true,
    titlePlaceholder: "Search queued prompts",
    get options() {
      return queuedPrompts().map((prompt2, index) => ({
        title: prompt2.text,
        value: prompt2.id,
        footer: `${index + 1} of ${queuedPrompts().length}`
      }));
    },
    onSelect: (option) => {
      void mutatePending("steer", option.value).then((steered) => {
        if (steered) dialog.clear();
      });
    },
    actions: [{
      command: "queued_prompt.delete",
      title: "delete",
      onTrigger: (option) => {
        const last = queuedPrompts().length === 1;
        void mutatePending("cancel", option.value).then((cancelled) => {
          if (cancelled && last) dialog.clear();
        });
      }
    }, {
      command: "queued_prompt.undo",
      title: "undo",
      onTrigger: (option) => {
        const target = prompt();
        const queued = queuedPrompts().find((item) => item.id === option.value);
        if (!target || !queued) return;
        if (target.mode === "shell" && target.current.text) {
          toast.show({
            message: "Leave shell mode before undoing a queued prompt",
            variant: "error"
          });
          return;
        }
        void undoPending(queued.id, queued.payload, "undo").then((undone) => {
          if (!undone || sessionDisposed) return;
          dialog.clear();
          undone.composer?.focus();
        }).catch((error) => toast.show({
          title: "Failed to undo pending prompt",
          message: errorMessage(error),
          variant: "error"
        }));
      }
    }],
    footerHints: [{
      title: "steer",
      label: "enter",
      group: "primary"
    }]
  }));
  const alignMessage = (messageID, top) => {
    scroll.stickyScroll = false;
    setNavigationMessage(messageID);
    updateAwayFromBottom();
    setNavigationSlack(messageNavigationSlack({
      top,
      viewportHeight: scroll.viewport.height,
      scrollHeight: scroll.scrollHeight,
      currentSlack: scroll.getRenderable(NAVIGATION_SLACK_ID)?.height ?? 0
    }));
    afterLayout(() => {
      if (navigationMessage() !== messageID) return;
      scroll.scrollTo(top);
    });
  };
  const scrollToMessage = (direction, dialog2, userOnly = false) => ensureAllRows(() => {
    const target = findMessageBoundary({
      direction,
      children: anchors.messagePositions(),
      messages: messages(),
      scrollTop: scroll.scrollTop,
      viewportY: scroll.viewport.y,
      currentID: navigationMessage(),
      userOnly
    });
    if (target) {
      jumpToMessage(target.id);
      dialog2.clear();
      return;
    }
    if (direction === "prev" && data.session.message.more(route.sessionID)) {
      prependHistory(0, () => scrollToMessage(direction, dialog2, userOnly));
      return;
    }
    dialog2.clear();
  });
  const jumpToMessage = (messageID) => ensureAllRows(() => {
    const child = anchors.forMessage(messageID);
    if (!child) return;
    const y = scroll.scrollTop + child.node.y - scroll.viewport.y;
    const message = data.session.message.get(route.sessionID, messageID);
    alignMessage(messageID, Math.max(0, y - (message?.type === "assistant" ? 1 : 0)));
  });
  const findEnabled = useSessionFindExperiment();
  const [findOpen, setFindOpen] = createSignal(false);
  const [findFocus, setFindFocus] = createSignal(0);
  const [findQuery, setFindQuery] = createSignal("");
  const [findSelected, setFindSelected] = createSignal();
  const findActivePattern = createMemo(() => findOpen() ? findPattern(findQuery()) : void 0, void 0, {
    equals: (previous, next) => previous?.source === next?.source
  });
  const [findShown, setFindShown] = createStore({});
  const findList = createMemo(() => {
    const pattern = findActivePattern();
    if (!pattern) return [];
    return findMatches(findParts(rows, (messageID) => data.session.message.get(route.sessionID, messageID)), pattern, (part) => {
      const shown = findShown[`${part.messageID}:${part.partID}`];
      return shown?.source === pattern.source && shown.text === part.text ? shown.count : void 0;
    });
  });
  const findIndex = createMemo(() => Math.max(0, findList().findIndex((match) => sameFindMatch(match, findSelected()))));
  const findCurrent = () => findList()[findIndex()];
  let findSeek;
  let findSpot;
  const revealFind = (match) => {
    findSeek = match;
    if (findActivePattern()) ensureAllRows(() => match && locateFind(match));
  };
  const locateFind = (match) => {
    if (findSeek !== match || !scroll || scroll.isDestroyed) return;
    const spot = findSpot;
    const row = spot && sameFindMatch(spot.match, match) && spot.pattern === findActivePattern() ? spot.row() : void 0;
    if (row !== void 0) {
      findSeek = void 0;
      centerFind(match.messageID, row);
      return;
    }
    const anchor = anchors.get({
      type: "part",
      ref: {
        messageID: match.messageID,
        partID: match.partID
      }
    });
    if (!anchor) return;
    const viewport = scroll.viewport;
    if (anchor.node.y + anchor.node.height > viewport.y && anchor.node.y < viewport.y + viewport.height) return;
    centerFind(match.messageID, anchor.node.y);
  };
  const centerFind = (messageID, y) => {
    const slack = scroll.getRenderable(NAVIGATION_SLACK_ID)?.height ?? 0;
    const top = scroll.scrollTop + y - scroll.viewport.y - Math.floor(scroll.viewport.height / 2);
    alignMessage(messageID, Math.max(0, Math.min(top, scroll.scrollHeight - slack - scroll.viewport.height)));
  };
  const searchFind = (value) => {
    const previous = findActivePattern();
    batch(() => {
      setFindQuery(value);
      if (findActivePattern() === previous) return;
      setFindSelected(void 0);
      revealFind(findCurrent());
    });
  };
  const moveFind = (delta) => {
    const list = findList();
    if (list.length === 0) return;
    const next = list[(findIndex() + delta + list.length) % list.length];
    batch(() => {
      setFindSelected(next);
      revealFind(next);
    });
  };
  createEffect(on(findCurrent, (match, previous) => {
    if (!sameFindMatch(match, previous) && !sameFindMatch(match, findSeek)) revealFind(match);
  }, {
    defer: true
  }));
  const closeFind = () => {
    findSeek = void 0;
    batch(() => {
      setFindOpen(false);
      setFindQuery("");
      setFindSelected(void 0);
      setFindShown(reconcile({}));
    });
  };
  createEffect(on(prompt, (ref) => {
    if (!ref && findOpen()) closeFind();
  }));
  function toBottom() {
    clearMessageNavigation();
    ensureAllRowsPending = void 0;
    if (awayTimer) clearTimeout(awayTimer);
    awayTimer = void 0;
    setAwayFromBottom(false);
    sessionTabs.setScrollAnchor(route.sessionID, void 0);
    setHiddenRows(void 0);
    setVisibleRowsEnd(void 0);
    setTimeout(() => {
      if (!scroll || scroll.isDestroyed) return;
      scroll.stickyScroll = true;
      scroll.scrollTo(scroll.scrollHeight);
    }, 50);
  }
  function moveTranscript(delta) {
    clearMessageNavigation();
    if (delta < 0 && revealOlderRows(delta)) {
      dialog.clear();
      return;
    }
    if (delta > 0 && revealNewerRows(delta)) {
      dialog.clear();
      return;
    }
    scroll.scrollBy(delta);
    updateAwayFromBottom();
    dialog.clear();
  }
  const globalCommands = [{
    id: "session.page.up",
    title: "Page up",
    group: "Session",
    palette: void 0,
    run: () => moveTranscript(-scroll.height / 2)
  }, {
    id: "session.page.down",
    title: "Page down",
    group: "Session",
    palette: void 0,
    run: () => moveTranscript(scroll.height / 2)
  }, {
    id: "session.line.up",
    title: "Line up",
    group: "Session",
    palette: void 0,
    run: () => moveTranscript(-1)
  }, {
    id: "session.line.down",
    title: "Line down",
    group: "Session",
    palette: void 0,
    run: () => moveTranscript(1)
  }, {
    id: "session.half.page.up",
    title: "Half page up",
    group: "Session",
    palette: void 0,
    run: () => moveTranscript(-scroll.height / 4)
  }, {
    id: "session.half.page.down",
    title: "Half page down",
    group: "Session",
    palette: void 0,
    run: () => moveTranscript(scroll.height / 4)
  }];
  const baseAndUnfocusedCommands = [{
    id: "session.first",
    title: "First message",
    group: "Session",
    palette: void 0,
    run: () => {
      if (firstJump()) return;
      clearMessageNavigation();
      const request = new AbortController();
      const cancel = () => request.abort();
      setFirstJump(() => cancel);
      const start = () => {
        if (firstJump() !== cancel || scroll.isDestroyed) return;
        if (revealingOlderRows || revealingNewerRows || ensureAllRowsPending) return afterLayout(start);
        const previous = {
          start: hiddenRows(),
          end: visibleRowsEnd()
        };
        const restore = () => {
          cancel();
          batch(() => {
            setHiddenRows(previous.start);
            setVisibleRowsEnd(previous.end);
          });
        };
        const commit = () => {
          if (firstJump() !== restore || scroll.isDestroyed) return;
          scroll.stickyScroll = false;
          batch(() => {
            setHiddenRows(0);
            setVisibleRowsEnd(TRANSCRIPT_BACKFILL_CHUNK);
            setFirstJump(() => cancel);
          });
        };
        batch(() => {
          setFirstJump(() => restore);
          setHiddenRows(hidden());
          setVisibleRowsEnd(visibleEnd());
        });
        void data.session.message.loadMore(route.sessionID, {
          all: true,
          signal: request.signal,
          beforePublish: commit
        }).then(() => {
          commit();
          if (firstJump() !== cancel || scroll.isDestroyed) return;
          if (rows.length <= TRANSCRIPT_BACKFILL_CHUNK) setVisibleRowsEnd(void 0);
          scroll.scrollTo(0);
          afterLayout(() => {
            if (firstJump() !== cancel) return;
            scroll.scrollTo(0);
            setFirstJump(void 0);
            updateAwayFromBottom();
          });
        }, (error) => {
          if (firstJump() !== restore || scroll.isDestroyed) return;
          clearMessageNavigation();
          toast.error(error);
          updateAwayFromBottom();
        });
      };
      prependHistory.after(start);
      dialog.clear();
    }
  }, {
    id: "session.last",
    title: "Last message",
    group: "Session",
    palette: void 0,
    run: () => {
      toBottom();
      dialog.clear();
    }
  }];
  const baseCommands = createMemo(() => [{
    title: "Rename session",
    id: "session.rename",
    group: "Session",
    slash: {
      name: "rename",
      arguments: true
    },
    run: (input) => {
      if (input === void 0) return DialogSessionRename.show(dialog, route.sessionID, session()?.title);
      const title = input.trim();
      void (title ? client.api.session.update({
        sessionID: route.sessionID,
        title
      }) : data.session.title.generate(route.sessionID)).catch((error) => toast.error(error));
    }
  }, {
    title: "Jump to message",
    id: "session.timeline",
    group: "Session",
    slash: {
      name: "timeline"
    },
    run: () => {
      dialog.replace(() => createComponent2(DialogTimeline, {
        get sessionID() {
          return route.sessionID;
        },
        onMove: jumpToMessage
      }));
    }
  }, {
    title: "Find in session",
    id: "session.find",
    group: "Session",
    enabled: findEnabled() && !!prompt(),
    slash: {
      name: "find"
    },
    run: () => {
      dialog.clear();
      batch(() => {
        setFindOpen(true);
        setFindFocus((count) => count + 1);
      });
    }
  }, {
    title: "Fork session",
    id: "session.fork",
    group: "Session",
    slash: {
      name: "fork"
    },
    run: () => {
      dialog.replace(() => createComponent2(DialogFork, {
        get sessionID() {
          return route.sessionID;
        },
        onMove: (messageID) => {
          if (!messageID) return;
          jumpToMessage(messageID);
        }
      }));
    }
  }, {
    title: "Compact session",
    id: "session.compact",
    group: "Session",
    slash: {
      name: "compact"
    },
    run: () => {
      const selection = local.model.current();
      void data.session.compact({
        sessionID: route.sessionID,
        model: selection ? {
          providerID: selection.providerID,
          id: selection.modelID,
          variant: local.model.variant.current()
        } : void 0
      }).catch((error) => toast.show({
        message: errorMessage(error),
        variant: "error"
      }));
      dialog.clear();
    }
  }, {
    title: "Undo previous message",
    id: "session.undo",
    group: "Session",
    slash: {
      name: "undo"
    },
    run: () => {
      const message = messagesBeforeRevert().findLast((message2) => message2.type === "user" && !!message2.text.trim());
      if (!message) {
        toast.show({
          message: "Nothing to undo",
          variant: "error",
          duration: 3e3
        });
        dialog.clear();
        return;
      }
      const undo = pendingDeliveries().has(message.id) ? undoPending(message.id, message) : (async () => {
        const restored2 = await restorePrompt(message);
        await client.api.session.interrupt({
          sessionID
        });
        await client.api.experimental.session.wait({
          sessionID
        });
        await client.api.session.revert.stage({
          sessionID,
          messageID: message.id
        });
        appendToSessionPrompt(sessionID, restored2, renderer.widthMethod);
      })();
      void undo.catch((error) => toast.show({
        message: errorMessage(error),
        variant: "error",
        duration: 5e3
      }));
      dialog.clear();
    }
  }, {
    title: "Redo",
    id: "session.redo",
    group: "Session",
    enabled: !!session()?.revert?.messageID,
    slash: {
      name: "redo"
    },
    run: () => {
      void (async () => {
        const error = await client.api.session.revert.clear({
          sessionID: route.sessionID
        }).then(() => void 0, (error2) => error2);
        if (error) toast.show({
          message: errorMessage(error),
          variant: "error",
          duration: 5e3
        });
        dialog.clear();
      })();
    }
  }, {
    title: (() => {
      const next = nextThinkingMode(thinkingMode());
      if (next === "hide") return "Collapse thinking";
      return "Expand thinking";
    })(),
    id: "session.toggle.thinking",
    group: "Session",
    palette: void 0,
    run: () => {
      void configState.update((draft) => {
        draft.session = {
          ...draft.session,
          thinking: nextThinkingMode(thinkingMode())
        };
      }).catch(toast.error);
      dialog.clear();
    }
  }, {
    title: "Toggle session scrollbar",
    id: "session.toggle.scrollbar",
    group: "Session",
    palette: void 0,
    run: () => {
      void configState.update((draft) => {
        draft.session = {
          ...draft.session,
          scrollbar: !showScrollbar()
        };
      }).catch(toast.error);
      dialog.clear();
    }
  }, {
    title: groupExploration() ? "Show tool calls individually" : "Group related tool calls",
    id: "session.toggle.exploration_grouping",
    group: "Session",
    palette: void 0,
    run: () => {
      void configState.update((draft) => {
        draft.session = {
          ...draft.session,
          grouping: groupExploration() ? "none" : "auto"
        };
      }).catch(toast.error);
      dialog.clear();
    }
  }, {
    title: `Verbosity: ${titlecase(verbosity())}`,
    id: "session.verbosity.cycle",
    group: "Session",
    run: () => {
      const levels = ["low", "medium", "high"];
      const next = levels[(levels.indexOf(verbosity()) + 1) % levels.length];
      void configState.update((draft) => {
        draft.session = {
          ...draft.session,
          verbosity: next
        };
      }).catch(toast.error);
      dialog.clear();
    }
  }, {
    title: "Jump to last user message",
    id: "session.messages_last_user",
    group: "Session",
    palette: void 0,
    run: () => {
      const messages2 = data.session.message.list(route.sessionID);
      if (!messages2 || !messages2.length) return;
      for (let i = messages2.length - 1; i >= 0; i--) {
        const message = messages2[i];
        if (!message || message.type !== "user" || !message.text.trim()) continue;
        {
          jumpToMessage(message.id);
          break;
        }
      }
    }
  }, {
    title: "Next message",
    id: "session.message.next",
    group: "Session",
    palette: void 0,
    run: () => scrollToMessage("next", dialog)
  }, {
    title: "Previous message",
    id: "session.message.previous",
    group: "Session",
    palette: void 0,
    run: () => scrollToMessage("prev", dialog)
  }, {
    title: "Next user message",
    id: "session.message.user.next",
    group: "Session",
    palette: void 0,
    run: () => scrollToMessage("next", dialog, true)
  }, {
    title: "Previous user message",
    id: "session.message.user.previous",
    group: "Session",
    palette: void 0,
    run: () => scrollToMessage("prev", dialog, true)
  }, {
    title: "Copy last assistant message",
    id: "messages.copy",
    group: "Session",
    slash: {
      name: "copy"
    },
    run: () => {
      const lastAssistantMessage = messagesBeforeRevert().findLast((msg) => msg.type === "assistant" || msg.type === "compaction" && msg.status === "completed" && msg.summary.trim() !== "");
      if (!lastAssistantMessage) {
        toast.show({
          message: "No assistant messages found",
          variant: "error"
        });
        dialog.clear();
        return;
      }
      const text = lastAssistantMessage.type === "assistant" ? lastAssistantMessage.content.filter((part) => part.type === "text").map((part) => part.text).join("\n").trim() : lastAssistantMessage.type === "compaction" && lastAssistantMessage.status === "completed" ? lastAssistantMessage.summary.trim() : "";
      if (!text) {
        toast.show({
          message: "No text content found in last assistant message",
          variant: "error"
        });
        dialog.clear();
        return;
      }
      clipboard.write(text).then(() => toast.show({
        message: "Message copied to clipboard!",
        variant: "success"
      })).catch(() => toast.show({
        message: "Failed to copy to clipboard",
        variant: "error"
      }));
      dialog.clear();
    }
  }, {
    title: "Copy session ID",
    id: "session.copy.id",
    group: "Session",
    run: () => {
      clipboard.write(route.sessionID).then(() => toast.show({
        message: "Session ID copied to clipboard!",
        variant: "success"
      })).catch(() => toast.show({
        message: "Failed to copy session ID",
        variant: "error"
      }));
      dialog.clear();
    }
  }, {
    title: "Copy session transcript",
    id: "session.copy",
    group: "Session",
    run: async () => {
      try {
        const sessionData = session();
        if (!sessionData) return;
        const transcript = await client.api.experimental.session.export({
          sessionID: sessionData.id
        });
        const content = formatSessionTranscript(transcript.info, transcript.messages, true);
        await clipboard.write(content);
        toast.show({
          message: "Session transcript copied to clipboard!",
          variant: "success"
        });
      } catch {
        toast.show({
          message: "Failed to copy session transcript",
          variant: "error"
        });
      }
      dialog.clear();
    }
  }, {
    title: "Export session transcript",
    id: "session.export",
    group: "Session",
    slash: {
      name: "export"
    },
    run: async () => {
      try {
        const sessionData = session();
        if (!sessionData) return;
        const options = await DialogExportOptions.show(dialog, true);
        if (options === null) return;
        const transcript = await client.api.experimental.session.export({
          sessionID: sessionData.id,
          sanitize: options.format === "json" ? options.sanitize : void 0
        });
        const content = options.format === "markdown" ? formatSessionTranscript(transcript.info, transcript.messages, options.thinking, options.tools) : JSON.stringify(transcript, null, 2) + EOL;
        if (options.action === "copy") {
          await clipboard.write(content);
          dialog.clear();
          toast.show({
            message: "Copied to clipboard",
            variant: "success"
          });
          return;
        }
        const filepath = path__default.join(options.location === "temp" ? tmpdir() : paths.cwd, `session-${crypto.randomUUID()}.${options.format === "markdown" ? "md" : "json"}`);
        await writeExport(filepath, content);
        await DialogExportResult.show(dialog, filepath);
      } catch {
        toast.show({
          message: "Failed to export session",
          variant: "error"
        });
      }
      dialog.clear();
    }
  }, {
    title: "Background blocking tools",
    id: "session.background",
    group: "Session",
    palette: void 0,
    run: () => {
      void client.api.session.background({
        sessionID: route.sessionID
      });
      dialog.clear();
    }
  }, {
    title: "Toggle subagent picker",
    id: "session.child.first",
    group: "Session",
    run: (tab) => {
      if (tab === "shell" || tab === "subagents" || tab === "scripts") setComposer({
        open: true,
        tab
      });
      else if (composer.open || session()?.parentID) setComposer("open", false);
      else setComposer({
        open: true,
        tab: openingTab()
      });
      dialog.clear();
    }
  }, {
    title: "View queued prompts",
    id: "session.queued_prompts",
    group: "Prompt",
    enabled: queuedPrompts().length > 0,
    run: openQueuedPrompts
  }, {
    title: "Go to parent session",
    id: "session.parent",
    group: "Session",
    palette: void 0,
    enabled: !!session()?.parentID,
    run: () => {
      const parentID = session()?.parentID;
      if (parentID) {
        navigate({
          type: "session",
          sessionID: parentID
        });
      }
      dialog.clear();
    }
  }]);
  const commands = createMemo(() => [...globalCommands, ...baseAndUnfocusedCommands, ...baseCommands()].map((command) => ({
    bind: false,
    palette: true,
    ...command
  })));
  Keymap.createLayer(() => ({
    mode: "global",
    commands: commands(),
    bindings: globalCommands.map((command) => command.id)
  }));
  Keymap.createLayer(() => ({
    mode: "composer",
    enabled: () => renderer.currentFocusedEditor === null,
    bindings: baseAndUnfocusedCommands.map((command) => command.id)
  }));
  Keymap.createLayer(() => ({
    bindings: [...baseAndUnfocusedCommands, ...baseCommands()].map((command) => command.id)
  }));
  createEffect(on(() => route.sessionID, () => {
    setComposer("open", false);
    clearMessageNavigation();
  }));
  const terminalWidth = createMemo(() => dimensions().width);
  const terminalHeight = createMemo(() => dimensions().height);
  return createComponent2(context.Provider, {
    get value() {
      return {
        anchors,
        groupExpanded,
        setGroupExpanded: (id, expanded, anchor) => {
          const last = rows.findLast((row) => row.type !== "assistant-footer" && row.type !== "turn-usage");
          const ending = last?.type === "group" && groupID(last, 0) === id;
          if (anchor && !(ending && !isAwayFromBottom())) afterLayout(scroll.anchor(anchor));
          sessionTabs.setGroupExpanded(sessionID, id, expanded);
          afterLayout(saveScrollAnchor);
        },
        get width() {
          return contentWidth();
        },
        terminal: {
          get width() {
            return terminalWidth();
          },
          get height() {
            return terminalHeight();
          }
        },
        sessionID: route.sessionID,
        thinkingMode,
        markdownMode,
        groupExploration,
        diffWrapMode,
        models,
        messageIndex: (messageID) => messageIndexes().get(messageID),
        legacyTurns: legacy$1,
        config,
        mutatePending,
        pendingDelivery: (inboxID) => pendingDeliveries().get(inboxID),
        find: {
          pattern: findActivePattern,
          current: findCurrent,
          counted: (part, pattern, count) => {
            const key = `${part.messageID}:${part.partID}`;
            const shown = findShown[key];
            if (shown?.source === pattern.source && shown.text === part.text && shown.count === count) return;
            setFindShown(key, {
              source: pattern.source,
              text: part.text,
              count
            });
          },
          located: (match, row) => {
            const pattern = findActivePattern();
            if (!pattern) return;
            findSpot = {
              match,
              pattern,
              row
            };
            const seek = findSeek;
            if (seek && sameFindMatch(seek, match)) afterLayout(() => locateFind(seek));
          }
        }
      };
    },
    get children() {
      var _el$ = createElement("box"), _el$2 = createElement("box");
      insertNode(_el$, _el$2);
      setProp(_el$, "flexDirection", "row");
      setProp(_el$, "flexGrow", 1);
      setProp(_el$, "minHeight", 0);
      setProp(_el$2, "flexGrow", 1);
      setProp(_el$2, "minHeight", 0);
      setProp(_el$2, "paddingBottom", 1);
      insert(_el$2, createComponent2(Show, {
        get when() {
          return session();
        },
        get children() {
          return [(() => {
            var _el$3 = createElement("box"), _el$4 = createElement("scrollbox");
            insertNode(_el$3, _el$4);
            setProp(_el$3, "flexGrow", 1);
            setProp(_el$3, "minHeight", 0);
            setProp(_el$3, "position", "relative");
            use((r) => {
              scroll = r;
              props.scrollRef?.(r);
              scroll.verticalScrollBar.on("change", updateAwayFromBottom);
              scroll.content.on("resize", contentResized);
            }, _el$4);
            setProp(_el$4, "stickyStart", "bottom");
            setProp(_el$4, "contentOptions", {
              layoutMode: "list"
            });
            setProp(_el$4, "flexGrow", 1);
            setProp(_el$4, "onMouseScroll", (event) => {
              if (firstJump()) clearMessageNavigation();
              if (event.scroll?.direction === "up" && revealOlderRows()) return;
              if (event.scroll?.direction === "down" && revealNewerRows()) return;
              updateAwayFromBottom();
            });
            insert(_el$4, createComponent2(For, {
              get each() {
                return visibleRows();
              },
              children: (row, index) => createComponent2(SessionRowView, {
                row,
                message: (messageID) => data.session.message.get(route.sessionID, messageID),
                get boundaryID() {
                  return boundaries()[index() + hidden()];
                }
              })
            }), null);
            insert(_el$4, createComponent2(BackgroundToolHint, {
              get messages() {
                return messages();
              }
            }), null);
            insert(_el$4, createComponent2(Show, {
              get when() {
                return session()?.revert?.messageID;
              },
              get children() {
                return createComponent2(RevertMessage, {
                  get count() {
                    return messagesFromRevert().filter((message) => message.type === "user").length;
                  },
                  get files() {
                    return session().revert.files ?? [];
                  }
                });
              }
            }), null);
            insert(_el$4, createComponent2(Show, {
              get when() {
                return navigationSlack();
              },
              children: (height) => (() => {
                var _el$10 = createElement("box");
                setProp(_el$10, "id", "session-navigation-slack");
                setProp(_el$10, "flexShrink", 0);
                effect((_$p) => setProp(_el$10, "height", height(), _$p));
                return _el$10;
              })()
            }), null);
            effect((_p$) => {
              var _v$ = {
                paddingRight: showScrollbar() ? 1 : 0
              }, _v$2 = {
                paddingLeft: 1,
                visible: showScrollbar(),
                trackOptions: {
                  backgroundColor: theme.decrease(theme.background.raised.base),
                  foregroundColor: theme.border.base
                }
              }, _v$3 = !navigationMessage() && !navigationSlack(), _v$4 = scrollAcceleration();
              _v$ !== _p$.e && (_p$.e = setProp(_el$4, "viewportOptions", _v$, _p$.e));
              _v$2 !== _p$.t && (_p$.t = setProp(_el$4, "verticalScrollbarOptions", _v$2, _p$.t));
              _v$3 !== _p$.a && (_p$.a = setProp(_el$4, "stickyScroll", _v$3, _p$.a));
              _v$4 !== _p$.o && (_p$.o = setProp(_el$4, "scrollAcceleration", _v$4, _p$.o));
              return _p$;
            }, {
              e: void 0,
              t: void 0,
              a: void 0,
              o: void 0
            });
            return _el$3;
          })(), (() => {
            var _el$5 = createElement("box");
            setProp(_el$5, "height", 1);
            setProp(_el$5, "flexShrink", 0);
            setProp(_el$5, "flexDirection", "row");
            setProp(_el$5, "justifyContent", "flex-end");
            insert(_el$5, createComponent2(Show, {
              get when() {
                return firstJump();
              },
              get children() {
                var _el$6 = createElement("text");
                insertNode(_el$6, createTextNode(`Loading session history…`));
                effect((_$p) => setProp(_el$6, "fg", theme.text.feedback.info.base, _$p));
                return _el$6;
              }
            }), null);
            insert(_el$5, createComponent2(Show, {
              get when() {
                return memo2(() => !!!firstJump())() && awayFromBottom();
              },
              get children() {
                var _el$8 = createElement("box"), _el$9 = createElement("text");
                insertNode(_el$8, _el$9);
                setProp(_el$8, "id", "session-jump-to-latest");
                setProp(_el$8, "paddingLeft", 1);
                setProp(_el$8, "onMouseOver", () => setLatestHovered(true));
                setProp(_el$8, "onMouseOut", () => setLatestHovered(false));
                setProp(_el$8, "onMouseUp", toBottom);
                insertNode(_el$9, createTextNode(`Jump to latest ↓`));
                effect((_$p) => setProp(_el$9, "fg", latestHovered() ? theme.text.action.secondary.hovered : theme.text.action.secondary.base, _$p));
                return _el$8;
              }
            }), null);
            return _el$5;
          })(), (() => {
            var _el$1 = createElement("box");
            setProp(_el$1, "flexShrink", 0);
            insert(_el$1, createComponent2(Show, {
              get when() {
                return memo2(() => !!(!composer.open && !disabled()))() && queuedPrompts().length > 0;
              },
              get children() {
                return createComponent2(QueuedPromptDock, {
                  get prompts() {
                    return queuedPrompts();
                  },
                  onOpen: openQueuedPrompts
                });
              }
            }), null);
            insert(_el$1, createComponent2(Slot, {
              path: "session.composer.top",
              get input() {
                return {
                  sessionID: route.sessionID
                };
              }
            }), null);
            insert(_el$1, createComponent2(Composer, {
              get sessionID() {
                return route.sessionID;
              },
              get open() {
                return composerVisible();
              },
              get defaultTab() {
                return composer.tab ?? (session()?.parentID ? "subagents" : void 0);
              },
              onClose: () => {
                const parent = session()?.parentID;
                if (parent) {
                  navigate({
                    type: "session",
                    sessionID: parent
                  });
                  return;
                }
                setComposer("open", false);
              },
              get terminals() {
                return props.terminals;
              },
              get visibleTerminalID() {
                return props.visibleTerminalID;
              }
            }), null);
            insert(_el$1, createComponent2(Switch, {
              get children() {
                return [createComponent2(Match, {
                  get when() {
                    return composerVisible();
                  },
                  children: null
                }), createComponent2(Match, {
                  get when() {
                    return promptedPermissions().length > 0;
                  },
                  get children() {
                    return createComponent2(Show, {
                      get when() {
                        return promptedPermission()?.id;
                      },
                      keyed: true,
                      children: (_) => {
                        const request = promptedPermission();
                        return request ? createComponent2(PermissionPrompt, {
                          request,
                          get directory() {
                            return session()?.location.directory;
                          }
                        }) : null;
                      }
                    });
                  }
                }), createComponent2(Match, {
                  get when() {
                    return forms().length > 0;
                  },
                  get children() {
                    return createComponent2(Show, {
                      get when() {
                        return forms()[0]?.id;
                      },
                      keyed: true,
                      children: (_) => {
                        const form = forms()[0];
                        return form ? createComponent2(FormPrompt, {
                          form
                        }) : null;
                      }
                    });
                  }
                }), createComponent2(Match, {
                  get when() {
                    return memo2(() => !!session())() && currentLocation.error?.location.directory === session().location.directory;
                  },
                  get children() {
                    return createComponent2(SessionLocationMissing, {
                      get directory() {
                        return session().location.directory;
                      },
                      get projectID() {
                        return session().projectID;
                      },
                      get sessionID() {
                        return route.sessionID;
                      }
                    });
                  }
                }), createComponent2(Match, {
                  get when() {
                    return !disabled();
                  },
                  get children() {
                    return [createComponent2(Show, {
                      get when() {
                        return findOpen();
                      },
                      get children() {
                        return createComponent2(FindBar, {
                          get query() {
                            return findQuery();
                          },
                          get index() {
                            return findIndex();
                          },
                          get count() {
                            return findList().length;
                          },
                          get focus() {
                            return findFocus();
                          },
                          onInput: searchFind,
                          onMove: moveFind,
                          onClose: closeFind
                        });
                      }
                    }), createComponent2(Prompt, {
                      get visible() {
                        return !findOpen();
                      },
                      ref: bind,
                      get muted() {
                        return props.promptMuted;
                      },
                      onSubmit: () => {
                        if (config.session?.submit_scroll !== "keep") toBottom();
                      },
                      onEmptySubmit: async () => {
                        const next = queuedPrompts()[0];
                        if (!next) return false;
                        return mutatePending("steer", next.id);
                      },
                      get sessionID() {
                        return route.sessionID;
                      }
                    })];
                  }
                })];
              }
            }), null);
            return _el$1;
          })()];
        }
      }));
      effect((_p$) => {
        var _v$5 = dimensions().width < 44 ? 1 : 2, _v$6 = dimensions().width < 44 ? 1 : 2;
        _v$5 !== _p$.e && (_p$.e = setProp(_el$2, "paddingLeft", _v$5, _p$.e));
        _v$6 !== _p$.t && (_p$.t = setProp(_el$2, "paddingRight", _v$6, _p$.t));
        return _p$;
      }, {
        e: void 0,
        t: void 0
      });
      return _el$;
    }
  });
}
function SessionRowView(props) {
  const [target, setTarget] = createSignal();
  useEntryAnchor({
    entry: () => props.row.type === "group" ? void 0 : props.row,
    node: target
  });
  return (() => {
    var _el$11 = createElement("box");
    use(setTarget, _el$11);
    setProp(_el$11, "marginTop", 1);
    setProp(_el$11, "flexShrink", 0);
    insert(_el$11, createComponent2(Switch, {
      get children() {
        return [createComponent2(Match, {
          get when() {
            return memo2(() => props.row.type === "group")() ? props.row : void 0;
          },
          children: (row) => createComponent2(SessionGroupView, {
            get row() {
              return row();
            },
            get message() {
              return props.message;
            },
            entry: (entry, images) => createComponent2(SessionEntryView, {
              row: entry,
              get message() {
                return props.message;
              },
              images
            }),
            images: (parts) => createComponent2(ToolImages, {
              parts
            })
          })
        }), createComponent2(Match, {
          get when() {
            return memo2(() => props.row.type !== "group")() ? props.row : void 0;
          },
          children: (row) => createComponent2(SessionEntryView, {
            get row() {
              return row();
            },
            get message() {
              return props.message;
            }
          })
        })];
      }
    }));
    effect((_$p) => setProp(_el$11, "id", sessionRowID(props.row, props.boundaryID), _$p));
    return _el$11;
  })();
}
function SessionEntryView(props) {
  return createComponent2(Switch, {
    get children() {
      return [createComponent2(Match, {
        get when() {
          return memo2(() => props.row.type === "message")() ? props.row : void 0;
        },
        children: (row) => createComponent2(Show, {
          get when() {
            return props.message(row().messageID);
          },
          children: (message) => createComponent2(SessionMessageView, {
            get message() {
              return message();
            }
          })
        })
      }), createComponent2(Match, {
        get when() {
          return props.row.type === "compaction-queued";
        },
        get children() {
          return createComponent2(CompactionQueued, {});
        }
      }), createComponent2(Match, {
        get when() {
          return memo2(() => props.row.type === "part")() ? props.row : void 0;
        },
        children: (row) => createComponent2(SessionPartView, {
          get partRef() {
            return row().ref;
          },
          get message() {
            return props.message;
          },
          get images() {
            return props.images;
          }
        })
      }), createComponent2(Match, {
        get when() {
          return memo2(() => props.row.type === "assistant-footer")() ? props.row : void 0;
        },
        children: (row) => createComponent2(Show, {
          get when() {
            return props.message(row().messageID);
          },
          children: (message) => createComponent2(Show, {
            get when() {
              return message().type === "assistant";
            },
            get children() {
              return createComponent2(AssistantFooter, {
                get message() {
                  return message();
                }
              });
            }
          })
        })
      }), createComponent2(Match, {
        get when() {
          return memo2(() => props.row.type === "turn-usage")() ? props.row : void 0;
        },
        children: (row) => createComponent2(TurnTokenUsage, {
          get messageIDs() {
            return row().messageIDs;
          },
          get previousCache() {
            return row().previousCache;
          },
          get message() {
            return props.message;
          }
        })
      })];
    }
  });
}
function TurnTokenUsage(props) {
  const config = useConfig();
  const theme = useTheme();
  const renderer = useRenderer();
  const [expanded, setExpanded] = createSignal(false);
  const [hover, setHover] = createSignal(false);
  const verbose = () => config.data.debug?.turn_tokens === "verbose";
  const steps = createMemo(() => {
    let previousCache = props.previousCache;
    return props.messageIDs.flatMap((messageID) => {
      const message = props.message(messageID);
      if (message?.type !== "assistant" || !message.tokens) return [];
      const total = message.tokens.input + message.tokens.output + message.tokens.reasoning + message.tokens.cache.read + message.tokens.cache.write;
      if (total === 0) return [];
      const newTokens = total - message.tokens.cache.read;
      const currentCache = {
        read: message.tokens.cache.read,
        model: message.model
      };
      const reuseDrop = cacheReuseDrop(previousCache, currentCache);
      previousCache = currentCache;
      return [{
        finish: message.finish === "tool-calls" ? "tool-call" : message.finish ?? "unknown",
        tools: verbose() ? message.content.filter((part) => part.type === "tool") : [],
        newTokens,
        cached: message.tokens.cache.read,
        total,
        reuseDrop
      }];
    });
  });
  const columns = createMemo(() => ({
    step: Math.max("Step".length, ...steps().map((item) => item.finish.length)),
    newTokens: Math.max("New".length, ...steps().map((item) => item.newTokens.toLocaleString().length)),
    cached: Math.max("Cached".length, ...steps().map((item) => item.cached.toLocaleString().length)),
    total: Math.max("Total".length, ...steps().map((item) => item.total.toLocaleString().length))
  }));
  const summary = createMemo(() => {
    const items = steps();
    const latest = items.at(-1);
    return {
      count: items.length,
      latestNewTokens: latest?.newTokens ?? 0,
      latestCached: latest?.cached ?? 0,
      latestTotal: latest?.total ?? 0,
      reuseDrops: items.filter((item) => item.reuseDrop !== void 0).length
    };
  });
  return createComponent2(Show, {
    get when() {
      return memo2(() => !!Boolean(config.data.debug?.turn_tokens))() && steps().length > 0;
    },
    get children() {
      var _el$12 = createElement("box"), _el$13 = createElement("box"), _el$14 = createElement("text"), _el$15 = createElement("span"), _el$16 = createElement("span"), _el$18 = createElement("span"), _el$19 = createTextNode(`: `), _el$20 = createTextNode(` `), _el$21 = createTextNode(` · latest: `), _el$23 = createTextNode(` new · `), _el$24 = createTextNode(` cached · `), _el$26 = createTextNode(` total`);
      insertNode(_el$12, _el$13);
      setProp(_el$12, "paddingLeft", 3);
      setProp(_el$12, "flexDirection", "column");
      insertNode(_el$13, _el$14);
      setProp(_el$13, "flexDirection", "row");
      setProp(_el$13, "onMouseOver", () => setHover(true));
      setProp(_el$13, "onMouseOut", () => setHover(false));
      setProp(_el$13, "onMouseUp", () => {
        if (renderer.getSelection()?.getSelectedText()) return;
        setExpanded((value) => !value);
      });
      insertNode(_el$14, _el$15);
      insertNode(_el$14, _el$16);
      insertNode(_el$14, _el$18);
      setProp(_el$14, "wrapMode", "none");
      insert(_el$15, () => expanded() ? "- " : "+ ");
      insertNode(_el$16, createTextNode(`Tokens`));
      insertNode(_el$18, _el$19);
      insertNode(_el$18, _el$20);
      insertNode(_el$18, _el$21);
      insertNode(_el$18, _el$23);
      insertNode(_el$18, _el$24);
      insertNode(_el$18, _el$26);
      insert(_el$18, () => summary().count, _el$20);
      insert(_el$18, () => summary().count === 1 ? "step" : "steps", _el$21);
      insert(_el$18, () => summary().latestNewTokens.toLocaleString(), _el$23);
      insert(_el$18, () => summary().latestCached.toLocaleString(), _el$24);
      insert(_el$18, () => summary().latestTotal.toLocaleString(), _el$26);
      insert(_el$14, createComponent2(Show, {
        get when() {
          return summary().reuseDrops > 0;
        },
        get children() {
          var _el$27 = createElement("span"), _el$28 = createTextNode(` · ! `), _el$30 = createTextNode(` likely cache `);
          insertNode(_el$27, _el$28);
          insertNode(_el$27, _el$30);
          insert(_el$27, () => summary().reuseDrops, _el$30);
          insert(_el$27, () => summary().reuseDrops === 1 ? "bust" : "busts", null);
          effect((_$p) => setProp(_el$27, "style", {
            fg: theme.text.feedback.warning.base
          }, _$p));
          return _el$27;
        }
      }), null);
      insert(_el$12, createComponent2(Show, {
        get when() {
          return expanded();
        },
        get children() {
          return [(() => {
            var _el$31 = createElement("box"), _el$32 = createElement("text"), _el$33 = createTextNode(`  `), _el$34 = createTextNode(`  `);
            insertNode(_el$31, _el$32);
            setProp(_el$31, "paddingLeft", INLINE_TOOL_ICON_WIDTH);
            insertNode(_el$32, _el$33);
            insertNode(_el$32, _el$34);
            insert(_el$32, () => "Step".padEnd(columns().step + 2), _el$33);
            insert(_el$32, () => "New".padStart(columns().newTokens), _el$33);
            insert(_el$32, () => "Cached".padStart(columns().cached), _el$34);
            insert(_el$32, () => "Total".padStart(columns().total), null);
            effect((_p$) => {
              var _v$7 = theme.text.muted, _v$8 = TextAttributes2.ITALIC;
              _v$7 !== _p$.e && (_p$.e = setProp(_el$32, "fg", _v$7, _p$.e));
              _v$8 !== _p$.t && (_p$.t = setProp(_el$32, "attributes", _v$8, _p$.t));
              return _p$;
            }, {
              e: void 0,
              t: void 0
            });
            return _el$31;
          })(), createComponent2(For, {
            get each() {
              return steps();
            },
            children: (item) => (() => {
              var _el$35 = createElement("box"), _el$36 = createElement("text"), _el$37 = createElement("span"), _el$38 = createTextNode(`  `), _el$39 = createTextNode(`  `);
              insertNode(_el$35, _el$36);
              setProp(_el$35, "paddingLeft", INLINE_TOOL_ICON_WIDTH);
              setProp(_el$35, "flexDirection", "column");
              insertNode(_el$36, _el$37);
              insertNode(_el$36, _el$38);
              insertNode(_el$36, _el$39);
              insert(_el$36, () => item.finish.padEnd(columns().step + 2), _el$37);
              insert(_el$37, () => item.newTokens.toLocaleString().padStart(columns().newTokens));
              insert(_el$36, () => item.cached.toLocaleString().padStart(columns().cached), _el$39);
              insert(_el$36, () => item.total.toLocaleString().padStart(columns().total), null);
              insert(_el$35, createComponent2(TurnTokenToolCalls, {
                get tools() {
                  return item.tools;
                }
              }), null);
              insert(_el$35, createComponent2(Show, {
                get when() {
                  return item.reuseDrop !== void 0;
                },
                get children() {
                  var _el$40 = createElement("text"), _el$41 = createTextNode(`! Likely cache bust: `), _el$42 = createTextNode(` fewer cached tokens than the previous step`);
                  insertNode(_el$40, _el$41);
                  insertNode(_el$40, _el$42);
                  insert(_el$40, () => item.reuseDrop?.toLocaleString(), _el$42);
                  effect((_$p) => setProp(_el$40, "fg", theme.text.feedback.warning.base, _$p));
                  return _el$40;
                }
              }), null);
              effect((_p$) => {
                var _v$1 = verbose() && item.finish === "tool-call" ? void 0 : theme.text.muted, _v$10 = {
                  attributes: TextAttributes2.BOLD
                };
                _v$1 !== _p$.e && (_p$.e = setProp(_el$36, "fg", _v$1, _p$.e));
                _v$10 !== _p$.t && (_p$.t = setProp(_el$37, "style", _v$10, _p$.t));
                return _p$;
              }, {
                e: void 0,
                t: void 0
              });
              return _el$35;
            })()
          })];
        }
      }), null);
      effect((_p$) => {
        var _v$9 = hover() ? theme.text.base : theme.text.muted, _v$0 = {
          attributes: TextAttributes2.BOLD
        };
        _v$9 !== _p$.e && (_p$.e = setProp(_el$14, "fg", _v$9, _p$.e));
        _v$0 !== _p$.t && (_p$.t = setProp(_el$16, "style", _v$0, _p$.t));
        return _p$;
      }, {
        e: void 0,
        t: void 0
      });
      return _el$12;
    }
  });
}
function TurnTokenToolCalls(props) {
  const theme = useTheme();
  const nameWidth = () => Math.max(0, ...props.tools.map((tool) => tool.name.length)) + 2;
  return createComponent2(Show, {
    get when() {
      return props.tools.length > 0;
    },
    get children() {
      var _el$43 = createElement("box");
      setProp(_el$43, "paddingLeft", 2);
      setProp(_el$43, "flexDirection", "column");
      insert(_el$43, createComponent2(For, {
        get each() {
          return props.tools;
        },
        children: (tool) => (() => {
          var _el$44 = createElement("box"), _el$45 = createElement("text"), _el$46 = createElement("text");
          insertNode(_el$44, _el$45);
          insertNode(_el$44, _el$46);
          setProp(_el$44, "flexDirection", "row");
          setProp(_el$45, "flexShrink", 0);
          insert(_el$45, () => tool.name);
          setProp(_el$46, "wrapMode", "word");
          setProp(_el$46, "flexGrow", 1);
          setProp(_el$46, "minWidth", 0);
          insert(_el$46, () => turnTokenToolSummary(tool));
          effect((_p$) => {
            var _v$11 = nameWidth(), _v$12 = theme.text.muted, _v$13 = TextAttributes2.BOLD, _v$14 = theme.text.muted, _v$15 = TextAttributes2.DIM;
            _v$11 !== _p$.e && (_p$.e = setProp(_el$45, "width", _v$11, _p$.e));
            _v$12 !== _p$.t && (_p$.t = setProp(_el$45, "fg", _v$12, _p$.t));
            _v$13 !== _p$.a && (_p$.a = setProp(_el$45, "attributes", _v$13, _p$.a));
            _v$14 !== _p$.o && (_p$.o = setProp(_el$46, "fg", _v$14, _p$.o));
            _v$15 !== _p$.i && (_p$.i = setProp(_el$46, "attributes", _v$15, _p$.i));
            return _p$;
          }, {
            e: void 0,
            t: void 0,
            a: void 0,
            o: void 0,
            i: void 0
          });
          return _el$44;
        })()
      }));
      return _el$43;
    }
  });
}
function turnTokenToolSummary(tool) {
  const data = tool.state.input;
  if (typeof data === "string") return data;
  const primaryKey = ["command", "id", "pattern", "url", "query", "path", "description", "code"].find((key) => key in data);
  const input = Object.entries(data).filter(([, value]) => ["string", "number", "boolean"].includes(typeof value));
  const primary = input.find(([key]) => key === primaryKey)?.[1];
  const details = input.filter(([key]) => key !== primaryKey).map(([key, value]) => `${key}: ${String(value)}`);
  return [primary === void 0 ? "" : String(primary), ...details].filter(Boolean).join("  ");
}
function BackgroundToolHint(props) {
  const theme = useTheme();
  const shortcut = Keymap.useShortcut("session.background");
  const running = createMemo(() => {
    if (!shortcut()) return;
    const current = props.messages.findLast((message) => message.type === "assistant" && !message.time.completed);
    const part = current?.content.find((part2) => {
      if (part2.type !== "tool" || part2.state.status !== "running") return false;
      return canonicalToolName(part2.name) === "shell";
    });
    if (!current || !part) return;
    return {
      key: `${current.id}:${part.id}`,
      started: part.time.ran ?? part.time.created
    };
  });
  const visible = createDelayedPresence(running, (tool) => Math.max(0, BACKGROUND_TOOL_HINT_DELAY - (Date.now() - tool.started)), (previous, next) => previous.key === next.key && previous.started === next.started);
  return createComponent2(Show, {
    get when() {
      return memo2(() => !!visible())() && shortcut();
    },
    children: (value) => (() => {
      var _el$47 = createElement("box"), _el$48 = createElement("text"), _el$49 = createTextNode(`Press `), _el$50 = createElement("span"), _el$51 = createTextNode(` to move running work to the background`);
      insertNode(_el$47, _el$48);
      setProp(_el$47, "marginTop", 1);
      setProp(_el$47, "paddingLeft", 3);
      setProp(_el$47, "flexShrink", 0);
      insertNode(_el$48, _el$49);
      insertNode(_el$48, _el$50);
      insertNode(_el$48, _el$51);
      insert(_el$50, value);
      effect((_p$) => {
        var _v$16 = theme.text.muted, _v$17 = {
          fg: theme.text.base
        };
        _v$16 !== _p$.e && (_p$.e = setProp(_el$48, "fg", _v$16, _p$.e));
        _v$17 !== _p$.t && (_p$.t = setProp(_el$50, "style", _v$17, _p$.t));
        return _p$;
      }, {
        e: void 0,
        t: void 0
      });
      return _el$47;
    })()
  });
}
function SessionMessageView(props) {
  return createComponent2(Switch, {
    get children() {
      return [createComponent2(Match, {
        get when() {
          return props.message.type === "user";
        },
        get children() {
          return createComponent2(UserMessage, {
            get message() {
              return props.message;
            }
          });
        }
      }), createComponent2(Match, {
        get when() {
          return props.message.type === "shell";
        },
        get children() {
          return createComponent2(ShellMessage, {
            get message() {
              return props.message;
            }
          });
        }
      }), createComponent2(Match, {
        get when() {
          return props.message.type === "agent-switched" || props.message.type === "model-switched" || props.message.type === "location-switched";
        },
        get children() {
          return createComponent2(SessionSwitchMessageV2, {
            get message() {
              return props.message;
            }
          });
        }
      }), createComponent2(Match, {
        get when() {
          return props.message.type === "system" || props.message.type === "synthetic" || props.message.type === "skill";
        },
        get children() {
          return createComponent2(Show, {
            get when() {
              return props.message.type === "skill";
            },
            get fallback() {
              return createComponent2(SessionNoticeMessageV2, {
                get message() {
                  return props.message;
                }
              });
            },
            get children() {
              return createComponent2(SessionSkillMessage, {
                get message() {
                  return props.message;
                }
              });
            }
          });
        }
      }), createComponent2(Match, {
        get when() {
          return props.message.type === "compaction";
        },
        get children() {
          return createComponent2(CompactionMessage, {
            get message() {
              return props.message;
            }
          });
        }
      }), createComponent2(Match, {
        get when() {
          return memo2(() => props.message.type === "idle")() ? props.message.error : void 0;
        },
        children: (error) => createComponent2(ExecutionError, {
          get error() {
            return error();
          }
        })
      })];
    }
  });
}
function ExecutionError(props) {
  const theme = useTheme();
  return (() => {
    var _el$52 = createElement("box"), _el$53 = createElement("text"), _el$54 = createTextNode(`Error: `);
    insertNode(_el$52, _el$53);
    setProp(_el$52, "paddingLeft", 3);
    insertNode(_el$53, _el$54);
    insert(_el$53, () => errorMessage(props.error), null);
    effect((_$p) => setProp(_el$53, "fg", theme.text.feedback.error.base, _$p));
    return _el$52;
  })();
}
function SessionPartView(props) {
  const message = createMemo(() => props.message(props.partRef.messageID));
  const part = createMemo(() => {
    const item = message();
    if (item?.type !== "assistant") return;
    return resolvePart(item, props.partRef.partID);
  });
  return createComponent2(Show, {
    get when() {
      return part();
    },
    children: (item) => createComponent2(Switch, {
      get children() {
        return [createComponent2(Match, {
          get when() {
            return item().type === "text";
          },
          get children() {
            return createComponent2(TextPart, {
              get part() {
                return item();
              },
              get partID() {
                return props.partRef.partID;
              },
              get message() {
                return message();
              },
              last: false
            });
          }
        }), createComponent2(Match, {
          get when() {
            return item().type === "reasoning";
          },
          get children() {
            return createComponent2(ReasoningPart, {
              get part() {
                return item();
              },
              get message() {
                return message();
              },
              last: false
            });
          }
        }), createComponent2(Match, {
          get when() {
            return item().type === "tool";
          },
          get children() {
            return createComponent2(ToolPart, {
              get part() {
                return item();
              },
              get images() {
                return props.images;
              }
            });
          }
        })];
      }
    })
  });
}
function AssistantFooter(props) {
  const ctx = use$1();
  const config = useConfig();
  const data = useData();
  const local = useLocal();
  const theme = useTheme();
  const model = createMemo(() => ctx.models().find((model2) => model2.providerID === props.message.model.providerID && model2.id === props.message.model.id)?.name ?? `${props.message.model.providerID}/${props.message.model.id}`);
  const messages = createMemo(() => data.session.message.list(ctx.sessionID));
  const turn = () => ({
    index: ctx.messageIndex(props.message.id),
    legacy: ctx.legacyTurns()
  });
  const duration$2 = createMemo(() => duration$1(messages(), props.message, turn()));
  const tokensPerSecond$1 = createMemo(() => tokensPerSecond(messages(), props.message, turn()));
  const interrupted = createMemo(() => props.message.error?.message === "Step interrupted");
  const freeLimit = createMemo(() => props.message.error?.type === "provider.free-limit");
  const limitNotice = useLimitNotice(() => props.message);
  return [createComponent2(Show, {
    get when() {
      return memo2(() => !!(props.message.error && !interrupted()))() && !props.message.retry;
    },
    get children() {
      return createComponent2(Switch, {
        get fallback() {
          return (() => {
            var _el$64 = createElement("box"), _el$65 = createElement("text"), _el$66 = createTextNode(`Error: `);
            insertNode(_el$64, _el$65);
            setProp(_el$64, "paddingLeft", 3);
            insertNode(_el$65, _el$66);
            insert(_el$65, () => errorMessage(props.message.error), null);
            effect((_$p) => setProp(_el$65, "fg", theme.text.feedback.error.base, _$p));
            return _el$64;
          })();
        },
        get children() {
          return [createComponent2(Match, {
            get when() {
              return freeLimit();
            },
            get children() {
              return createComponent2(FreeLimitNotice, {
                get message() {
                  return props.message;
                }
              });
            }
          }), createComponent2(Match, {
            get when() {
              return limitNotice();
            },
            children: (notice) => createComponent2(UsageLimitNotice, {
              get notice() {
                return notice();
              }
            })
          })];
        }
      });
    }
  }), createComponent2(AssistantRetry, {
    get retry() {
      return props.message.retry;
    }
  }), (() => {
    var _el$55 = createElement("box"), _el$56 = createElement("text"), _el$57 = createElement("span");
    insertNode(_el$55, _el$56);
    setProp(_el$55, "paddingLeft", 3);
    insertNode(_el$56, _el$57);
    insert(_el$57, () => titlecase(props.message.agent));
    insert(_el$56, createComponent2(Show, {
      get when() {
        return ctx.terminal.width >= 28;
      },
      get children() {
        var _el$58 = createElement("span"), _el$59 = createTextNode(` · `);
        insertNode(_el$58, _el$59);
        insert(_el$58, model, null);
        effect((_$p) => setProp(_el$58, "style", {
          fg: theme.text.muted
        }, _$p));
        return _el$58;
      }
    }), null);
    insert(_el$56, createComponent2(Show, {
      get when() {
        return memo2(() => !!duration$2())() && (ctx.terminal.width < 28 || ctx.terminal.width >= 36);
      },
      get children() {
        var _el$60 = createElement("span"), _el$61 = createTextNode(` · `);
        insertNode(_el$60, _el$61);
        insert(_el$60, () => duration(duration$2()), null);
        effect((_$p) => setProp(_el$60, "style", {
          fg: theme.text.muted
        }, _$p));
        return _el$60;
      }
    }), null);
    insert(_el$56, createComponent2(Show, {
      get when() {
        return memo2(() => !!config.data.session.tps)() && tokensPerSecond$1();
      },
      children: (value) => (() => {
        var _el$67 = createElement("span"), _el$68 = createTextNode(` · `), _el$69 = createTextNode(` tok/s`);
        insertNode(_el$67, _el$68);
        insertNode(_el$67, _el$69);
        insert(_el$67, () => value().toFixed(1), _el$69);
        effect((_$p) => setProp(_el$67, "style", {
          fg: theme.text.muted
        }, _$p));
        return _el$67;
      })()
    }), null);
    insert(_el$56, createComponent2(Show, {
      get when() {
        return interrupted();
      },
      get children() {
        var _el$62 = createElement("span");
        insertNode(_el$62, createTextNode(` · interrupted`));
        effect((_$p) => setProp(_el$62, "style", {
          fg: theme.text.muted
        }, _$p));
        return _el$62;
      }
    }), null);
    effect((_p$) => {
      var _v$18 = props.message.retry || props.message.error && !interrupted() ? 1 : 0, _v$19 = {
        fg: props.message.error ? theme.text.muted : local.agent.color(props.message.agent)
      };
      _v$18 !== _p$.e && (_p$.e = setProp(_el$55, "marginTop", _v$18, _p$.e));
      _v$19 !== _p$.t && (_p$.t = setProp(_el$57, "style", _v$19, _p$.t));
      return _p$;
    }, {
      e: void 0,
      t: void 0
    });
    return _el$55;
  })()];
}
function SessionSwitchMessageV2(props) {
  const ctx = use$1();
  const theme = useTheme();
  if (props.message.type === "location-switched") return (() => {
    var _el$70 = createElement("box"), _el$71 = createElement("text"), _el$72 = createElement("span"), _el$74 = createElement("span");
    insertNode(_el$70, _el$71);
    setProp(_el$70, "paddingLeft", 3);
    insertNode(_el$71, _el$72);
    insertNode(_el$71, _el$74);
    insertNode(_el$72, createTextNode(`↳ Moved to `));
    insert(_el$74, () => props.message.location.directory);
    effect((_p$) => {
      var _v$20 = {
        fg: theme.text.muted
      }, _v$21 = {
        fg: theme.text.feedback.info.base
      };
      _v$20 !== _p$.e && (_p$.e = setProp(_el$72, "style", _v$20, _p$.e));
      _v$21 !== _p$.t && (_p$.t = setProp(_el$74, "style", _v$21, _p$.t));
      return _p$;
    }, {
      e: void 0,
      t: void 0
    });
    return _el$70;
  })();
  const text = () => {
    if (props.message.type === "agent-switched") {
      const agent = titlecase(props.message.agent);
      if (props.message.previous && props.message.previous !== props.message.agent) return `Switched agent from ${titlecase(props.message.previous)} to ${agent}`;
      return `Switched agent to ${agent}`;
    }
    if (props.message.type === "model-switched") return switchLabel(props.message.model, ctx.models(), props.message.previous);
    return "";
  };
  return (() => {
    var _el$75 = createElement("box"), _el$76 = createElement("text");
    insertNode(_el$75, _el$76);
    setProp(_el$75, "paddingLeft", 3);
    insert(_el$76, text);
    effect((_$p) => setProp(_el$76, "fg", theme.text.muted, _$p));
    return _el$75;
  })();
}
function SessionNoticeMessageV2(props) {
  const ctx = use$1();
  const theme = useTheme();
  const renderer = useRenderer();
  const {
    navigate
  } = useRoute();
  const [hover, setHover] = createSignal(false);
  const metadata = () => props.message.type === "synthetic" ? props.message.metadata : void 0;
  const source = () => stringValue(metadata()?.source);
  const completion = () => source() === "subagent" || source() === "shell" || source() === "codemode";
  const childID = () => source() === "subagent" ? stringValue(metadata()?.childID) : void 0;
  const state = () => stringValue(metadata()?.state);
  const actor = () => {
    if (source() === "shell") return "Shell";
    if (source() === "codemode") return "Script";
    return titlecase(stringValue(metadata()?.agent) ?? "Subagent");
  };
  const text = () => {
    if (props.message.type === "system") return props.message.description ?? "Instructions updated";
    if (props.message.type === "synthetic") return props.message.description ?? "";
    return "";
  };
  const description = () => {
    if (source() === "codemode") return stringValue(metadata()?.jobID) ?? "";
    return source() === "shell" ? text().replace(/\s+/g, " ").trim() : text();
  };
  const status = () => {
    if (state() === "completed") return "finished";
    if (state() === "error") return "failed";
    return state() ?? "finished";
  };
  const heading = () => `${state() === "completed" ? "↳" : "!"} ${actor()} ${status()}`;
  const suffix = () => truncateWidth(` · ${description()}`, Math.max(0, ctx.width - 3 - stringWidth(heading())));
  const color = () => {
    if (state() === "error") return theme.text.feedback.error.base;
    if (state() === "cancelled") return theme.text.feedback.warning.base;
    if (hover() && childID()) return theme.text.base;
    return theme.text.feedback.info.base;
  };
  return createComponent2(Show, {
    get when() {
      return completion();
    },
    get fallback() {
      return createComponent2(InlineToolRow, {
        get icon() {
          return source() === "goal" ? "◎" : "◈";
        },
        get color() {
          return theme.text.muted;
        },
        pending: "Notice",
        complete: true,
        get children() {
          return text();
        }
      });
    },
    get children() {
      var _el$77 = createElement("box"), _el$78 = createElement("text"), _el$79 = createElement("span"), _el$80 = createElement("span");
      insertNode(_el$77, _el$78);
      setProp(_el$77, "marginLeft", 3);
      setProp(_el$77, "onMouseOver", () => childID() && setHover(true));
      setProp(_el$77, "onMouseOut", () => setHover(false));
      setProp(_el$77, "onMouseUp", () => {
        if (renderer.getSelection()?.getSelectedText()) return;
        const id = childID();
        if (id) navigate({
          type: "session",
          sessionID: id
        });
      });
      insertNode(_el$78, _el$79);
      insertNode(_el$78, _el$80);
      setProp(_el$78, "wrapMode", "none");
      insert(_el$79, heading);
      insert(_el$80, suffix);
      effect((_p$) => {
        var _v$22 = {
          fg: color()
        }, _v$23 = {
          fg: theme.text.muted
        };
        _v$22 !== _p$.e && (_p$.e = setProp(_el$79, "style", _v$22, _p$.e));
        _v$23 !== _p$.t && (_p$.t = setProp(_el$80, "style", _v$23, _p$.t));
        return _p$;
      }, {
        e: void 0,
        t: void 0
      });
      return _el$77;
    }
  });
}
function SessionSkillMessage(props) {
  const theme = useTheme();
  return createComponent2(InlineToolRow, {
    icon: "→",
    get color() {
      return theme.text.muted;
    },
    pending: "Skill",
    complete: true,
    get children() {
      return ["Skill ", memo2(() => props.message.name)];
    }
  });
}
function CompactionMessage(props) {
  const ctx = use$1();
  const theme = useTheme();
  const {
    currentSyntax: syntax
  } = useThemes();
  const plugins = usePlugin();
  const status = () => props.message.status;
  const cancelled = () => props.message.status === "failed" && props.message.error.type === "aborted";
  const text = () => props.message.status === "failed" ? cancelled() ? "" : props.message.error.message : props.message.summary;
  const content = createMemo(() => text().trim());
  const links = useSessionLinks();
  const find = useFindHighlight(() => ({
    messageID: props.message.id,
    partID: "message",
    text: content()
  }));
  const color = () => status() === "failed" && !cancelled() ? theme.text.feedback.error.base : theme.text.muted;
  const usage = () => {
    if (props.message.status === "running" || !props.message.tokens) return;
    const tokens = props.message.tokens;
    const input = tokens.input + tokens.cache.read + tokens.cache.write;
    const output = tokens.output + tokens.reasoning;
    if (input + output <= 0) return;
    return `${number(input)} in · ${number(output)} out`;
  };
  return (() => {
    var _el$81 = createElement("box"), _el$82 = createElement("box"), _el$83 = createElement("box"), _el$84 = createElement("box"), _el$88 = createElement("text"), _el$93 = createElement("box");
    insertNode(_el$81, _el$82);
    insertNode(_el$82, _el$83);
    insertNode(_el$82, _el$84);
    insertNode(_el$82, _el$93);
    setProp(_el$82, "flexDirection", "row");
    setProp(_el$82, "alignItems", "center");
    setProp(_el$83, "border", ["top"]);
    setProp(_el$83, "flexGrow", 1);
    insertNode(_el$84, _el$88);
    setProp(_el$84, "flexDirection", "row");
    setProp(_el$84, "gap", 1);
    setProp(_el$84, "paddingLeft", 1);
    setProp(_el$84, "paddingRight", 1);
    insert(_el$84, createComponent2(Switch, {
      get children() {
        return [createComponent2(Match, {
          get when() {
            return status() === "running";
          },
          get children() {
            return createComponent2(Show, {
              get when() {
                return ctx.config.animations ?? true;
              },
              get fallback() {
                return (() => {
                  var _el$96 = createElement("text");
                  insertNode(_el$96, createTextNode(`⋯`));
                  effect((_$p) => setProp(_el$96, "fg", color(), _$p));
                  return _el$96;
                })();
              },
              get children() {
                var _el$85 = createElement("spinner");
                setProp(_el$85, "frames", SPINNER_FRAMES);
                setProp(_el$85, "interval", 80);
                effect((_$p) => setProp(_el$85, "color", color(), _$p));
                return _el$85;
              }
            });
          }
        }), createComponent2(Match, {
          get when() {
            return memo2(() => status() === "failed")() && !cancelled();
          },
          get children() {
            var _el$86 = createElement("text");
            insertNode(_el$86, createTextNode(`✗`));
            effect((_$p) => setProp(_el$86, "fg", color(), _$p));
            return _el$86;
          }
        })];
      }
    }), _el$88);
    insert(_el$88, () => props.message.status === "completed" && props.message.native?.messages ? "Provider compaction" : "Compaction");
    insert(_el$84, createComponent2(Show, {
      get when() {
        return cancelled();
      },
      get children() {
        var _el$89 = createElement("text");
        insertNode(_el$89, createTextNode(`· cancelled`));
        effect((_$p) => setProp(_el$89, "fg", color(), _$p));
        return _el$89;
      }
    }), null);
    insert(_el$84, createComponent2(Show, {
      get when() {
        return usage();
      },
      get children() {
        var _el$91 = createElement("text"), _el$92 = createTextNode(`· `);
        insertNode(_el$91, _el$92);
        insert(_el$91, usage, null);
        effect((_$p) => setProp(_el$91, "fg", color(), _$p));
        return _el$91;
      }
    }), null);
    setProp(_el$93, "border", ["top"]);
    setProp(_el$93, "flexGrow", 1);
    insert(_el$81, createComponent2(Show, {
      get when() {
        return content();
      },
      get children() {
        var _el$94 = createElement("box"), _el$95 = createElement("markdown");
        insertNode(_el$94, _el$95);
        setProp(_el$94, "paddingTop", 1);
        setProp(_el$94, "paddingLeft", 3);
        use((renderable) => {
          links(renderable);
          find(renderable);
        }, _el$95);
        effect((_p$) => {
          var _v$24 = syntax(), _v$25 = plugins.markdown(), _v$26 = status() === "running", _v$27 = content(), _v$28 = {
            style: "grid",
            cellPaddingX: 1,
            borderColor: theme.border.base
          }, _v$29 = ctx.markdownMode() === "rendered", _v$30 = theme.markdown.text, _v$31 = theme.background.base;
          _v$24 !== _p$.e && (_p$.e = setProp(_el$95, "syntaxStyle", _v$24, _p$.e));
          _v$25 !== _p$.t && (_p$.t = setProp(_el$95, "renderBlock", _v$25, _p$.t));
          _v$26 !== _p$.a && (_p$.a = setProp(_el$95, "streaming", _v$26, _p$.a));
          _v$27 !== _p$.o && (_p$.o = setProp(_el$95, "content", _v$27, _p$.o));
          _v$28 !== _p$.i && (_p$.i = setProp(_el$95, "tableOptions", _v$28, _p$.i));
          _v$29 !== _p$.n && (_p$.n = setProp(_el$95, "conceal", _v$29, _p$.n));
          _v$30 !== _p$.s && (_p$.s = setProp(_el$95, "fg", _v$30, _p$.s));
          _v$31 !== _p$.h && (_p$.h = setProp(_el$95, "bg", _v$31, _p$.h));
          return _p$;
        }, {
          e: void 0,
          t: void 0,
          a: void 0,
          o: void 0,
          i: void 0,
          n: void 0,
          s: void 0,
          h: void 0
        });
        return _el$94;
      }
    }), null);
    effect((_p$) => {
      var _v$32 = color(), _v$33 = color(), _v$34 = color();
      _v$32 !== _p$.e && (_p$.e = setProp(_el$83, "borderColor", _v$32, _p$.e));
      _v$33 !== _p$.t && (_p$.t = setProp(_el$88, "fg", _v$33, _p$.t));
      _v$34 !== _p$.a && (_p$.a = setProp(_el$93, "borderColor", _v$34, _p$.a));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0
    });
    return _el$81;
  })();
}
function CompactionQueued() {
  const theme = useTheme();
  return (() => {
    var _el$98 = createElement("box"), _el$99 = createElement("box"), _el$100 = createElement("box"), _el$101 = createElement("text"), _el$103 = createElement("text"), _el$105 = createElement("box");
    insertNode(_el$98, _el$99);
    insertNode(_el$98, _el$100);
    insertNode(_el$98, _el$105);
    setProp(_el$98, "flexDirection", "row");
    setProp(_el$98, "alignItems", "center");
    setProp(_el$99, "border", ["top"]);
    setProp(_el$99, "flexGrow", 1);
    insertNode(_el$100, _el$101);
    insertNode(_el$100, _el$103);
    setProp(_el$100, "flexDirection", "row");
    setProp(_el$100, "gap", 1);
    setProp(_el$100, "paddingLeft", 1);
    setProp(_el$100, "paddingRight", 1);
    insertNode(_el$101, createTextNode(`◇`));
    insertNode(_el$103, createTextNode(`Compaction queued`));
    setProp(_el$105, "border", ["top"]);
    setProp(_el$105, "flexGrow", 1);
    effect((_p$) => {
      var _v$35 = theme.border.base, _v$36 = theme.text.muted, _v$37 = theme.text.muted, _v$38 = theme.border.base;
      _v$35 !== _p$.e && (_p$.e = setProp(_el$99, "borderColor", _v$35, _p$.e));
      _v$36 !== _p$.t && (_p$.t = setProp(_el$101, "fg", _v$36, _p$.t));
      _v$37 !== _p$.a && (_p$.a = setProp(_el$103, "fg", _v$37, _p$.a));
      _v$38 !== _p$.o && (_p$.o = setProp(_el$105, "borderColor", _v$38, _p$.o));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0,
      o: void 0
    });
    return _el$98;
  })();
}
function RevertMessage(props) {
  const ctx = use$1();
  const theme = useTheme();
  const route = useRouteData();
  const client = useClient();
  const toast = useToast();
  const renderer = useRenderer();
  const [hover, setHover] = createSignal(false);
  const redoKey = Keymap.useShortcut("session.redo");
  return (() => {
    var _el$106 = createElement("box"), _el$107 = createElement("box"), _el$108 = createElement("text"), _el$109 = createTextNode(` message`), _el$110 = createTextNode(` reverted`), _el$112 = createElement("text"), _el$113 = createElement("span"), _el$114 = createTextNode(` or /redo to restore`);
    insertNode(_el$106, _el$107);
    setProp(_el$106, "onMouseOver", () => setHover(true));
    setProp(_el$106, "onMouseOut", () => setHover(false));
    setProp(_el$106, "onMouseUp", () => {
      if (renderer.getSelection()?.getSelectedText()) return;
      void (async () => {
        const error = await client.api.session.revert.clear({
          sessionID: route.sessionID
        }).then(() => void 0, (error2) => error2);
        if (error) toast.show({
          message: errorMessage(error),
          variant: "error",
          duration: 5e3
        });
      })();
    });
    setProp(_el$106, "flexShrink", 0);
    setProp(_el$106, "marginTop", 1);
    setProp(_el$106, "border", ["left"]);
    insertNode(_el$107, _el$108);
    insertNode(_el$107, _el$112);
    setProp(_el$107, "paddingTop", 1);
    setProp(_el$107, "paddingBottom", 1);
    setProp(_el$107, "paddingLeft", 2);
    setProp(_el$107, "paddingRight", 2);
    insertNode(_el$108, _el$109);
    insertNode(_el$108, _el$110);
    insert(_el$108, () => props.count, _el$109);
    insert(_el$108, () => props.count === 1 ? "" : "s", _el$110);
    insert(_el$107, createComponent2(Show, {
      get when() {
        return props.files.length > 0;
      },
      get children() {
        var _el$111 = createElement("box");
        setProp(_el$111, "paddingTop", 1);
        setProp(_el$111, "paddingBottom", 1);
        setProp(_el$111, "flexDirection", "column");
        insert(_el$111, createComponent2(For, {
          get each() {
            return props.files;
          },
          children: (file) => (() => {
            var _el$115 = createElement("box"), _el$116 = createElement("text");
            insertNode(_el$115, _el$116);
            setProp(_el$115, "flexDirection", "row");
            setProp(_el$115, "gap", 1);
            setProp(_el$115, "flexShrink", 0);
            insert(_el$116, () => statusLabel(file.status));
            insert(_el$115, createComponent2(FilePath, {
              get value() {
                return file.file;
              },
              get maxWidth() {
                return Math.max(2, ctx.width - 7 - (file.additions > 0 ? stringWidth(`+${file.additions}`) + 1 : 0) - (file.deletions > 0 ? stringWidth(`-${file.deletions}`) + 1 : 0));
              },
              get fg() {
                return theme.text.base;
              }
            }), null);
            insert(_el$115, createComponent2(Show, {
              get when() {
                return file.additions > 0;
              },
              get children() {
                var _el$117 = createElement("text"), _el$118 = createTextNode(`+`);
                insertNode(_el$117, _el$118);
                insert(_el$117, () => file.additions, null);
                effect((_$p) => setProp(_el$117, "fg", theme.diff.text.added, _$p));
                return _el$117;
              }
            }), null);
            insert(_el$115, createComponent2(Show, {
              get when() {
                return file.deletions > 0;
              },
              get children() {
                var _el$119 = createElement("text"), _el$120 = createTextNode(`-`);
                insertNode(_el$119, _el$120);
                insert(_el$119, () => file.deletions, null);
                effect((_$p) => setProp(_el$119, "fg", theme.diff.text.removed, _$p));
                return _el$119;
              }
            }), null);
            effect((_$p) => setProp(_el$116, "fg", theme.text.muted, _$p));
            return _el$115;
          })()
        }));
        return _el$111;
      }
    }), _el$112);
    insertNode(_el$112, _el$113);
    insertNode(_el$112, _el$114);
    insert(_el$113, redoKey);
    effect((_p$) => {
      var _v$39 = SplitBorder.customBorderChars, _v$40 = theme.background.raised.base, _v$41 = hover() ? theme.decrease(theme.background.raised.base) : theme.background.raised.base, _v$42 = theme.text.muted, _v$43 = theme.text.muted, _v$44 = {
        fg: theme.text.base
      };
      _v$39 !== _p$.e && (_p$.e = setProp(_el$106, "customBorderChars", _v$39, _p$.e));
      _v$40 !== _p$.t && (_p$.t = setProp(_el$106, "borderColor", _v$40, _p$.t));
      _v$41 !== _p$.a && (_p$.a = setProp(_el$107, "backgroundColor", _v$41, _p$.a));
      _v$42 !== _p$.o && (_p$.o = setProp(_el$108, "fg", _v$42, _p$.o));
      _v$43 !== _p$.i && (_p$.i = setProp(_el$112, "fg", _v$43, _p$.i));
      _v$44 !== _p$.n && (_p$.n = setProp(_el$113, "style", _v$44, _p$.n));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0,
      o: void 0,
      i: void 0,
      n: void 0
    });
    return _el$106;
  })();
}
function ShellMessage(props) {
  const error = createMemo(() => {
    if (props.message.status === "killed") return "Command cancelled";
    if (props.message.status === "timeout") return "Command timed out";
    if (props.message.exit !== void 0 && props.message.exit !== 0) return `Command exited with code ${props.message.exit}`;
  });
  return createComponent2(ShellDisplay, {
    get shellID() {
      return props.message.shellID;
    },
    get command() {
      return props.message.command;
    },
    get status() {
      return props.message.status === "running" ? "running" : "completed";
    },
    get output() {
      return props.message.output?.output;
    },
    get error() {
      return error();
    }
  });
}
function UserMessage(props) {
  const ctx = use$1();
  const newDesigns = useNewDesigns();
  const data = useData();
  const local = useLocal();
  const files = createMemo(() => deduplicateVisibleImages(props.message.files ?? []));
  const skills = createMemo(() => props.message.skills ?? []);
  const images = createMemo(() => files().flatMap((file) => file.mime.startsWith("image/") ? [{
    uri: "uri" in file ? file.uri : `data:${file.mime};base64,${file.data}`
  }] : []));
  const themes = useThemes();
  const theme = useTheme();
  const mode = themes.mode;
  const [hover, setHover] = createSignal(false);
  const color = createMemo(() => local.agent.color(data.session.get(ctx.sessionID)?.agent ?? "build"));
  const delivery = createMemo(() => ctx.pendingDelivery(props.message.id));
  const dialog = useDialog();
  const renderer = useRenderer();
  const updatePendingSteer = async (action) => {
    if (await ctx.mutatePending(action, props.message.id)) dialog.clear();
  };
  return createComponent2(Show, {
    get when() {
      return props.message.text.trim() || files().length || skills().length;
    },
    get children() {
      var _el$121 = createElement("box"), _el$122 = createElement("box");
      insertNode(_el$121, _el$122);
      setProp(_el$121, "border", ["left"]);
      insert(_el$121, createComponent2(SessionImages, {
        get images() {
          return images();
        },
        paddingLeft: 2
      }), _el$122);
      setProp(_el$122, "onMouseOver", () => {
        setHover(true);
      });
      setProp(_el$122, "onMouseOut", () => {
        setHover(false);
      });
      setProp(_el$122, "onMouseUp", (event) => {
        if (renderer.getSelection()?.getSelectedText()) return;
        if (clickedLink(renderer, event)) return;
        if (delivery() === "steer") {
          dialog.replace(() => createComponent2(DialogSelect, {
            title: "Pending steer",
            get renderFilter() {
              return !newDesigns();
            },
            options: [{
              title: "Move to queue",
              value: "queue"
            }, {
              title: "Delete",
              value: "cancel"
            }],
            onSelect: (option) => {
              void updatePendingSteer(option.value);
            }
          }));
          return;
        }
        const messageID = props.message.id;
        dialog.replace(() => createComponent2(DialogMessage, {
          messageID,
          get sessionID() {
            return ctx.sessionID;
          }
        }));
      });
      setProp(_el$122, "paddingTop", 1);
      setProp(_el$122, "paddingBottom", 1);
      setProp(_el$122, "paddingLeft", 2);
      setProp(_el$122, "paddingRight", 2);
      setProp(_el$122, "flexShrink", 0);
      insert(_el$122, createComponent2(FindText, {
        get part() {
          return {
            messageID: props.message.id,
            partID: "message",
            text: props.message.text
          };
        },
        get fg() {
          return theme.text.base;
        }
      }), null);
      insert(_el$122, createComponent2(Show, {
        get when() {
          return skills().length;
        },
        get children() {
          var _el$123 = createElement("box");
          setProp(_el$123, "flexDirection", "row");
          setProp(_el$123, "paddingTop", 1);
          setProp(_el$123, "gap", 1);
          setProp(_el$123, "flexWrap", "wrap");
          insert(_el$123, createComponent2(For, {
            get each() {
              return skills();
            },
            children: (skill) => (() => {
              var _el$125 = createElement("text"), _el$126 = createElement("span"), _el$128 = createElement("span");
              insertNode(_el$125, _el$126);
              insertNode(_el$125, _el$128);
              insertNode(_el$126, createTextNode(` skill `));
              insert(_el$128, () => ` ${skill.name} `);
              effect((_p$) => {
                var _v$49 = theme.text.base, _v$50 = {
                  bg: theme.hue.accent[mode() === "light" ? 300 : 200],
                  fg: theme.background.raised.base,
                  bold: true
                }, _v$51 = {
                  bg: theme.decrease(theme.background.raised.base),
                  fg: theme.text.muted
                };
                _v$49 !== _p$.e && (_p$.e = setProp(_el$125, "fg", _v$49, _p$.e));
                _v$50 !== _p$.t && (_p$.t = setProp(_el$126, "style", _v$50, _p$.t));
                _v$51 !== _p$.a && (_p$.a = setProp(_el$128, "style", _v$51, _p$.a));
                return _p$;
              }, {
                e: void 0,
                t: void 0,
                a: void 0
              });
              return _el$125;
            })()
          }));
          return _el$123;
        }
      }), null);
      insert(_el$122, createComponent2(Show, {
        get when() {
          return files().length;
        },
        get children() {
          var _el$124 = createElement("box");
          setProp(_el$124, "flexDirection", "row");
          setProp(_el$124, "paddingTop", 1);
          setProp(_el$124, "gap", 1);
          setProp(_el$124, "flexWrap", "wrap");
          insert(_el$124, createComponent2(For, {
            get each() {
              return files();
            },
            children: (file) => {
              const label = file.mime === "application/x-directory" ? "dir" : "file";
              return (() => {
                var _el$129 = createElement("text"), _el$130 = createElement("span"), _el$131 = createElement("span"), _el$132 = createTextNode(` `), _el$133 = createTextNode(` `);
                insertNode(_el$129, _el$130);
                insertNode(_el$129, _el$131);
                insert(_el$130, ` ${label} `);
                insertNode(_el$131, _el$132);
                insertNode(_el$131, _el$133);
                insert(_el$131, () => file.name ?? (file.source.type === "uri" ? file.source.uri : "attachment"), _el$133);
                effect((_p$) => {
                  var _v$52 = theme.text.base, _v$53 = {
                    bg: theme.hue.accent[mode() === "light" ? 300 : 200],
                    fg: theme.background.raised.base,
                    bold: true
                  }, _v$54 = {
                    bg: theme.decrease(theme.background.raised.base),
                    fg: theme.text.muted
                  };
                  _v$52 !== _p$.e && (_p$.e = setProp(_el$129, "fg", _v$52, _p$.e));
                  _v$53 !== _p$.t && (_p$.t = setProp(_el$130, "style", _v$53, _p$.t));
                  _v$54 !== _p$.a && (_p$.a = setProp(_el$131, "style", _v$54, _p$.a));
                  return _p$;
                }, {
                  e: void 0,
                  t: void 0,
                  a: void 0
                });
                return _el$129;
              })();
            }
          }));
          return _el$124;
        }
      }), null);
      effect((_p$) => {
        var _v$45 = delivery() ? theme.border.base : color(), _v$46 = SplitBorder.customBorderChars, _v$47 = theme.background.raised.base, _v$48 = hover() ? theme.decrease(theme.background.raised.base) : theme.background.raised.base;
        _v$45 !== _p$.e && (_p$.e = setProp(_el$121, "borderColor", _v$45, _p$.e));
        _v$46 !== _p$.t && (_p$.t = setProp(_el$121, "customBorderChars", _v$46, _p$.t));
        _v$47 !== _p$.a && (_p$.a = setProp(_el$121, "backgroundColor", _v$47, _p$.a));
        _v$48 !== _p$.o && (_p$.o = setProp(_el$122, "backgroundColor", _v$48, _p$.o));
        return _p$;
      }, {
        e: void 0,
        t: void 0,
        a: void 0,
        o: void 0
      });
      return _el$121;
    }
  });
}
function QueuedPromptDock(props) {
  const theme = useTheme();
  const [hover, setHover] = createSignal(false);
  const next = createMemo(() => props.prompts[0]?.text.replaceAll("\n", " "));
  return (() => {
    var _el$134 = createElement("box"), _el$135 = createElement("box"), _el$136 = createElement("text"), _el$137 = createElement("span"), _el$138 = createTextNode(` queued`);
    insertNode(_el$134, _el$135);
    setProp(_el$134, "marginBottom", 1);
    setProp(_el$134, "border", ["left"]);
    setProp(_el$134, "onMouseOver", () => setHover(true));
    setProp(_el$134, "onMouseOut", () => setHover(false));
    insertNode(_el$135, _el$136);
    setProp(_el$135, "width", "100%");
    setProp(_el$135, "paddingTop", 1);
    setProp(_el$135, "paddingBottom", 1);
    setProp(_el$135, "paddingLeft", 2);
    setProp(_el$135, "paddingRight", 2);
    setProp(_el$135, "flexDirection", "row");
    insertNode(_el$136, _el$137);
    setProp(_el$136, "wrapMode", "none");
    setProp(_el$136, "truncate", true);
    setProp(_el$136, "flexGrow", 1);
    setProp(_el$136, "flexShrink", 1);
    setProp(_el$136, "minWidth", 0);
    insertNode(_el$137, _el$138);
    insert(_el$137, () => props.prompts.length, _el$138);
    insert(_el$136, createComponent2(Show, {
      get when() {
        return next();
      },
      children: (text) => [" · ", memo2(text)]
    }), null);
    effect((_p$) => {
      var _v$55 = theme.border.base, _v$56 = SplitBorder.customBorderChars, _v$57 = props.onOpen, _v$58 = hover() ? theme.decrease(theme.background.raised.base) : theme.background.raised.base, _v$59 = theme.text.muted, _v$60 = {
        fg: theme.text.base
      };
      _v$55 !== _p$.e && (_p$.e = setProp(_el$134, "borderColor", _v$55, _p$.e));
      _v$56 !== _p$.t && (_p$.t = setProp(_el$134, "customBorderChars", _v$56, _p$.t));
      _v$57 !== _p$.a && (_p$.a = setProp(_el$134, "onMouseUp", _v$57, _p$.a));
      _v$58 !== _p$.o && (_p$.o = setProp(_el$135, "backgroundColor", _v$58, _p$.o));
      _v$59 !== _p$.i && (_p$.i = setProp(_el$136, "fg", _v$59, _p$.i));
      _v$60 !== _p$.n && (_p$.n = setProp(_el$137, "style", _v$60, _p$.n));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0,
      o: void 0,
      i: void 0,
      n: void 0
    });
    return _el$134;
  })();
}
function freeLimitReset(delay, base) {
  if (delay === void 0 || !Number.isFinite(delay) || delay < 0 || delay > 7 * 864e5 || !Number.isFinite(base)) return;
  const at = base + delay;
  if (Number.isNaN(new Date(at).getTime())) return;
  const now = Date.now();
  return new Date(at).toDateString() === new Date(now).toDateString() && at - now < 864e5 ? time(at) : datetime(at);
}
function FreeLimitNotice(props) {
  const theme = useTheme();
  const reset = createMemo(() => freeLimitReset(props.message.error?.retryAfterMs, props.message.time.completed ?? props.message.time.created));
  return (() => {
    var _el$139 = createElement("box"), _el$140 = createElement("text"), _el$141 = createTextNode(`You've used today's free messages.`), _el$142 = createElement("text"), _el$143 = createTextNode(`Upgrade to OpenCode Go → `), _el$144 = createElement("span"), _el$146 = createTextNode(` · Switch model → `), _el$148 = createElement("span");
    insertNode(_el$139, _el$140);
    insertNode(_el$139, _el$142);
    setProp(_el$139, "paddingLeft", 3);
    setProp(_el$139, "flexDirection", "column");
    insertNode(_el$140, _el$141);
    insert(_el$140, (() => {
      var _c$ = memo2(() => !!reset());
      return () => _c$() ? ` They reset at ${reset()}.` : "";
    })(), null);
    insertNode(_el$142, _el$143);
    insertNode(_el$142, _el$144);
    insertNode(_el$142, _el$146);
    insertNode(_el$142, _el$148);
    insertNode(_el$144, createTextNode(`/connect`));
    insertNode(_el$148, createTextNode(`/models`));
    effect((_p$) => {
      var _v$61 = theme.text.muted, _v$62 = theme.text.muted, _v$63 = {
        fg: theme.text.base
      }, _v$64 = {
        fg: theme.text.base
      };
      _v$61 !== _p$.e && (_p$.e = setProp(_el$140, "fg", _v$61, _p$.e));
      _v$62 !== _p$.t && (_p$.t = setProp(_el$142, "fg", _v$62, _p$.t));
      _v$63 !== _p$.a && (_p$.a = setProp(_el$144, "style", _v$63, _p$.a));
      _v$64 !== _p$.o && (_p$.o = setProp(_el$148, "style", _v$64, _p$.o));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0,
      o: void 0
    });
    return _el$139;
  })();
}
function AssistantRetry(props) {
  const theme = useTheme();
  const [seconds, setSeconds] = createSignal(0);
  createEffect(() => {
    const at = props.retry?.at;
    if (at === void 0) return;
    const update = () => setSeconds(Math.max(0, Math.ceil((at - Date.now()) / 1e3)));
    if (update() === 0) return;
    const timer = setInterval(() => {
      if (update() === 0) clearInterval(timer);
    }, 1e3);
    onCleanup(() => clearInterval(timer));
  });
  return createComponent2(Show, {
    get when() {
      return props.retry;
    },
    children: (retry) => (() => {
      var _el$150 = createElement("box"), _el$151 = createElement("text"), _el$152 = createTextNode(`⚠ `), _el$153 = createTextNode(` · attempt `), _el$154 = createTextNode(` · `);
      insertNode(_el$150, _el$151);
      setProp(_el$150, "paddingLeft", 3);
      insertNode(_el$151, _el$152);
      insertNode(_el$151, _el$153);
      insertNode(_el$151, _el$154);
      insert(_el$151, (() => {
        var _c$2 = memo2(() => seconds() > 0);
        return () => _c$2() ? `Retrying in ${seconds()}s` : "Retry due";
      })(), _el$153);
      insert(_el$151, () => retry().attempt, _el$154);
      insert(_el$151, () => retry().error.message, null);
      effect((_$p) => setProp(_el$151, "fg", theme.text.feedback.warning.base, _$p));
      return _el$150;
    })()
  });
}
function ToolPart(props) {
  const display = createMemo(() => toolDisplay(props.part.name));
  const toolprops = {
    get metadata() {
      return toolDisplayMetadata(props.part.state);
    },
    get input() {
      return typeof props.part.state.input === "string" ? {} : props.part.state.input;
    },
    get output() {
      if (props.part.state.status === "streaming") return void 0;
      return toolDisplayContent(props.part.state).flatMap((content2) => content2.type === "text" ? [content2.text] : [content2.name ?? content2.uri]).join("\n");
    },
    get tool() {
      return props.part.name;
    },
    get part() {
      return props.part;
    }
  };
  const content = createComponent2(Switch, {
    get children() {
      return [createComponent2(Match, {
        get when() {
          return display() === "shell";
        },
        get children() {
          return createComponent2(Shell, toolprops);
        }
      }), createComponent2(Match, {
        get when() {
          return display() === "glob";
        },
        get children() {
          return createComponent2(Glob, toolprops);
        }
      }), createComponent2(Match, {
        get when() {
          return display() === "read";
        },
        get children() {
          return createComponent2(Read, toolprops);
        }
      }), createComponent2(Match, {
        get when() {
          return display() === "grep";
        },
        get children() {
          return createComponent2(Grep, toolprops);
        }
      }), createComponent2(Match, {
        get when() {
          return display() === "webfetch";
        },
        get children() {
          return createComponent2(WebFetch, toolprops);
        }
      }), createComponent2(Match, {
        get when() {
          return display() === "websearch";
        },
        get children() {
          return createComponent2(WebSearch, toolprops);
        }
      }), createComponent2(Match, {
        get when() {
          return display() === "write";
        },
        get children() {
          return createComponent2(Write, toolprops);
        }
      }), createComponent2(Match, {
        get when() {
          return display() === "edit";
        },
        get children() {
          return createComponent2(Edit, toolprops);
        }
      }), createComponent2(Match, {
        get when() {
          return display() === "subagent";
        },
        get children() {
          return createComponent2(Subagent, toolprops);
        }
      }), createComponent2(Match, {
        get when() {
          return display() === "execute";
        },
        get children() {
          return createComponent2(Execute, toolprops);
        }
      }), createComponent2(Match, {
        get when() {
          return display() === "patch";
        },
        get children() {
          return createComponent2(ApplyPatch, toolprops);
        }
      }), createComponent2(Match, {
        get when() {
          return display() === "todowrite";
        },
        get children() {
          return createComponent2(TodoWrite, toolprops);
        }
      }), createComponent2(Match, {
        get when() {
          return display() === "question";
        },
        get children() {
          return createComponent2(Question, toolprops);
        }
      }), createComponent2(Match, {
        get when() {
          return display() === "skill";
        },
        get children() {
          return createComponent2(Skill, toolprops);
        }
      }), createComponent2(Match, {
        when: true,
        get children() {
          return createComponent2(GenericTool, toolprops);
        }
      })];
    }
  });
  return [content, createComponent2(Show, {
    get when() {
      return props.images !== false;
    },
    get children() {
      return createComponent2(ToolImages, {
        get parts() {
          return [props.part];
        }
      });
    }
  })];
}
function ToolImages(props) {
  const images = createMemo(() => props.parts.flatMap(inlineToolImages));
  return createComponent2(SessionImages, {
    get images() {
      return images();
    }
  });
}
function SessionImages(props) {
  const ctx = use$1();
  const dialog = useDialog();
  const images = createMemo(() => ctx.config.session?.image_preview ? props.images : []);
  const height = createMemo(() => Math.max(4, Math.min(8, Math.floor(ctx.terminal.height / 4))));
  const visible = createMemo(() => images().slice(0, 3));
  return createComponent2(Show, {
    get when() {
      return visible().length > 0;
    },
    get children() {
      var _el$156 = createElement("box");
      setProp(_el$156, "flexDirection", "row");
      setProp(_el$156, "flexShrink", 0);
      setProp(_el$156, "paddingTop", 1);
      setProp(_el$156, "paddingRight", 2);
      setProp(_el$156, "paddingBottom", 1);
      setProp(_el$156, "gap", 1);
      insert(_el$156, createComponent2(For, {
        get each() {
          return visible();
        },
        children: (image, index) => {
          const media = createMediaSource(() => image.uri);
          return (() => {
            var _el$161 = createElement("box");
            setProp(_el$161, "flexShrink", 1);
            setProp(_el$161, "alignItems", "center");
            setProp(_el$161, "justifyContent", "center");
            setProp(_el$161, "onMouseUp", (event) => {
              if (event.button !== 0) return;
              event.stopPropagation();
              dialog.replace(() => createComponent2(DialogImagePreview, {
                get images() {
                  return images();
                },
                get initial() {
                  return index();
                }
              }));
            });
            insert(_el$161, createComponent2(Show, {
              get when() {
                return !media.failed();
              },
              get fallback() {
                return (() => {
                  var _el$163 = createElement("text");
                  insertNode(_el$163, createTextNode(`No preview`));
                  return _el$163;
                })();
              },
              get children() {
                var _el$162 = createElement("image");
                setProp(_el$162, "fit", "cover");
                setProp(_el$162, "protocol", "auto");
                setProp(_el$162, "width", "100%");
                setProp(_el$162, "height", "100%");
                effect((_p$) => {
                  var _v$65 = media.source(), _v$66 = media.onError;
                  _v$65 !== _p$.e && (_p$.e = setProp(_el$162, "source", _v$65, _p$.e));
                  _v$66 !== _p$.t && (_p$.t = setProp(_el$162, "onError", _v$66, _p$.t));
                  return _p$;
                }, {
                  e: void 0,
                  t: void 0
                });
                return _el$162;
              }
            }));
            effect((_p$) => {
              var _v$67 = height() * 2, _v$68 = height(), _v$69 = height() * 2;
              _v$67 !== _p$.e && (_p$.e = setProp(_el$161, "width", _v$67, _p$.e));
              _v$68 !== _p$.t && (_p$.t = setProp(_el$161, "height", _v$68, _p$.t));
              _v$69 !== _p$.a && (_p$.a = setProp(_el$161, "flexBasis", _v$69, _p$.a));
              return _p$;
            }, {
              e: void 0,
              t: void 0,
              a: void 0
            });
            return _el$161;
          })();
        }
      }), null);
      insert(_el$156, createComponent2(Show, {
        get when() {
          return images().length > visible().length;
        },
        get children() {
          var _el$157 = createElement("box"), _el$158 = createElement("text"), _el$159 = createTextNode(`+`), _el$160 = createTextNode(` more`);
          insertNode(_el$157, _el$158);
          setProp(_el$157, "width", 8);
          setProp(_el$157, "flexShrink", 1);
          setProp(_el$157, "alignItems", "center");
          setProp(_el$157, "justifyContent", "center");
          insertNode(_el$158, _el$159);
          insertNode(_el$158, _el$160);
          setProp(_el$158, "wrapMode", "none");
          setProp(_el$158, "truncate", true);
          insert(_el$158, () => images().length - visible().length, _el$160);
          effect((_$p) => setProp(_el$157, "height", height(), _$p));
          return _el$157;
        }
      }), null);
      effect((_$p) => setProp(_el$156, "paddingLeft", props.paddingLeft ?? 3, _$p));
      return _el$156;
    }
  });
}
function inlineToolImages(part) {
  return toolDisplayContent(part.state).flatMap((content) => content.type === "file" && content.mime.startsWith("image/") && // An emptied `data:` URI is a payload the store dropped while previews were off.
  (content.uri.startsWith("data:image/") && !content.uri.endsWith(",") || mediaHashFromUri(content.uri)) ? [{
    uri: content.uri
  }] : []);
}
function GenericTool(props) {
  const theme = useTheme();
  const output = createMemo(() => stripAnsi(props.output?.trim() ?? ""));
  const input = createMemo(() => Object.entries(props.input));
  const [expanded, setExpanded] = createSignal(false);
  const expandable = createMemo(() => input().length > 0 || output().length > 0);
  const loading = createMemo(() => props.part.state.status === "streaming" || props.part.state.status === "running");
  return [createComponent2(InlineTool, {
    get icon() {
      return props.part.state.status === "error" ? "✗" : "✓";
    },
    get complete() {
      return props.part.state.status === "completed";
    },
    get pending() {
      return props.tool;
    },
    get spinner() {
      return loading();
    },
    get part() {
      return props.part;
    },
    get onClick() {
      return expandable() ? () => setExpanded((value) => !value) : void 0;
    },
    get children() {
      return genericToolSummary(props.tool, props.input);
    }
  }), createComponent2(Show, {
    get when() {
      return expanded();
    },
    get children() {
      var _el$165 = createElement("box");
      setProp(_el$165, "paddingLeft", 3 + INLINE_TOOL_ICON_WIDTH);
      insert(_el$165, createComponent2(For, {
        get each() {
          return input();
        },
        children: ([key, value]) => (() => {
          var _el$166 = createElement("box"), _el$167 = createElement("text"), _el$168 = createTextNode(`: `), _el$170 = createElement("text");
          insertNode(_el$166, _el$167);
          insertNode(_el$166, _el$170);
          setProp(_el$166, "flexDirection", "row");
          insertNode(_el$167, _el$168);
          setProp(_el$167, "flexShrink", 0);
          insert(_el$167, key, _el$168);
          setProp(_el$170, "flexGrow", 1);
          setProp(_el$170, "wrapMode", "word");
          insert(_el$170, () => typeof value === "string" ? value : JSON.stringify(value, null, 2));
          effect((_p$) => {
            var _v$70 = theme.text.muted, _v$71 = theme.text.base;
            _v$70 !== _p$.e && (_p$.e = setProp(_el$167, "fg", _v$70, _p$.e));
            _v$71 !== _p$.t && (_p$.t = setProp(_el$170, "fg", _v$71, _p$.t));
            return _p$;
          }, {
            e: void 0,
            t: void 0
          });
          return _el$166;
        })()
      }), null);
      insert(_el$165, createComponent2(Show, {
        get when() {
          return output();
        },
        children: (value) => (() => {
          var _el$171 = createElement("box"), _el$172 = createElement("text"), _el$173 = createTextNode(`output: `), _el$175 = createElement("text");
          insertNode(_el$171, _el$172);
          insertNode(_el$171, _el$175);
          setProp(_el$171, "flexDirection", "row");
          insertNode(_el$172, _el$173);
          setProp(_el$172, "flexShrink", 0);
          setProp(_el$175, "flexGrow", 1);
          setProp(_el$175, "wrapMode", "word");
          insert(_el$175, value);
          effect((_p$) => {
            var _v$72 = theme.text.muted, _v$73 = theme.text.base;
            _v$72 !== _p$.e && (_p$.e = setProp(_el$172, "fg", _v$72, _p$.e));
            _v$73 !== _p$.t && (_p$.t = setProp(_el$175, "fg", _v$73, _p$.t));
            return _p$;
          }, {
            e: void 0,
            t: void 0
          });
          return _el$171;
        })()
      }), null);
      return _el$165;
    }
  })];
}
function genericToolSummary(tool, input) {
  const args = primitiveInputSummary(input).replace(/\s+/g, " ");
  return `${tool}${args ? ` ${args}` : ""}`;
}
function useToolPermission(part) {
  const ctx = use$1();
  const data = useData();
  const local = useLocal();
  return createMemo(() => {
    if (local.permission.mode === "autoaccept") return false;
    const request = data.session.permission.list(ctx.sessionID)?.[0];
    return request?.source?.type === "tool" && request.source.id === part()?.id;
  });
}
function InlineTool(props) {
  const theme = useTheme();
  const renderer = useRenderer();
  const [hover, setHover] = createSignal(false);
  const [errorExpanded, setErrorExpanded] = createSignal(false);
  const permission = useToolPermission(() => props.part);
  const error = createMemo(() => !props.running && props.part.state.status === "error" ? stripAnsi(props.part.state.error.message) : void 0);
  const denied = createMemo(() => error()?.includes("QuestionRejectedError") || error()?.includes("rejected permission") || error()?.includes("specified a rule") || error()?.includes("user dismissed"));
  const failed = createMemo(() => Boolean(error() && !denied()));
  const clickable = createMemo(() => Boolean(props.onClick || failed()));
  const fg = createMemo(() => {
    if (props.color) return props.color;
    if (permission()) return theme.text.feedback.warning.base;
    if (failed()) return theme.text.feedback.error.base;
    if (hover() && props.onClick) return theme.text.base;
    return theme.text.muted;
  });
  return createComponent2(InlineToolRow, {
    get icon() {
      return props.icon;
    },
    get color() {
      return fg();
    },
    get errorColor() {
      return theme.text.feedback.error.base;
    },
    get failed() {
      return failed();
    },
    get denied() {
      return Boolean(denied());
    },
    get error() {
      return error();
    },
    get errorExpanded() {
      return errorExpanded();
    },
    get complete() {
      return props.complete;
    },
    get pending() {
      return props.pending;
    },
    get spinner() {
      return props.spinner;
    },
    get status() {
      return props.status;
    },
    onMouseOver: () => clickable() && setHover(true),
    onMouseOut: () => setHover(false),
    onMouseUp: () => {
      if (renderer.getSelection()?.getSelectedText()) return;
      if (failed()) {
        if (props.onErrorClick) return props.onErrorClick();
        setErrorExpanded((value) => !value);
        return;
      }
      props.onClick?.();
    },
    get children() {
      return props.children;
    }
  });
}
function StatusBadge(props) {
  const theme = useTheme();
  const background = () => props.raised ? theme.background.raised.base : theme.background.base;
  return (() => {
    var _el$176 = createElement("text"), _el$177 = createTextNode(` `), _el$178 = createTextNode(` `);
    insertNode(_el$176, _el$177);
    insertNode(_el$176, _el$178);
    setProp(_el$176, "flexShrink", 0);
    insert(_el$176, () => props.children, _el$178);
    effect((_p$) => {
      var _v$74 = theme.decrease(background()), _v$75 = theme.text.muted;
      _v$74 !== _p$.e && (_p$.e = setProp(_el$176, "bg", _v$74, _p$.e));
      _v$75 !== _p$.t && (_p$.t = setProp(_el$176, "fg", _v$75, _p$.t));
      return _p$;
    }, {
      e: void 0,
      t: void 0
    });
    return _el$176;
  })();
}
function BlockTool(props) {
  const theme = useTheme();
  const background = () => theme.background.raised.base;
  const ctx = use$1();
  const renderer = useRenderer();
  const [hover, setHover] = createSignal(false);
  const error = createMemo(() => stripAnsi(props.error ?? (props.part?.state.status === "error" ? props.part.state.error.message : "")));
  const permission = useToolPermission(() => props.part);
  return (() => {
    var _el$179 = createElement("box");
    setProp(_el$179, "border", ["left"]);
    setProp(_el$179, "flexShrink", 0);
    setProp(_el$179, "paddingTop", 1);
    setProp(_el$179, "paddingBottom", 1);
    setProp(_el$179, "paddingLeft", 2);
    setProp(_el$179, "paddingRight", 2);
    setProp(_el$179, "gap", 1);
    setProp(_el$179, "onMouseOver", () => props.onClick && setHover(true));
    setProp(_el$179, "onMouseOut", () => setHover(false));
    setProp(_el$179, "onMouseUp", () => {
      if (renderer.getSelection()?.getSelectedText()) return;
      props.onClick?.();
    });
    insert(_el$179, createComponent2(Show, {
      get when() {
        return props.path;
      },
      get fallback() {
        return createComponent2(Show, {
          get when() {
            return props.title;
          },
          children: (title) => createComponent2(Show, {
            get when() {
              return props.spinner;
            },
            get fallback() {
              return (() => {
                var _el$181 = createElement("text");
                insert(_el$181, title);
                effect((_$p) => setProp(_el$181, "fg", permission() ? theme.text.feedback.warning.base : props.headerColor ?? theme.text.muted, _$p));
                return _el$181;
              })();
            },
            get children() {
              return createComponent2(Spinner, {
                get color() {
                  return memo2(() => !!permission())() ? theme.text.feedback.warning.base : theme.text.muted;
                },
                get children() {
                  return title().replace(/^# /, "");
                }
              });
            }
          })
        });
      },
      children: (path2) => (() => {
        var _el$182 = createElement("box");
        setProp(_el$182, "flexDirection", "row");
        setProp(_el$182, "gap", 1);
        setProp(_el$182, "minWidth", 0);
        insert(_el$182, createComponent2(Show, {
          get when() {
            return props.spinner;
          },
          get fallback() {
            return (() => {
              var _el$183 = createElement("text");
              setProp(_el$183, "flexShrink", 0);
              insert(_el$183, () => path2().label);
              effect((_$p) => setProp(_el$183, "fg", permission() ? theme.text.feedback.warning.base : props.headerColor ?? theme.text.muted, _$p));
              return _el$183;
            })();
          },
          get children() {
            return createComponent2(Spinner, {
              get color() {
                return memo2(() => !!permission())() ? theme.text.feedback.warning.base : theme.text.muted;
              },
              get children() {
                return path2().label.replace(/^# /, "");
              }
            });
          }
        }), null);
        insert(_el$182, createComponent2(FilePath, {
          get value() {
            return path2().value;
          },
          get maxWidth() {
            return Math.max(2, ctx.width - 6 - stringWidth(path2().label) - (props.spinner ? 2 : 0));
          },
          get fg() {
            return memo2(() => !!permission())() ? theme.text.feedback.warning.base : props.headerColor ?? theme.text.muted;
          }
        }), null);
        return _el$182;
      })()
    }), null);
    insert(_el$179, () => props.children, null);
    insert(_el$179, createComponent2(Show, {
      get when() {
        return error();
      },
      get children() {
        var _el$180 = createElement("text");
        insert(_el$180, error);
        effect((_$p) => setProp(_el$180, "fg", props.errorColor ?? theme.text.feedback.error.base, _$p));
        return _el$180;
      }
    }), null);
    effect((_p$) => {
      var _v$76 = hover() ? theme.decrease(background()) : background(), _v$77 = SplitBorder.customBorderChars, _v$78 = theme.background.base;
      _v$76 !== _p$.e && (_p$.e = setProp(_el$179, "backgroundColor", _v$76, _p$.e));
      _v$77 !== _p$.t && (_p$.t = setProp(_el$179, "customBorderChars", _v$77, _p$.t));
      _v$78 !== _p$.a && (_p$.a = setProp(_el$179, "borderColor", _v$78, _p$.a));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0
    });
    return _el$179;
  })();
}
const SHELL_DISPLAY_LIMIT = 1024 * 1024;
function Shell(props) {
  const stopped = createMemo(() => stoppedShell(props.part, props.metadata));
  return createComponent2(ShellDisplay, {
    get part() {
      return props.part;
    },
    get shellID() {
      return stringValue(props.metadata.shellID);
    },
    get command() {
      return stringValue(props.input.command);
    },
    get workdir() {
      return stringValue(props.input.workdir);
    },
    get status() {
      return props.part.state.status;
    },
    get background() {
      return memo2(() => props.part.state.status === "completed")() && props.metadata.status === "running";
    },
    get output() {
      return stopped()?.output ?? (stringValue(props.metadata.shellID) ? void 0 : props.output);
    },
    get error() {
      return stopped()?.notice;
    }
  });
}
function stoppedShell(part, metadata) {
  if (part.state.status !== "error" || metadata.interrupted !== true) return;
  const notice = stringValue(metadata.notice);
  const message = part.state.error.message;
  if (!notice || !message.endsWith(notice)) return;
  return {
    output: message.slice(0, -notice.length).replace(/\n+$/, ""),
    notice
  };
}
function ShellDisplay(props) {
  const theme = useTheme();
  const ctx = use$1();
  const client = useClient();
  const data = useData();
  const pathFormatter = usePathFormatter();
  const location = data.shell.get(props.shellID ?? "")?.location ?? data.session.get(ctx.sessionID)?.location;
  const permission = useToolPermission(() => props.part);
  const color = createMemo(() => permission() ? theme.text.feedback.warning.base : theme.text.base);
  const backgroundRunning = createMemo(() => {
    const id = props.shellID;
    return Boolean(id && data.shell.get(id));
  });
  const isRunning = createMemo(() => props.status === "running" || backgroundRunning());
  const workdir = createMemo(() => pathFormatter.format(props.workdir));
  const [expanded, setExpanded] = createSignal(false);
  const [backgroundOutput, setBackgroundOutput] = createSignal("");
  const [outputTruncated, setOutputTruncated] = createSignal(false);
  let loading = false;
  let drainRequested = false;
  let cursor = 0;
  let wasRunning = false;
  const loadBackgroundOutput = async (drain = false) => {
    if (props.status === "completed" && props.output !== void 0) return;
    const id = props.shellID;
    if (!id) return;
    if (loading) {
      if (drain) drainRequested = true;
      return;
    }
    loading = true;
    do {
      const response = await client.api.shell.output({
        id,
        cursor,
        limit: SHELL_DISPLAY_LIMIT,
        location: location ? {
          directory: location.directory
        } : void 0
      }).catch(() => void 0);
      if (!response) break;
      if (response.data.output) setBackgroundOutput((output2) => {
        const next = stripAnsi(output2 + response.data.output);
        if (next.length <= SHELL_DISPLAY_LIMIT) return next;
        setOutputTruncated(true);
        return tail(next, SHELL_DISPLAY_LIMIT);
      });
      if (response.data.cursor <= cursor) break;
      cursor = response.data.cursor;
      if (!drain || cursor >= response.data.size) break;
      const tail$1 = Math.max(cursor, response.data.size - SHELL_DISPLAY_LIMIT);
      if (tail$1 > cursor) {
        cursor = tail$1;
        setOutputTruncated(true);
      }
    } while (true);
    loading = false;
    if (drainRequested) {
      drainRequested = false;
      void loadBackgroundOutput(true);
    }
  };
  createEffect(() => {
    const running = backgroundRunning();
    if (!running) {
      if (wasRunning) void loadBackgroundOutput(true);
      wasRunning = false;
      return;
    }
    wasRunning = true;
    if (props.background && !expanded()) return;
    void loadBackgroundOutput();
    const interval = setInterval(() => void loadBackgroundOutput(), 1e3);
    onCleanup(() => clearInterval(interval));
  });
  const output = createMemo(() => {
    if (props.status === "streaming") return "";
    if (props.shellID) {
      if (props.background && !expanded()) return "";
      if (props.status === "completed" && props.output !== void 0) return stripAnsi(props.output.trim());
      const text = stripAnsi((backgroundOutput() || props.output || "").trim());
      return outputTruncated() ? `[earlier output omitted]
${text}` : text;
    }
    return stripAnsi(props.output?.trim() ?? "");
  });
  const maxLines = 10;
  const maxChars = createMemo(() => maxLines * Math.max(20, ctx.width - 8 - (isRunning() ? 2 : 0)));
  const prefix = createMemo(() => workdir() && workdir() !== "." ? `cd ${workdir()} && ` : "");
  const input = createMemo(() => props.command ? `${isRunning() ? "" : "$ "}${prefix()}${props.command}` : "");
  const collapsed = createMemo(() => collapseShellOutput(input(), output(), maxLines, maxChars()));
  const limitedInput = createMemo(() => expanded() ? input() : collapsed().input);
  const limitedOutput = createMemo(() => expanded() ? output() : collapsed().output);
  const expandable = createMemo(() => Boolean(props.shellID) || collapsed().overflow);
  const toggle = () => {
    const next = !expanded();
    setExpanded(next);
    if (next) void loadBackgroundOutput(!backgroundRunning());
  };
  return createComponent2(BlockTool, {
    get part() {
      return props.part;
    },
    get error() {
      return props.error;
    },
    get onClick() {
      return expandable() ? toggle : void 0;
    },
    get children() {
      var _el$184 = createElement("box");
      setProp(_el$184, "gap", 1);
      insert(_el$184, createComponent2(Show, {
        get when() {
          return props.command;
        },
        get fallback() {
          return memo2(() => !!(isRunning() || props.status === "streaming"))() ? createComponent2(Spinner, {
            get color() {
              return color();
            },
            children: "Writing command…"
          }) : (() => {
            var _el$188 = createElement("text");
            insertNode(_el$188, createTextNode(`Writing command…`));
            effect((_$p) => setProp(_el$188, "fg", theme.text.muted, _$p));
            return _el$188;
          })();
        },
        get children() {
          return [createComponent2(Show, {
            get when() {
              return isRunning();
            },
            get fallback() {
              return (() => {
                var _el$190 = createElement("text");
                insert(_el$190, limitedInput);
                effect((_p$) => {
                  var _v$82 = theme.text.base, _v$83 = expanded() ? "word" : "char", _v$84 = expanded() ? void 0 : 2;
                  _v$82 !== _p$.e && (_p$.e = setProp(_el$190, "fg", _v$82, _p$.e));
                  _v$83 !== _p$.t && (_p$.t = setProp(_el$190, "wrapMode", _v$83, _p$.t));
                  _v$84 !== _p$.a && (_p$.a = setProp(_el$190, "maxHeight", _v$84, _p$.a));
                  return _p$;
                }, {
                  e: void 0,
                  t: void 0,
                  a: void 0
                });
                return _el$190;
              })();
            },
            get children() {
              var _el$185 = createElement("box"), _el$186 = createElement("text");
              insertNode(_el$185, _el$186);
              setProp(_el$185, "flexDirection", "row");
              setProp(_el$185, "gap", 1);
              insert(_el$185, createComponent2(Spinner, {
                get color() {
                  return color();
                }
              }), _el$186);
              setProp(_el$186, "flexGrow", 1);
              setProp(_el$186, "minWidth", 0);
              insert(_el$186, limitedInput);
              effect((_p$) => {
                var _v$79 = color(), _v$80 = expanded() ? "word" : "char", _v$81 = expanded() ? void 0 : 2;
                _v$79 !== _p$.e && (_p$.e = setProp(_el$186, "fg", _v$79, _p$.e));
                _v$80 !== _p$.t && (_p$.t = setProp(_el$186, "wrapMode", _v$80, _p$.t));
                _v$81 !== _p$.a && (_p$.a = setProp(_el$186, "maxHeight", _v$81, _p$.a));
                return _p$;
              }, {
                e: void 0,
                t: void 0,
                a: void 0
              });
              return _el$185;
            }
          }), createComponent2(Show, {
            get when() {
              return limitedOutput();
            },
            get children() {
              var _el$187 = createElement("text");
              insert(_el$187, limitedOutput);
              effect((_$p) => setProp(_el$187, "fg", theme.text.muted, _$p));
              return _el$187;
            }
          })];
        }
      }), null);
      insert(_el$184, createComponent2(Show, {
        get when() {
          return props.background;
        },
        get children() {
          return createComponent2(StatusBadge, {
            raised: true,
            children: "Background"
          });
        }
      }), null);
      return _el$184;
    }
  });
}
function Write(props) {
  const theme = useTheme();
  const {
    currentSyntax: syntax
  } = useThemes();
  const pathFormatter = usePathFormatter();
  const code = createMemo(() => {
    return stringValue(props.input.content) ?? "";
  });
  return createComponent2(Switch, {
    get children() {
      return [createComponent2(Match, {
        get when() {
          return props.part.state.status === "completed";
        },
        get children() {
          return createComponent2(BlockTool, {
            get path() {
              return {
                label: "# Wrote",
                value: pathFormatter.format(stringValue(props.input.path))
              };
            },
            get part() {
              return props.part;
            },
            get children() {
              return [(() => {
                var _el$191 = createElement("line_number"), _el$192 = createElement("code");
                insertNode(_el$191, _el$192);
                setProp(_el$191, "minWidth", 3);
                setProp(_el$191, "paddingRight", 1);
                setProp(_el$192, "conceal", false);
                effect((_p$) => {
                  var _v$85 = theme.text.muted, _v$86 = theme.text.base, _v$87 = filetype(stringValue(props.input.path)), _v$88 = syntax(), _v$89 = code();
                  _v$85 !== _p$.e && (_p$.e = setProp(_el$191, "fg", _v$85, _p$.e));
                  _v$86 !== _p$.t && (_p$.t = setProp(_el$192, "fg", _v$86, _p$.t));
                  _v$87 !== _p$.a && (_p$.a = setProp(_el$192, "filetype", _v$87, _p$.a));
                  _v$88 !== _p$.o && (_p$.o = setProp(_el$192, "syntaxStyle", _v$88, _p$.o));
                  _v$89 !== _p$.i && (_p$.i = setProp(_el$192, "content", _v$89, _p$.i));
                  return _p$;
                }, {
                  e: void 0,
                  t: void 0,
                  a: void 0,
                  o: void 0,
                  i: void 0
                });
                return _el$191;
              })(), createComponent2(Diagnostics, {
                get diagnostics() {
                  return props.metadata.diagnostics;
                },
                get filePath() {
                  return stringValue(props.input.path) ?? "";
                }
              })];
            }
          });
        }
      }), createComponent2(Match, {
        when: true,
        get children() {
          return createComponent2(InlineTool, {
            icon: "←",
            pending: "Preparing write…",
            get complete() {
              return stringValue(props.input.path);
            },
            get part() {
              return props.part;
            },
            get children() {
              return ["Write ", memo2(() => pathFormatter.format(stringValue(props.input.path)))];
            }
          });
        }
      })];
    }
  });
}
function Glob(props) {
  const pathFormatter = usePathFormatter();
  return createComponent2(InlineTool, {
    icon: "✱",
    pending: "Finding files…",
    get complete() {
      return stringValue(props.input.pattern);
    },
    get part() {
      return props.part;
    },
    get children() {
      return ['Glob "', memo2(() => stringValue(props.input.pattern)), '"', " ", createComponent2(Show, {
        get when() {
          return stringValue(props.input.path);
        },
        get children() {
          return ["in ", memo2(() => pathFormatter.format(stringValue(props.input.path))), " "];
        }
      }), createComponent2(Show, {
        get when() {
          return finiteNumber(props.metadata.count);
        },
        get children() {
          return ["(", memo2(() => finiteNumber(props.metadata.count)), " ", memo2(() => finiteNumber(props.metadata.count) === 1 ? "match" : "matches"), ")"];
        }
      })];
    }
  });
}
function Read(props) {
  const theme = useTheme();
  const pathFormatter = usePathFormatter();
  const isRunning = createMemo(() => props.part.state.status === "running");
  const loaded = createMemo(() => {
    if (props.part.state.status !== "completed") return [];
    const value = props.metadata.loaded;
    if (!value || !Array.isArray(value)) return [];
    return value.filter((p) => typeof p === "string");
  });
  return [createComponent2(InlineTool, {
    icon: "→",
    pending: "Reading file…",
    get complete() {
      return stringValue(props.input.path);
    },
    get spinner() {
      return isRunning();
    },
    get part() {
      return props.part;
    },
    get children() {
      return ["Read ", memo2(() => pathFormatter.format(stringValue(props.input.path))), createComponent2(Show, {
        get when() {
          return props.input.offset !== void 0 || props.input.limit !== void 0;
        },
        get children() {
          return [":", memo2(() => finiteNumber(props.input.offset) || 1), "-", memo2(() => memo2(() => !!props.input.limit)() ? (finiteNumber(props.input.offset) || 1) + (finiteNumber(props.input.limit) || 0) - 1 : "")];
        }
      })];
    }
  }), createComponent2(For, {
    get each() {
      return loaded();
    },
    children: (filepath) => (() => {
      var _el$193 = createElement("box"), _el$194 = createElement("text"), _el$195 = createTextNode(`↳ Loaded `);
      insertNode(_el$193, _el$194);
      setProp(_el$193, "paddingLeft", 3);
      insertNode(_el$194, _el$195);
      insert(_el$194, () => pathFormatter.format(filepath), null);
      effect((_$p) => setProp(_el$194, "fg", theme.text.muted, _$p));
      return _el$193;
    })()
  })];
}
function Grep(props) {
  const pathFormatter = usePathFormatter();
  return createComponent2(InlineTool, {
    icon: "✱",
    pending: "Searching content…",
    get complete() {
      return stringValue(props.input.pattern);
    },
    get part() {
      return props.part;
    },
    get children() {
      return ['Grep "', memo2(() => stringValue(props.input.pattern)), '"', " ", createComponent2(Show, {
        get when() {
          return stringValue(props.input.path);
        },
        get children() {
          return ["in ", memo2(() => pathFormatter.format(stringValue(props.input.path))), " "];
        }
      }), createComponent2(Show, {
        get when() {
          return finiteNumber(props.metadata.matches);
        },
        get children() {
          return ["(", memo2(() => finiteNumber(props.metadata.matches)), " ", memo2(() => finiteNumber(props.metadata.matches) === 1 ? "match" : "matches"), ")"];
        }
      })];
    }
  });
}
function WebFetch(props) {
  return createComponent2(InlineTool, {
    icon: "%",
    pending: "Fetching from the web…",
    get complete() {
      return stringValue(props.input.url);
    },
    get part() {
      return props.part;
    },
    get children() {
      return ["WebFetch ", memo2(() => stringValue(props.input.url))];
    }
  });
}
function WebSearch(props) {
  const ctx = use$1();
  const provider = createMemo(() => stringValue(props.metadata.provider));
  return createComponent2(InlineTool, {
    icon: "◈",
    pending: "Searching web…",
    get complete() {
      return stringValue(props.input.query);
    },
    get part() {
      return props.part;
    },
    get children() {
      return [createComponent2(Show, {
        get when() {
          return provider();
        },
        fallback: "Web Search",
        children: (value) => ["Web Search via", " ", createComponent2(RetryProvider, {
          get value() {
            return {
              id: `${ctx.sessionID}:${props.part.time.created}:${props.part.id}`,
              provider: value(),
              running: props.part.state.status === "running"
            };
          },
          get enabled() {
            return ctx.config.animations ?? true;
          }
        })]
      }), " ", '"', memo2(() => stringValue(props.input.query)), '"'];
    }
  });
}
function Subagent(props) {
  const {
    navigate
  } = useRoute();
  const data = useData();
  const sessionID = createMemo(() => stringValue(props.metadata.sessionID) ?? stringValue(props.metadata.sessionId) ?? // A failed continuation may name an unrelated session, such as the parent itself.
  (props.part.state.status === "error" ? void 0 : stringValue(props.input.sessionID)));
  const description = createMemo(() => stringValue(props.input.description));
  const continuation = createMemo(() => Boolean(stringValue(props.input.sessionID)));
  const model = createMemo(() => subagentModelLabel(stringValue(props.input.model), data.location.model.list()));
  const isRunning = createMemo(() => {
    const id = sessionID();
    return props.part.state.status === "running" || Boolean(id && data.session.status(id) === "running");
  });
  return createComponent2(InlineTool, {
    get icon() {
      return memo2(() => !!isRunning())() ? "│" : memo2(() => !!continuation())() ? "↳" : props.part.state.status === "completed" ? "✓" : "│";
    },
    get spinner() {
      return isRunning();
    },
    get running() {
      return isRunning();
    },
    get complete() {
      return description();
    },
    pending: "Delegating…",
    get part() {
      return props.part;
    },
    onClick: () => {
      const id = sessionID();
      if (id) navigate({
        type: "session",
        sessionID: id
      });
    },
    get children() {
      return `${continuation() ? "Continue subagent" : `${titlecase(stringValue(props.input.agent) ?? stringValue(props.input.subagent_type) ?? "General")} Subagent`} — ${description() ?? "Subagent"}${model() ? ` · ${model()}` : ""}`;
    }
  });
}
function subagentModelLabel(value, models) {
  if (!value) return;
  const [reference, variant] = value.split("#");
  const separator = reference.indexOf("/");
  const providerID = separator === -1 ? "" : reference.slice(0, separator);
  const modelID = separator === -1 ? reference : reference.slice(separator + 1);
  const name = models?.find((item) => item.providerID === providerID && item.id === modelID)?.name;
  return `${name ?? reference}${variant ? ` (${variant})` : ""}`;
}
function ExecuteCallView(props) {
  const theme = useTheme();
  const renderer = useRenderer();
  const [expanded, setExpanded] = createSignal(false);
  const [hover, setHover] = createSignal(false);
  const input = createMemo(() => Object.entries(props.call().input ?? {}));
  const expandable = createMemo(() => input().length > 0);
  const expandedColor = createMemo(() => theme.decrease(theme.text.muted));
  const color = createMemo(() => {
    if (props.call().status === "error") return theme.text.feedback.error.base;
    if (hover()) return theme.text.base;
    return expanded() ? expandedColor() : theme.text.muted;
  });
  return (() => {
    var _el$196 = createElement("box"), _el$197 = createElement("box"), _el$198 = createElement("box"), _el$199 = createElement("text"), _el$200 = createElement("text");
    insertNode(_el$196, _el$197);
    setProp(_el$196, "paddingLeft", 3);
    setProp(_el$196, "onMouseOver", () => expandable() && setHover(true));
    setProp(_el$196, "onMouseOut", () => setHover(false));
    setProp(_el$196, "onMouseUp", () => {
      if (!expandable() || renderer.getSelection()?.getSelectedText()) return;
      setExpanded((value) => !value);
    });
    insertNode(_el$197, _el$198);
    insertNode(_el$197, _el$200);
    setProp(_el$197, "flexDirection", "row");
    insertNode(_el$198, _el$199);
    setProp(_el$198, "width", INLINE_TOOL_ICON_WIDTH);
    setProp(_el$198, "flexShrink", 0);
    insert(_el$199, () => props.call().status === "error" ? "✗" : "›");
    setProp(_el$200, "flexGrow", 1);
    setProp(_el$200, "wrapMode", "none");
    setProp(_el$200, "truncate", true);
    insert(_el$200, (() => {
      var _c$3 = memo2(() => !!expanded());
      return () => _c$3() ? props.call().tool : executeCallSummary(props.call());
    })());
    insert(_el$196, createComponent2(Show, {
      get when() {
        return expanded();
      },
      get children() {
        var _el$201 = createElement("box");
        setProp(_el$201, "paddingLeft", 1);
        setProp(_el$201, "border", ["left"]);
        insert(_el$201, createComponent2(For, {
          get each() {
            return input();
          },
          children: ([key, value]) => (() => {
            var _el$202 = createElement("box"), _el$203 = createElement("text"), _el$204 = createTextNode(`: `), _el$206 = createElement("text");
            insertNode(_el$202, _el$203);
            insertNode(_el$202, _el$206);
            setProp(_el$202, "flexDirection", "row");
            insertNode(_el$203, _el$204);
            setProp(_el$203, "flexShrink", 0);
            insert(_el$203, key, _el$204);
            setProp(_el$206, "flexGrow", 1);
            setProp(_el$206, "wrapMode", "word");
            insert(_el$206, () => typeof value === "string" ? value : JSON.stringify(value, null, 2));
            effect((_p$) => {
              var _v$92 = theme.text.muted, _v$93 = theme.text.base;
              _v$92 !== _p$.e && (_p$.e = setProp(_el$203, "fg", _v$92, _p$.e));
              _v$93 !== _p$.t && (_p$.t = setProp(_el$206, "fg", _v$93, _p$.t));
              return _p$;
            }, {
              e: void 0,
              t: void 0
            });
            return _el$202;
          })()
        }));
        effect((_$p) => setProp(_el$201, "borderColor", expandedColor(), _$p));
        return _el$201;
      }
    }), null);
    effect((_p$) => {
      var _v$90 = color(), _v$91 = color();
      _v$90 !== _p$.e && (_p$.e = setProp(_el$199, "fg", _v$90, _p$.e));
      _v$91 !== _p$.t && (_p$.t = setProp(_el$200, "fg", _v$91, _p$.t));
      return _p$;
    }, {
      e: void 0,
      t: void 0
    });
    return _el$196;
  })();
}
function Execute(props) {
  const ctx = use$1();
  const theme = useTheme();
  const dialog = useDialog();
  const isLoading = createMemo(() => props.part.state.status === "streaming" || props.part.state.status === "running");
  const calls = createMemo(() => executeCalls(props.metadata.toolCalls));
  const files = createMemo(() => parseScriptChanges(props.metadata.files));
  const output = createMemo(() => stripAnsi(props.output?.trim() ?? ""));
  const hasRuntimeError = createMemo(() => props.metadata.error === true || props.part.state.status === "error");
  const outputPreview = createMemo(() => collapseToolOutput(output(), 4, 4 * Math.max(20, ctx.width - 6)).output);
  const showOutput = createMemo(() => output() && hasRuntimeError());
  const openDetails = () => {
    const part = props.part;
    dialog.replace(() => createComponent2(DialogExecute, {
      part
    }));
  };
  return [createComponent2(InlineTool, {
    get icon() {
      return memo2(() => !!hasRuntimeError())() ? "✗" : props.part.state.status === "completed" ? "✓" : "│";
    },
    get color() {
      return memo2(() => !!hasRuntimeError())() ? theme.text.feedback.error.base : void 0;
    },
    get spinner() {
      return isLoading();
    },
    pending: "execute",
    complete: true,
    get part() {
      return props.part;
    },
    onClick: openDetails,
    onErrorClick: openDetails,
    children: "execute"
  }), createComponent2(Index, {
    get each() {
      return calls();
    },
    children: (call) => createComponent2(ExecuteCallView, {
      call
    })
  }), createComponent2(Show, {
    get when() {
      return showOutput();
    },
    get children() {
      var _el$207 = createElement("box");
      setProp(_el$207, "paddingLeft", 3);
      insert(_el$207, createComponent2(For, {
        get each() {
          return outputPreview().split("\n");
        },
        children: (line, index) => (() => {
          var _el$209 = createElement("text");
          insert(_el$209, () => index() === 0 ? "↳ " : "  ", null);
          insert(_el$209, line, null);
          effect((_$p) => setProp(_el$209, "fg", theme.text.feedback.error.base, _$p));
          return _el$209;
        })()
      }));
      return _el$207;
    }
  }), createComponent2(Show, {
    get when() {
      return files().length > 0;
    },
    get children() {
      var _el$208 = createElement("box");
      setProp(_el$208, "marginTop", 1);
      insert(_el$208, createComponent2(PatchedFiles, {
        get files() {
          return files();
        }
      }));
      return _el$208;
    }
  })];
}
function Edit(props) {
  const ctx = use$1();
  const theme = useTheme();
  const {
    currentSyntax: syntax
  } = useThemes();
  const pathFormatter = usePathFormatter();
  const view = createMemo(() => {
    const diffView = ctx.config.diffs?.view;
    if (diffView === "unified") return "unified";
    if (diffView === "split") return "split";
    return ctx.width > 120 ? "split" : "unified";
  });
  const file = createMemo(() => parseApplyPatchFiles(props.metadata.files)[0]);
  const path2 = createMemo(() => file()?.relativePath ?? stringValue(props.input.path));
  return createComponent2(Switch, {
    get children() {
      return [createComponent2(Match, {
        get when() {
          return file();
        },
        children: (item) => createComponent2(BlockTool, {
          get path() {
            return {
              label: "← Edit",
              value: pathFormatter.format(path2())
            };
          },
          get part() {
            return props.part;
          },
          get children() {
            return [(() => {
              var _el$210 = createElement("box");
              setProp(_el$210, "paddingLeft", 1);
              setProp(_el$210, "paddingRight", 1);
              insert(_el$210, createComponent2(PatchDiff, {
                get diff() {
                  return item().patch;
                },
                get hunkFg() {
                  return theme.diff.text.hunkHeader;
                },
                get view() {
                  return view();
                },
                get filetype() {
                  return filetype(path2());
                },
                get syntaxStyle() {
                  return syntax();
                },
                showLineNumbers: true,
                width: "100%",
                get wrapMode() {
                  return ctx.diffWrapMode();
                },
                get fg() {
                  return theme.text.base;
                },
                get addedBg() {
                  return theme.diff.background.added;
                },
                get removedBg() {
                  return theme.diff.background.removed;
                },
                get contextBg() {
                  return theme.diff.background.context;
                },
                get addedSignColor() {
                  return theme.diff.highlight.added;
                },
                get removedSignColor() {
                  return theme.diff.highlight.removed;
                },
                get lineNumberFg() {
                  return theme.diff.lineNumber.text;
                },
                get lineNumberBg() {
                  return theme.diff.background.context;
                },
                get addedLineNumberBg() {
                  return theme.diff.lineNumber.background.added;
                },
                get removedLineNumberBg() {
                  return theme.diff.lineNumber.background.removed;
                }
              }));
              return _el$210;
            })(), createComponent2(Diagnostics, {
              get diagnostics() {
                return props.metadata.diagnostics;
              },
              get filePath() {
                return stringValue(props.input.path) ?? "";
              }
            })];
          }
        })
      }), createComponent2(Match, {
        when: true,
        get children() {
          return createComponent2(BlockTool, {
            get path() {
              return memo2(() => !!stringValue(props.input.path))() ? {
                label: "← Edit",
                value: pathFormatter.format(stringValue(props.input.path))
              } : void 0;
            },
            get title() {
              return stringValue(props.input.path) ? void 0 : "# Preparing edit…";
            },
            get part() {
              return props.part;
            },
            get spinner() {
              return props.part.state.status === "streaming";
            }
          });
        }
      })];
    }
  });
}
function ApplyPatch(props) {
  const ctx = use$1();
  const theme = useTheme();
  const pathFormatter = usePathFormatter();
  const files = createMemo(() => parseApplyPatchFiles(props.metadata.files));
  const targets = createMemo(() => {
    const patch = stringValue(props.input.patchText);
    if (!patch) return [];
    return [...patch.matchAll(/\*\*\* (?:Add|Update|Delete) File: ([^\r\n]+)/g)].map((match) => match[1].trim());
  });
  const applied = createMemo(() => {
    const applied2 = props.metadata.applied;
    if (!Array.isArray(applied2)) return [];
    return applied2.flatMap((value) => {
      const item = recordValue(value);
      const type = stringValue(item?.type);
      const resource = stringValue(item?.resource);
      return type && resource ? [{
        type,
        resource
      }] : [];
    });
  });
  return createComponent2(Switch, {
    get children() {
      return [createComponent2(Match, {
        get when() {
          return files().length > 0;
        },
        get children() {
          return createComponent2(PatchedFiles, {
            get files() {
              return files();
            },
            get part() {
              return props.part;
            }
          });
        }
      }), createComponent2(Match, {
        get when() {
          return applied().length > 0;
        },
        get children() {
          var _el$211 = createElement("box");
          setProp(_el$211, "flexDirection", "column");
          setProp(_el$211, "gap", 1);
          insert(_el$211, createComponent2(For, {
            get each() {
              return applied();
            },
            children: (file) => createComponent2(BlockTool, {
              get path() {
                return {
                  label: file.type === "add" ? "# Created" : file.type === "delete" ? "# Deleted" : "← Patched",
                  value: pathFormatter.format(file.resource)
                };
              },
              get part() {
                return props.part;
              },
              get children() {
                return createComponent2(FilePath, {
                  get value() {
                    return file.resource;
                  },
                  get maxWidth() {
                    return Math.max(2, ctx.width - 5);
                  },
                  get fg() {
                    return memo2(() => file.type === "delete")() ? theme.diff.text.removed : theme.text.muted;
                  }
                });
              }
            })
          }));
          return _el$211;
        }
      }), createComponent2(Match, {
        when: true,
        get children() {
          return createComponent2(BlockTool, {
            get path() {
              return memo2(() => targets().length === 1)() ? {
                label: props.part.state.status === "error" ? "# Patch failed" : "Patching",
                value: pathFormatter.format(targets()[0])
              } : void 0;
            },
            get title() {
              return memo2(() => targets().length === 1)() ? void 0 : props.part.state.status === "error" ? "# Patch failed" : "Patching";
            },
            get part() {
              return props.part;
            },
            get spinner() {
              return props.part.state.status === "streaming" || props.part.state.status === "running";
            },
            get headerColor() {
              return memo2(() => props.part.state.status === "error")() ? theme.text.feedback.error.base : void 0;
            },
            get errorColor() {
              return memo2(() => props.part.state.status === "error")() ? theme.text.muted : void 0;
            }
          });
        }
      })];
    }
  });
}
function TodoWrite(props) {
  const theme = useTheme();
  const todos = createMemo(() => parseTodos(props.input.todos));
  return createComponent2(Switch, {
    get children() {
      return [createComponent2(Match, {
        get when() {
          return memo2(() => props.part.state.status === "completed")() && todos().length > 0;
        },
        get children() {
          return createComponent2(BlockTool, {
            title: "# Todos",
            get part() {
              return props.part;
            },
            get children() {
              var _el$212 = createElement("box");
              insert(_el$212, createComponent2(For, {
                get each() {
                  return todos();
                },
                children: (todo) => createComponent2(TodoItem, {
                  theme,
                  todo
                })
              }));
              return _el$212;
            }
          });
        }
      }), createComponent2(Match, {
        when: true,
        get children() {
          return createComponent2(InlineTool, {
            icon: "⚙",
            pending: "Updating todos…",
            get complete() {
              return props.part.state.status === "completed" || props.part.state.status === "error";
            },
            get part() {
              return props.part;
            },
            get children() {
              return props.part.state.status === "error" ? "Todo update failed" : "Cleared todos";
            }
          });
        }
      })];
    }
  });
}
function Question(props) {
  const theme = useTheme();
  const questions = createMemo(() => parseQuestions(props.input.questions));
  const answers = createMemo(() => parseQuestionAnswers(props.metadata.answers));
  const count = createMemo(() => questions().length);
  function format(answer) {
    if (!answer?.length) return "(no answer)";
    return answer.join(", ");
  }
  return createComponent2(Switch, {
    get children() {
      return [createComponent2(Match, {
        get when() {
          return answers();
        },
        get children() {
          return createComponent2(BlockTool, {
            title: "# Questions",
            get part() {
              return props.part;
            },
            get children() {
              var _el$213 = createElement("box");
              setProp(_el$213, "gap", 1);
              insert(_el$213, createComponent2(For, {
                get each() {
                  return questions();
                },
                children: (q, i) => (() => {
                  var _el$214 = createElement("box"), _el$215 = createElement("text"), _el$216 = createElement("text");
                  insertNode(_el$214, _el$215);
                  insertNode(_el$214, _el$216);
                  setProp(_el$214, "flexDirection", "column");
                  insert(_el$215, () => q.question);
                  insert(_el$216, () => format(answers()?.[i()]));
                  effect((_p$) => {
                    var _v$94 = theme.text.muted, _v$95 = theme.text.base;
                    _v$94 !== _p$.e && (_p$.e = setProp(_el$215, "fg", _v$94, _p$.e));
                    _v$95 !== _p$.t && (_p$.t = setProp(_el$216, "fg", _v$95, _p$.t));
                    return _p$;
                  }, {
                    e: void 0,
                    t: void 0
                  });
                  return _el$214;
                })()
              }));
              return _el$213;
            }
          });
        }
      }), createComponent2(Match, {
        when: true,
        get children() {
          return createComponent2(InlineTool, {
            icon: "→",
            pending: "Asking questions…",
            get complete() {
              return count();
            },
            get part() {
              return props.part;
            },
            get children() {
              return ["Asked ", memo2(() => count()), " question", memo2(() => count() !== 1 ? "s" : "")];
            }
          });
        }
      })];
    }
  });
}
function Skill(props) {
  const name = createMemo(() => stringValue(props.metadata.name) ?? stringValue(props.input.id));
  return createComponent2(InlineTool, {
    icon: "→",
    pending: "Loading skill…",
    get complete() {
      return name();
    },
    get part() {
      return props.part;
    },
    get children() {
      return ['Skill "', memo2(() => name()), '"'];
    }
  });
}
function Diagnostics(props) {
  const theme = useTheme();
  const terminalEnvironment = useTuiTerminalEnvironment();
  const errors = createMemo(() => {
    const normalized = normalizePath(typeof props.filePath === "string" ? props.filePath : "", terminalEnvironment.platform);
    return parseDiagnostics(props.diagnostics, normalized);
  });
  return createComponent2(Show, {
    get when() {
      return errors().length;
    },
    get children() {
      var _el$217 = createElement("box");
      insert(_el$217, createComponent2(For, {
        get each() {
          return errors();
        },
        children: (diagnostic) => (() => {
          var _el$218 = createElement("text"), _el$219 = createTextNode(`Error [`), _el$220 = createTextNode(`:`), _el$221 = createTextNode(`] `);
          insertNode(_el$218, _el$219);
          insertNode(_el$218, _el$220);
          insertNode(_el$218, _el$221);
          insert(_el$218, () => diagnostic.range.start.line + 1, _el$220);
          insert(_el$218, () => diagnostic.range.start.character + 1, _el$221);
          insert(_el$218, () => diagnostic.message, null);
          effect((_$p) => setProp(_el$218, "fg", theme.text.feedback.error.base, _$p));
          return _el$218;
        })()
      }));
      return _el$217;
    }
  });
}
function stringValue(value) {
  return typeof value === "string" ? value : void 0;
}
function recordValue(value) {
  return isRecord(value) ? value : void 0;
}
function formatSessionTranscript(session, messages, thinking, tools = true) {
  const body = messages.flatMap((message) => {
    if (message.type === "user") return [`## User

${message.text}`];
    if (message.type === "shell") return [`## Shell

\`\`\`
$ ${message.command}
${message.output?.output ?? ""}
\`\`\``];
    if (message.type !== "assistant") return [];
    const content = message.content.flatMap((item) => {
      if (item.type === "text") return [item.text];
      if (item.type === "reasoning") return thinking ? [`_Thinking:_

${item.text}`] : [];
      if (!tools) return [];
      const input = typeof item.state.input === "string" ? item.state.input : JSON.stringify(item.state.input, null, 2);
      const output = item.state.status === "error" ? item.state.error.message : item.state.status === "streaming" ? "" : toolDisplayContent(item.state).flatMap((entry) => entry.type === "text" ? [entry.text] : [entry.name ?? entry.uri]).join("\n");
      return [`**Tool: ${item.name}**

**Input:**
\`\`\`json
${input}
\`\`\`

${output}`];
    });
    if (content.length === 0) return [];
    return [`## Assistant

${content.join("\n\n")}`];
  });
  return `# ${withTimestampedFallback(session)}

**Session ID:** ${session.id}
**Created:** ${new Date(session.time.created).toLocaleString()}
**Updated:** ${new Date(session.time.updated).toLocaleString()}

---

${body.join("\n\n---\n\n")}
`;
}
function PatchedFiles(props) {
  const ctx = use$1();
  const theme = useTheme();
  const {
    currentSyntax: syntax
  } = useThemes();
  const pathFormatter = usePathFormatter();
  const view = createMemo(() => {
    if (ctx.config.diffs?.view === "unified") return "unified";
    if (ctx.config.diffs?.view === "split") return "split";
    return ctx.width > 120 ? "split" : "unified";
  });
  return (() => {
    var _el$222 = createElement("box");
    setProp(_el$222, "flexDirection", "column");
    setProp(_el$222, "gap", 1);
    insert(_el$222, createComponent2(Index, {
      get each() {
        return props.files;
      },
      children: (file) => createComponent2(BlockTool, {
        get path() {
          return {
            label: file().type === "add" ? "# Created" : file().type === "delete" ? "# Deleted" : "← Patched",
            value: pathFormatter.format(file().relativePath)
          };
        },
        get part() {
          return props.part;
        },
        get children() {
          return createComponent2(Show, {
            get when() {
              return memo2(() => file().type !== "delete")() && file().patch.includes("@@");
            },
            get fallback() {
              return createComponent2(Show, {
                get when() {
                  return changeCounts(file());
                },
                children: (counts) => (() => {
                  var _el$224 = createElement("text");
                  insert(_el$224, createComponent2(Show, {
                    get when() {
                      return counts().additions;
                    },
                    children: (text) => (() => {
                      var _el$225 = createElement("span");
                      insert(_el$225, text);
                      effect((_$p) => setProp(_el$225, "style", {
                        fg: theme.diff.text.added
                      }, _$p));
                      return _el$225;
                    })()
                  }), null);
                  insert(_el$224, createComponent2(Show, {
                    get when() {
                      return memo2(() => !!counts().additions)() && counts().deletions;
                    },
                    children: " "
                  }), null);
                  insert(_el$224, createComponent2(Show, {
                    get when() {
                      return counts().deletions;
                    },
                    children: (text) => (() => {
                      var _el$226 = createElement("span");
                      insert(_el$226, text);
                      effect((_$p) => setProp(_el$226, "style", {
                        fg: theme.diff.text.removed
                      }, _$p));
                      return _el$226;
                    })()
                  }), null);
                  insert(_el$224, () => counts().unit, null);
                  return _el$224;
                })()
              });
            },
            get children() {
              var _el$223 = createElement("box");
              setProp(_el$223, "paddingLeft", 1);
              setProp(_el$223, "paddingRight", 1);
              insert(_el$223, createComponent2(PatchDiff, {
                get diff() {
                  return file().patch;
                },
                get hunkFg() {
                  return theme.diff.text.hunkHeader;
                },
                get view() {
                  return view();
                },
                get filetype() {
                  return filetype(file().relativePath);
                },
                get syntaxStyle() {
                  return syntax();
                },
                showLineNumbers: true,
                width: "100%",
                get wrapMode() {
                  return ctx.diffWrapMode();
                },
                get fg() {
                  return theme.text.base;
                },
                get addedBg() {
                  return theme.diff.background.added;
                },
                get removedBg() {
                  return theme.diff.background.removed;
                },
                get contextBg() {
                  return theme.diff.background.context;
                },
                get addedSignColor() {
                  return theme.diff.highlight.added;
                },
                get removedSignColor() {
                  return theme.diff.highlight.removed;
                },
                get lineNumberFg() {
                  return theme.diff.lineNumber.text;
                },
                get lineNumberBg() {
                  return theme.diff.background.context;
                },
                get addedLineNumberBg() {
                  return theme.diff.lineNumber.background.added;
                },
                get removedLineNumberBg() {
                  return theme.diff.lineNumber.background.removed;
                }
              }));
              return _el$223;
            }
          });
        }
      })
    }));
    return _el$222;
  })();
}
function changeCounts(file) {
  const additions = file.additions ?? 0;
  const deletions = file.deletions ?? 0;
  if (additions === 0 && deletions === 0) return void 0;
  return {
    additions: additions > 0 ? `+${additions}` : "",
    deletions: deletions > 0 ? `-${deletions}` : "",
    unit: additions + deletions === 1 ? " line" : " lines"
  };
}
function parseScriptChanges(value) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const file = recordValue(item);
    const status = stringValue(file?.status);
    const type = status === "added" ? "add" : status === "deleted" ? "delete" : status === "modified" ? "update" : void 0;
    const relativePath = stringValue(file?.file);
    if (!file || !type || !relativePath) return [];
    return [{
      type,
      relativePath,
      filePath: relativePath,
      patch: stringValue(file.patch) ?? "",
      additions: finiteNumber(file.additions),
      deletions: finiteNumber(file.deletions),
      movePath: void 0
    }];
  });
}
function parseApplyPatchFiles(value) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const file = recordValue(item);
    if (!file) return [];
    const status = stringValue(file.status);
    const type = stringValue(file.type) ?? (status === "added" ? "add" : status === "deleted" ? "delete" : status === "modified" ? "update" : void 0);
    const relativePath = stringValue(file.file) ?? stringValue(file.relativePath);
    const filePath = stringValue(file.filePath) ?? relativePath;
    const patch = stringValue(file.patch);
    const additions = finiteNumber(file.additions);
    const deletions = finiteNumber(file.deletions);
    if (!type || !relativePath || !filePath || patch === void 0 || additions === void 0 || deletions === void 0) return [];
    return [{
      type,
      relativePath,
      filePath,
      patch,
      additions,
      deletions,
      movePath: stringValue(file.movePath)
    }];
  });
}
function parseQuestions(value) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const question = stringValue(recordValue(item)?.question);
    return question ? [{
      question
    }] : [];
  });
}
function parseQuestionAnswers(value) {
  if (!Array.isArray(value)) return;
  return value.map((answer) => Array.isArray(answer) ? answer.filter((item) => typeof item === "string") : []);
}
function parseDiagnostics(value, filePath) {
  const diagnostics = recordValue(value)?.[filePath];
  if (!Array.isArray(diagnostics)) return [];
  return diagnostics.flatMap((item) => {
    const diagnostic = recordValue(item);
    const start = recordValue(recordValue(diagnostic?.range)?.start);
    const line = finiteNumber(start?.line);
    const character = finiteNumber(start?.character);
    const message = stringValue(diagnostic?.message);
    if (diagnostic?.severity !== 1 || line === void 0 || character === void 0 || !message) return [];
    return [{
      range: {
        start: {
          line,
          character
        }
      },
      message
    }];
  }).slice(0, 3);
}

export { InlineToolRow, Session, changeCounts, executeCallSummary, genericToolSummary, parseApplyPatchFiles, parseDiagnostics, parseQuestionAnswers, parseQuestions, parseScriptChanges, subagentModelLabel, toolDisplay };
