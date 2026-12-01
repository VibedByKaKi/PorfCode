import { createComponent as createComponent2, createElement, insertNode, setProp, insert, effect, memo as memo2, createTextNode } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createSignal, createResource, createMemo, onMount, Show } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import path__default from 'path';
import { ID } from '../../../schema/src/project.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { useDialog, DIALOG_LIST_INSET } from '../ui/dialog.mjs';
import { DialogSelect } from '../ui/dialog-select.mjs';
import { useRoute } from '../context/route.mjs';
import { useData } from '../context/data.mjs';
import { Keymap } from '../context/keymap.mjs';
import { truncate } from '../util/locale.mjs';
import { useTheme } from '../context/theme.mjs';
import { useClient } from '../context/client.mjs';
import { useLocal } from '../context/local.mjs';
import { createDebouncedSignal } from '../util/signal.mjs';
import { useToast } from '../ui/toast.mjs';
import { DialogSessionRename } from './dialog-session-rename.mjs';
import { Spinner } from './spinner.mjs';
import { errorMessage } from '../util/error.mjs';
import { useSessionTabs } from '../context/session-tabs.mjs';
import { useStorage } from '../context/storage.mjs';
import { useConfig, useNewDesigns } from '../config/index.mjs';
import { withTimestampedFallback } from '../../../util/src/session-title-fallback.mjs';
import { projectName } from '../util/project.mjs';
import { useLocation } from '../context/location.mjs';
import { TextAttributes2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function DialogSessionList() {
  const dialog = useDialog();
  const route = useRoute();
  const data = useData();
  const theme = useTheme().surface("dialog");
  const client = useClient();
  const local = useLocal();
  const sessionTabs = useSessionTabs();
  const config = useConfig().data;
  const newDesigns = useNewDesigns();
  const toast = useToast();
  const activeLocation = useLocation();
  const [filter, setFilter] = createSignal("");
  const shortcuts = Keymap.useShortcuts();
  const [search, setSearch] = createDebouncedSignal("", 150);
  const [toDelete, setToDelete] = createSignal();
  const [prefs, updatePrefs] = useStorage().store("session-list", {
    initial: {
      allProjects: config.tabs?.scope !== "cwd"
    }
  });
  const allProjects = () => prefs.allProjects;
  const pickerLocation = () => (route.data.type === "session" ? data.session.get(route.data.sessionID)?.location : void 0) ?? activeLocation.ref ?? data.location.default();
  const [searchResults, {
    mutate: setSearchResults
  }] = createResource(() => ({
    query: search().trim(),
    allProjects: allProjects(),
    location: pickerLocation()
  }), async ({
    query,
    allProjects: allProjects2,
    location
  }) => {
    try {
      if (!data.location.info(location)) await data.location.sync(location);
      const current = data.location.info(location);
      if (!current) throw new Error("Location unavailable");
      const response = await client.api.session.list({
        ...allProjects2 ? {} : current.project.id === ID.global ? {
          directory: current.directory
        } : {
          project: current.project.id,
          subpath: path__default.relative(current.project.directory, current.directory).replaceAll("\\", "/")
        },
        ...query ? {
          search: query
        } : {},
        limit: 50,
        order: "desc",
        parentID: null,
        archived: false
      });
      return {
        query,
        allProjects: allProjects2,
        sessions: response.data,
        error: void 0
      };
    } catch (error) {
      return {
        query,
        allProjects: allProjects2,
        sessions: [],
        error
      };
    }
  });
  const currentSessionID = createMemo(() => route.data.type === "session" ? route.data.sessionID : void 0);
  const localSessions = createMemo(() => {
    const query = filter().trim().toLowerCase();
    const current = data.location.info(pickerLocation());
    const sessions2 = data.session.list().filter((session) => session.time.archived === void 0 && (allProjects() || session.projectID === current?.project.id && session.location.directory === current.directory));
    if (!query) return sessions2;
    return sessions2.filter((session) => !session.parentID && withTimestampedFallback(session).toLowerCase().includes(query));
  });
  const sessions = createMemo(() => {
    const query = filter().trim();
    const local2 = localSessions();
    if (query !== search().trim()) return searchResults.latest?.sessions ?? local2;
    if (searchResults.loading) return searchResults.latest?.sessions ?? [];
    const result = searchResults();
    if (result?.query !== query || result.allProjects !== allProjects() || result.error) return local2;
    return result.sessions;
  });
  const searchState = createMemo(() => {
    const query = filter().trim();
    if (query !== search().trim() || searchResults.loading) return {
      message: query ? "Searching sessions…" : "Loading sessions…",
      error: false
    };
    const result = searchResults();
    if (result?.query === query && result.error) return {
      message: query ? "Could not search sessions. Change the search to try again." : "Could not load sessions.",
      error: true
    };
    return {
      message: query ? "No sessions found" : "No sessions available",
      error: false
    };
  });
  const quickSwitchHint = createMemo(() => {
    if (sessionTabs.enabled()) return;
    const first = shortcuts.get("session.quick_switch.1");
    const last = shortcuts.get("session.quick_switch.9");
    if (!first || !last) return;
    return quickSwitchRange(first, last);
  });
  const quickSwitchFooterHints = createMemo(() => {
    const hint = quickSwitchHint();
    return hint && local.session.slots().length > 0 ? [{
      title: "switch",
      label: hint
    }] : [];
  });
  const currentProjectName = createMemo(() => {
    const current = data.location.info(pickerLocation());
    if (!current) return "";
    const project = data.project.get(current.project.id);
    return projectName(project) ?? "";
  });
  const options = createMemo(() => {
    const today = (/* @__PURE__ */ new Date()).toDateString();
    const sessionMap = new Map(sessions().filter((session) => !session.parentID).map((session) => [session.id, session]));
    const pinned = sessionTabs.enabled() ? [] : local.session.pinned().filter((sessionID) => sessionMap.has(sessionID));
    const pinnedSet = new Set(pinned);
    const slotByID = new Map(local.session.slots().map((sessionID, index) => [sessionID, index + 1]));
    const option = (session, category) => {
      const directory = session.location.directory;
      const project = data.project.get(session.projectID);
      const root = session.subpath ? path__default.resolve(directory, ...session.subpath.split("/").map(() => "..")) : directory;
      const relative = path__default.relative(project?.canonical ?? root, root);
      const footer = relative.startsWith("..") || path__default.isAbsolute(relative) ? truncate(path__default.basename(relative), 25) : void 0;
      const slot = sessionTabs.enabled() ? void 0 : slotByID.get(session.id);
      const deleting = toDelete() === session.id;
      const attention = sessionTabs.status(session.id).attention;
      return {
        title: deleting ? `Press ${shortcuts.get("session.delete")} again to confirm` : withTimestampedFallback(session),
        value: session.id,
        category,
        footer,
        bg: deleting ? theme.background.action.destructive.focused : void 0,
        fg: deleting ? theme.text.action.destructive.focused : void 0,
        gutter: sessionStatusGutter(theme, attention, !attention && (data.session.status(session.id) === "running" || data.session.family(session.id).some((id) => data.session.status(id) === "running")), slot === void 0 ? void 0 : () => (() => {
          var _el$ = createElement("text");
          insert(_el$, slot);
          effect((_$p) => setProp(_el$, "fg", theme.hue.accent[200], _$p));
          return _el$;
        })())
      };
    };
    const remaining = sessions().filter((session) => !session.parentID && !pinnedSet.has(session.id)).map((session) => {
      const date = new Date(session.time.updated).toDateString();
      return option(session, date === today ? "Today" : date);
    });
    return [...pinned.map((sessionID) => option(sessionMap.get(sessionID), "Pinned")), ...remaining];
  });
  onMount(() => dialog.setSize("large"));
  return createComponent2(DialogSelect, {
    title: "Sessions",
    get titleView() {
      return (() => {
        var _el$2 = createElement("box"), _el$3 = createElement("text");
        insertNode(_el$2, _el$3);
        setProp(_el$2, "flexDirection", "row");
        insertNode(_el$3, createTextNode(`Sessions`));
        insert(_el$2, createComponent2(Show, {
          get when() {
            return memo2(() => !!!allProjects())() && currentProjectName();
          },
          get children() {
            var _el$5 = createElement("text"), _el$6 = createTextNode(` for `);
            insertNode(_el$5, _el$6);
            insert(_el$5, currentProjectName, null);
            effect((_$p) => setProp(_el$5, "fg", theme.text.muted, _$p));
            return _el$5;
          }
        }), null);
        effect((_p$) => {
          var _v$ = theme.text.base, _v$2 = TextAttributes2.BOLD;
          _v$ !== _p$.e && (_p$.e = setProp(_el$3, "fg", _v$, _p$.e));
          _v$2 !== _p$.t && (_p$.t = setProp(_el$3, "attributes", _v$2, _p$.t));
          return _p$;
        }, {
          e: void 0,
          t: void 0
        });
        return _el$2;
      })();
    },
    searchInTitle: true,
    get titlePlaceholder() {
      return memo2(() => !!(!allProjects() && currentProjectName()))() ? `Search sessions in ${currentProjectName()}` : "Search sessions";
    },
    get options() {
      return options();
    },
    skipFilter: true,
    get current() {
      return currentSessionID();
    },
    focusCurrent: false,
    preserveSelection: true,
    onFilter: (query) => {
      setFilter(query);
      setSearch(query);
    },
    get bindings() {
      return [{
        bind: "ctrl+a",
        title: allProjects() ? "Show current directory sessions" : "Show all project sessions",
        group: "Dialog",
        run: () => {
          void updatePrefs((draft) => {
            draft.allProjects = !draft.allProjects;
          }).catch(() => {
          });
        }
      }];
    },
    get emptyView() {
      return (() => {
        var _el$7 = createElement("box"), _el$8 = createElement("text");
        insertNode(_el$7, _el$8);
        setProp(_el$7, "paddingLeft", DIALOG_LIST_INSET);
        setProp(_el$7, "paddingRight", DIALOG_LIST_INSET);
        insert(_el$8, () => searchState().message);
        effect((_$p) => setProp(_el$8, "fg", searchState().error ? theme.text.feedback.error.base : theme.text.muted, _$p));
        return _el$7;
      })();
    },
    get noMatchView() {
      return (() => {
        var _el$9 = createElement("box"), _el$0 = createElement("text");
        insertNode(_el$9, _el$0);
        setProp(_el$9, "paddingLeft", DIALOG_LIST_INSET);
        setProp(_el$9, "paddingRight", DIALOG_LIST_INSET);
        insert(_el$0, () => searchState().message);
        effect((_$p) => setProp(_el$0, "fg", searchState().error ? theme.text.feedback.error.base : theme.text.muted, _$p));
        return _el$9;
      })();
    },
    onMove: () => setToDelete(void 0),
    onSelect: (option) => {
      route.navigate({
        type: "session",
        sessionID: option.value
      });
      dialog.clear();
    },
    get actions() {
      return [{
        command: "session.pin.toggle",
        title: "pin/unpin",
        hidden: sessionTabs.enabled(),
        onTrigger: (option) => local.session.togglePin(option.value)
      }, {
        command: "session.delete",
        title: "delete",
        onTrigger: (option) => {
          if (toDelete() !== option.value) {
            setToDelete(option.value);
            return;
          }
          void client.api.session.remove({
            sessionID: option.value
          }).then(() => {
            setSearchResults((result) => result ? {
              ...result,
              sessions: result.sessions.filter((session) => session.id !== option.value)
            } : result);
          }).catch((error) => {
            setToDelete(void 0);
            toast.show({
              message: `Failed to delete session: ${errorMessage(error)}`,
              variant: "error",
              duration: 5e3
            });
          });
        }
      }, {
        command: "session.rename",
        title: "rename",
        onTrigger: (option) => {
          const session = sessions().find((session2) => session2.id === option.value);
          DialogSessionRename.show(dialog, option.value, session && withTimestampedFallback(session));
        }
      }];
    },
    get footerHints() {
      return [...newDesigns() ? [] : quickSwitchFooterHints(), {
        title: allProjects() ? "current directory" : "all projects",
        label: "ctrl+a",
        side: "right"
      }];
    }
  });
}
function quickSwitchRange(first, last) {
  const prefix = first.slice(0, -1);
  if (first.endsWith("1") && last === `${prefix}9`) return `${prefix}1-9`;
  return `${first} through ${last}`;
}
function sessionStatusGutter(theme, attention, running, fallback) {
  if (attention) {
    return (color) => (() => {
      var _el$1 = createElement("text");
      insert(_el$1, attention === "permission" ? "!" : "?");
      effect((_p$) => {
        var _v$3 = color === theme.text.action.primary.focused ? color : theme.text.feedback.warning.base, _v$4 = TextAttributes2.BOLD;
        _v$3 !== _p$.e && (_p$.e = setProp(_el$1, "fg", _v$3, _p$.e));
        _v$4 !== _p$.t && (_p$.t = setProp(_el$1, "attributes", _v$4, _p$.t));
        return _p$;
      }, {
        e: void 0,
        t: void 0
      });
      return _el$1;
    })();
  }
  if (running) return (color) => createComponent2(Spinner, {
    color
  });
  return fallback;
}

export { DialogSessionList, sessionStatusGutter };
