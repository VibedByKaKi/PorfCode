import { createSignal, createMemo, createEffect, on, onCleanup } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { createStore } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/store/dist/store.mjs';
import { useRenderer, useKeyboard } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { a as k } from '../../../../node_modules/.bun/remeda@2.26.0/node_modules/remeda/dist/chunk-HGKLN5KY.mjs';
import { createSimpleContext } from './helper.mjs';
import { useClient } from './client.mjs';
import { useData } from './data.mjs';
import { withTimestampedFallback } from '../../../util/src/session-title-fallback.mjs';
import { useEvent } from './event.mjs';
import { useRoute } from './route.mjs';
import { useConfig } from '../config/index.mjs';
import { useLocation } from './location.mjs';
import { useStorage } from './storage.mjs';
import { useTuiPaths } from './runtime.mjs';
import { newSessionLocation } from '../config/new-session-location.mjs';
import { locationKey } from '../../../client/src/solid/data.mjs';
import '../../../client/src/solid/pty.mjs';
import { createSessionRetention } from '../../../client/src/solid/retention.mjs';
import { createProgramStatus } from './program-status.mjs';
import { anchorKey } from '../routes/session/anchors.mjs';
import { closeSessionTab, moveSessionTabHistory, recordSessionTabHistory, cycleSessionTab, moveSessionTab, reopenSessionTab, recordClosedSessionTab, openSessionTab, NEW_SESSION_TAB_TITLE } from './session-tabs-model.mjs';

const empty = () => ({
  tabs: [],
  unread: {}
});
const TAB_PREFETCH_DELAY = 300;
const VIEW_RETRY_DELAY = 250;
const VIEW_RETRY_MAX_DELAY = 5e3;
const {
  use: useSessionTabs,
  provider: SessionTabsProvider
} = createSimpleContext({
  name: "SessionTabs",
  init: () => {
    const route = useRoute();
    const client = useClient();
    const data = useData();
    const event = useEvent();
    const config = useConfig().data;
    const location = useLocation();
    const paths = useTuiPaths();
    const renderer = useRenderer();
    const storage = useStorage();
    const enabled = () => config.tabs.enabled;
    const [focused, setFocused] = createSignal();
    const [store, updateStore] = storage.store("tabs", {
      initial: {
        global: empty(),
        cwd: {}
      },
      key: "sessionID"
    });
    const fallback = empty();
    const [promptPulses, setPromptPulses] = createSignal({});
    let history = {
      entries: [],
      index: -1
    };
    const [closedTabs, setClosedTabs] = createSignal([]);
    const cancelledTabs = /* @__PURE__ */ new Set();
    const scrollAnchors = /* @__PURE__ */ new Map();
    const [expandedGroups, setExpandedGroups] = createStore({});
    const onFocus = () => setFocused(true);
    const onBlur = () => setFocused(false);
    useKeyboard(onFocus);
    renderer.on("focus", onFocus);
    renderer.on("blur", onBlur);
    onCleanup(() => {
      renderer.off("focus", onFocus);
      renderer.off("blur", onBlur);
    });
    function state() {
      if (config.tabs.scope === "cwd") return store.cwd[paths.cwd] ?? fallback;
      return store.global;
    }
    function update(mutation) {
      const scope = config.tabs.scope;
      void updateStore((draft) => mutation(scope === "cwd" ? draft.cwd[paths.cwd] ??= empty() : draft.global)).catch(
        // Failed writes lose only tab layout, but silence would hide tabs resetting every launch.
        (error) => console.error("Failed to persist session tabs", error)
      );
    }
    const root = (sessionID) => data.session.root(sessionID);
    const title = (sessionID, persisted, fallback2) => {
      const session = data.session.get(sessionID);
      return session?.title ?? persisted ?? fallback2 ?? (session ? withTimestampedFallback(session) : void 0);
    };
    const isUnread = (sessionID) => {
      const info = data.session.get(sessionID);
      return info?.time.idle !== void 0 && (info.time.viewed === void 0 || info.time.idle > info.time.viewed);
    };
    const family = (sessionID) => {
      const session = root(sessionID);
      const members = data.session.family(session);
      return members.includes(session) ? members : [session, ...members];
    };
    const normalize = (value) => ({
      tabs: value.tabs.reduce((tabs, tab) => {
        const sessionID = root(tab.sessionID);
        return openSessionTab(tabs, {
          sessionID,
          title: title(sessionID, tab.title)
        });
      }, []),
      unread: {}
    });
    const current = () => route.data.type === "session" ? root(route.data.sessionID) : void 0;
    createSessionRetention({
      session: data.session,
      current: () => route.data.type === "session" && route.data.sessionID !== "dummy" ? route.data.sessionID : void 0,
      keep: () => enabled() ? state().tabs.map((tab) => tab.sessionID) : [],
      limit: 3
    });
    const newTab = createMemo((open = false) => {
      if (route.data.type === "home") return true;
      if (!open) return false;
      const sessionID = current();
      return sessionID !== void 0 && !state().tabs.some((tab) => tab.sessionID === sessionID);
    }, false);
    const currentTab = createMemo((previous) => {
      const sessionID = current();
      if (!sessionID) return;
      const index = state().tabs.findIndex((tab) => tab.sessionID === sessionID);
      if (index !== -1) return {
        sessionID,
        index
      };
      if (previous?.sessionID === sessionID) return previous;
    });
    const status = (sessionID) => {
      const session = root(sessionID);
      const members = family(session);
      return {
        // Unread reads the root session only: background subagent completions wake the parent,
        // whose own idle transition then carries the signal.
        unread: !isUnread(session) ? void 0 : data.session.get(session)?.outcome === "failed" ? "error" : "activity",
        promptPulse: promptPulses()[session] ?? 0,
        attention: members.some((id) => (data.session.permission.list(id)?.length ?? 0) > 0) ? "permission" : members.some((id) => (data.session.form.list(id)?.length ?? 0) > 0) ? "question" : false,
        // Parked synthetic context (user shells, plan reminders) stays pending without execution; only work counts as busy.
        busy: members.some((id) => data.session.status(id) === "running" || data.session.pending.list(id).some((item) => item.type !== "synthetic")),
        renaming: data.session.title.pending(session)
      };
    };
    createProgramStatus({
      renderer,
      sessions: () => {
        const viewed = route.data.type === "session" && route.data.sessionID !== "dummy" ? current() : void 0;
        const tabs = enabled() ? state().tabs.map((tab) => tab.sessionID) : [];
        return Array.from(new Set(viewed ? [...tabs, viewed] : tabs)).flatMap((sessionID) => {
          const session = status(sessionID);
          if (session.attention) return [{
            id: sessionID,
            title: title(sessionID),
            state: "blocked",
            kind: session.attention,
            message: session.attention === "permission" ? "Permission needs input" : "Input needs response"
          }];
          if (session.busy) return [{
            id: sessionID,
            title: title(sessionID),
            state: "working"
          }];
          return [];
        });
      }
    });
    createEffect(on([() => enabled() && route.data.type === "session" ? route.data.sessionID : void 0, () => config.tabs.scope], ([routed]) => {
      if (!routed || routed === "dummy") return;
      const sessionID = root(routed);
      cancelledTabs.delete(sessionID);
      history = recordSessionTabHistory(history, sessionID);
      if (state().tabs.some((tab) => tab.sessionID === sessionID)) return;
      const fallback2 = newTab() ? NEW_SESSION_TAB_TITLE : void 0;
      update((draft) => {
        if (cancelledTabs.has(sessionID)) return;
        const tab = {
          sessionID,
          title: title(sessionID, draft.tabs.find((tab2) => tab2.sessionID === sessionID)?.title, fallback2)
        };
        draft.tabs = openSessionTab(draft.tabs, tab);
      });
    }));
    const acknowledged = /* @__PURE__ */ new Map();
    const [viewRetry, setViewRetry] = createSignal(0);
    let viewRetryTimer;
    let viewRetryAttempt = 0;
    onCleanup(() => clearTimeout(viewRetryTimer));
    createEffect(() => {
      viewRetry();
      if (focused() !== true) return;
      if (route.data.type !== "session" || route.data.sessionID === "dummy") return;
      const sessionID = root(route.data.sessionID);
      const idle = data.session.get(sessionID)?.time.idle;
      if (idle === void 0 || !isUnread(sessionID) || acknowledged.get(sessionID) === idle) return;
      acknowledged.set(sessionID, idle);
      void client.api.session.view({
        sessionID,
        idle
      }).then(() => {
        clearTimeout(viewRetryTimer);
        viewRetryTimer = void 0;
        viewRetryAttempt = 0;
      }, () => {
        if (acknowledged.get(sessionID) !== idle) return;
        acknowledged.delete(sessionID);
        if (viewRetryTimer) return;
        const delay = Math.min(VIEW_RETRY_DELAY * 2 ** viewRetryAttempt, VIEW_RETRY_MAX_DELAY);
        viewRetryAttempt++;
        viewRetryTimer = setTimeout(() => {
          viewRetryTimer = void 0;
          setViewRetry((value) => value + 1);
        }, delay);
      });
    });
    createEffect(() => {
      if (!enabled()) return;
      const next = normalize(state());
      if (k(next, state())) return;
      update((draft) => {
        const next2 = normalize(draft);
        draft.tabs = next2.tabs;
        draft.unread = next2.unread;
      });
    });
    const openTabSessions = createMemo(() => state().tabs.map((tab) => tab.sessionID).sort().join("\n"));
    createEffect(() => {
      if (!enabled()) return;
      if (client.connection.status() !== "connected") return;
      const signature = openTabSessions();
      if (signature === "") return;
      const sessionIDs = signature.split("\n");
      let stale = false;
      void (async () => {
        await Promise.allSettled(sessionIDs.map((sessionID) => data.session.sync(sessionID, {
          children: true
        })));
        if (stale) return;
        const locations = new Map(sessionIDs.map((sessionID) => data.session.get(sessionID)?.location).filter((location2) => location2 !== void 0).map((location2) => [locationKey(location2), location2]));
        await Promise.allSettled(Array.from(locations.values(), (location2) => Promise.all([data.location.syncInfo(location2), data.location.vcs.sync(location2)])));
      })();
      const timer = setTimeout(async () => {
        const sessions = state().tabs.map((tab) => tab.sessionID).filter((sessionID) => sessionID !== current());
        for (const sessionID of sessions) {
          if (stale) return;
          await Promise.allSettled([data.session.message.sync(sessionID), data.session.pending.sync(sessionID), data.session.permission.sync(sessionID), data.session.form.sync(sessionID)]);
        }
      }, TAB_PREFETCH_DELAY);
      onCleanup(() => {
        stale = true;
        clearTimeout(timer);
      });
    });
    onCleanup(event.on("session.moved", (evt) => {
      if (!enabled() || !state().tabs.some((tab) => tab.sessionID === root(evt.data.sessionID))) return;
      void Promise.allSettled([data.location.syncInfo(evt.data.location), data.location.vcs.sync(evt.data.location)]);
    }));
    onCleanup(event.on("session.inbox.enqueued", (evt) => {
      if (!enabled() || evt.data.item.type !== "user") return;
      const sessionID = root(evt.data.sessionID);
      if (current() === sessionID || !state().tabs.some((tab) => tab.sessionID === sessionID)) return;
      setPromptPulses((pulses) => ({
        ...pulses,
        [sessionID]: (pulses[sessionID] ?? 0) + 1
      }));
    }));
    onCleanup(event.on("session.deleted", (evt) => {
      const target = root(evt.data.sessionID);
      setClosedTabs((entries) => entries.filter((entry) => entry.tab.sessionID !== target));
      remove(evt.data.sessionID, enabled());
    }));
    function remove(sessionID, navigate) {
      const target = root(sessionID);
      cancelledTabs.add(target);
      family(target).forEach((id) => {
        scrollAnchors.delete(id);
        setExpandedGroups(id, void 0);
      });
      const known = currentTab();
      const closed = closeSessionTab(state().tabs, target, known?.sessionID === target ? known.index : void 0);
      const selected = navigate && current() === target;
      if (closed.tabs === state().tabs && !selected) return;
      const previous = selected ? moveSessionTabHistory(recordSessionTabHistory(history, target), closed.tabs, target) : {
        history,
        sessionID: void 0
      };
      const next = previous.sessionID ?? closed.next;
      history = previous.history;
      update((draft) => {
        draft.tabs = closeSessionTab(draft.tabs, target).tabs;
      });
      setPromptPulses((pulses) => {
        if (pulses[target] === void 0) return pulses;
        const next2 = {
          ...pulses
        };
        delete next2[target];
        return next2;
      });
      if (selected) route.navigate(next ? {
        type: "session",
        sessionID: next
      } : {
        type: "home"
      });
    }
    return {
      enabled,
      tabs() {
        return state().tabs;
      },
      recentlyClosed() {
        return closedTabs().filter((entry) => !state().tabs.some((tab) => tab.sessionID === entry.tab.sessionID)).toReversed().map((entry) => ({
          ...entry.tab,
          title: data.session.get(entry.tab.sessionID)?.title ?? entry.tab.title
        }));
      },
      newTab() {
        return newTab();
      },
      current,
      status,
      scrollAnchor(sessionID) {
        const target = root(sessionID);
        if (!state().tabs.some((tab) => tab.sessionID === target)) return;
        return scrollAnchors.get(sessionID);
      },
      setScrollAnchor(sessionID, anchor) {
        const target = root(sessionID);
        if (anchor === void 0 || !state().tabs.some((tab) => tab.sessionID === target)) {
          scrollAnchors.delete(sessionID);
          return;
        }
        const current2 = scrollAnchors.get(sessionID);
        if (current2 && anchorKey(current2.target) === anchorKey(anchor.target) && current2.screenY === anchor.screenY) return;
        scrollAnchors.set(sessionID, anchor);
      },
      groupExpanded(sessionID, groupID) {
        return expandedGroups[sessionID]?.[groupID];
      },
      setGroupExpanded(sessionID, groupID, expanded) {
        setExpandedGroups(sessionID, (current2) => ({
          ...current2,
          [groupID]: expanded
        }));
      },
      select(sessionID) {
        if (!enabled()) return;
        route.navigate({
          type: "session",
          sessionID: root(sessionID)
        });
      },
      open(sessionID) {
        if (!enabled()) return;
        const session = root(sessionID);
        if (state().tabs.some((tab) => tab.sessionID === session)) return;
        cancelledTabs.delete(session);
        update((draft) => {
          draft.tabs = openSessionTab(draft.tabs, {
            sessionID: session,
            title: title(session)
          });
        });
      },
      add() {
        if (!enabled()) return;
        const sessionID = current();
        const currentLocation = (sessionID ? data.session.get(sessionID)?.location : void 0) ?? location.ref;
        route.navigate({
          type: "home",
          location: newSessionLocation(config.session.new_location, data.location.default().directory, currentLocation, location.error?.location)
        });
      },
      close(sessionID) {
        if (!enabled()) return;
        const target = sessionID ? root(sessionID) : current();
        if (!target) {
          const previous = moveSessionTabHistory(history, state().tabs, void 0);
          history = previous.history;
          const session = previous.sessionID ?? state().tabs.at(-1)?.sessionID;
          if (route.data.type === "home" && session) route.navigate({
            type: "session",
            sessionID: session
          });
          return;
        }
        const index = state().tabs.findIndex((tab2) => tab2.sessionID === target);
        const tab = state().tabs[index];
        if (tab) setClosedTabs((entries) => recordClosedSessionTab(entries, tab, index));
        remove(target, true);
      },
      reopen(sessionID) {
        if (!enabled()) return;
        const result = reopenSessionTab(closedTabs(), state().tabs, sessionID);
        setClosedTabs(result.stack);
        const tabs = result.tabs;
        if (!tabs || !result.sessionID) return;
        cancelledTabs.delete(result.sessionID);
        update((draft) => {
          draft.tabs = tabs;
        });
        route.navigate({
          type: "session",
          sessionID: result.sessionID
        });
      },
      move(sessionID, index) {
        if (!enabled()) return;
        const session = root(sessionID);
        if (moveSessionTab(state().tabs, session, index) === state().tabs) return;
        update((draft) => {
          draft.tabs = moveSessionTab(draft.tabs, session, index);
        });
      },
      cycle(direction) {
        if (!enabled()) return;
        const tab = cycleSessionTab(state().tabs, current(), direction);
        if (tab) route.navigate({
          type: "session",
          sessionID: tab.sessionID
        });
      },
      cycleUnread(direction) {
        if (!enabled()) return;
        const tab = cycleSessionTab(state().tabs, current(), direction, (tab2) => Boolean(status(tab2.sessionID).unread || status(tab2.sessionID).attention));
        if (tab) route.navigate({
          type: "session",
          sessionID: tab.sessionID
        });
      },
      selectIndex(index) {
        if (!enabled()) return;
        const tab = state().tabs[index];
        if (tab) route.navigate({
          type: "session",
          sessionID: tab.sessionID
        });
      }
    };
  }
});

export { SessionTabsProvider, useSessionTabs };
