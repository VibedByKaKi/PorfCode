import { useTerminalDimensions, createElement, insertNode, createTextNode, effect, setProp, insert, createComponent as createComponent2, memo as memo2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createSignal, onCleanup, createResource, createEffect, createMemo, Show, batch } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import path__default from 'path';
import { useDialog, dialogWidth, DIALOG_LIST_INSET } from '../ui/dialog.mjs';
import { dialogSelectContentWidth, DialogSelect } from '../ui/dialog-select.mjs';
import { DialogPrompt } from '../ui/dialog-prompt.mjs';
import { useRoute } from '../context/route.mjs';
import { useData } from '../context/data.mjs';
import { useClient } from '../context/client.mjs';
import { useLocation } from '../context/location.mjs';
import { useSessionTabs } from '../context/session-tabs.mjs';
import { useTheme } from '../context/theme.mjs';
import { Keymap } from '../context/keymap.mjs';
import { truncate } from '../util/locale.mjs';
import { abbreviateHome } from '../util/path-format.mjs';
import { useTuiPaths } from '../context/runtime.mjs';
import { truncateFilePath } from '../ui/file-path.mjs';
import { useToast } from '../ui/toast.mjs';
import { errorMessage } from '../util/error.mjs';
import { stringWidth } from '../util/string-width.node.mjs';
import { withTimestampedFallback } from '../../../util/src/session-title-fallback.mjs';
import { sessionStatusGutter } from './dialog-session-list.mjs';
import { Spinner } from './spinner.mjs';
import { projectName } from '../util/project.mjs';

const RECENT_LIMIT = 8;
const DialogOpenKey = Symbol("DialogOpen");
function DialogOpen(props) {
  const dialog = useDialog();
  const route = useRoute();
  const data = useData();
  const client = useClient();
  const location = useLocation();
  const sessionTabs = useSessionTabs();
  const toast = useToast();
  const theme = useTheme().surface("dialog");
  const paths = useTuiPaths();
  const dimensions = useTerminalDimensions();
  const shortcuts = Keymap.useShortcuts();
  const [filter, setFilter] = createSignal("");
  const [selectionMoved, setSelectionMoved] = createSignal(false);
  let closed = false;
  onCleanup(() => {
    closed = true;
  });
  const [recent] = createResource(() => {
    const changed = /* @__PURE__ */ new Map();
    const unsubscribe = client.event.listen((message) => {
      const event = message.details;
      if (event.type === "session.deleted" || event.type === "session.moved") changed.set(event.data.sessionID, event);
    });
    onCleanup(unsubscribe);
    return client.api.session.list({
      limit: 50,
      order: "desc",
      parentID: null,
      archived: false
    }).then((response) => {
      if (!closed) props.onLoad(response.data.flatMap((session) => {
        const event = changed.get(session.id);
        if (!event) return [session];
        if (event.type === "session.deleted") return [];
        return [moveOpenSession(props.sessions.find((entry) => entry.id === session.id) ?? session, event)];
      }));
      return true;
    }).catch(() => false).finally(unsubscribe);
  });
  const [projects] = createResource(() => data.project.sync().then(() => true, () => false));
  const [view, setView] = createSignal({
    type: "projects"
  });
  const projectID = () => {
    const current = view();
    return current.type === "worktrees" ? current.projectID : void 0;
  };
  const [focus, setFocus] = createSignal();
  const [creation, setCreation] = createSignal();
  const [creating, setCreating] = createSignal(false);
  let projectsSelection;
  let select;
  let pending;
  function snapshot() {
    return {
      view: view(),
      filter: select?.filter ?? "",
      selected: select?.selected?.value
    };
  }
  function restore(next) {
    batch(() => {
      setView(next.view);
      setSelectionMoved(false);
      setFocus(next.selected);
      select?.setFilter(next.filter);
    });
    if (next.selected) select?.moveTo(next.selected);
  }
  function back() {
    if (projectsSelection) restore(projectsSelection);
  }
  function newWorktree() {
    if (!projectID()) return;
    setCreation(snapshot());
  }
  function cancelCreation() {
    pending = creation();
    setCreation(void 0);
  }
  const [worktrees, worktreeActions] = createResource(projectID, (projectID2) => client.api.worktree.list({
    projectID: projectID2
  }).catch((error) => {
    toast.show({
      title: "Loading worktrees failed",
      message: errorMessage(error),
      variant: "error"
    });
    return [];
  }));
  const refreshed = /* @__PURE__ */ new Set();
  createEffect(() => {
    const id = projectID();
    if (!id || worktrees.latest === void 0 || refreshed.has(id)) return;
    refreshed.add(id);
    void client.api.worktree.refresh({
      projectID: id
    }).catch(() => void 0);
  });
  onCleanup(client.event.on("worktree.updated", (event) => {
    if (event.data.projectID === projectID()) void worktreeActions.refetch();
  }));
  const [matched] = createResource(() => {
    const value = filter().trim();
    return /^ses_[0-9A-Za-z]{26}$/.test(value) ? value : void 0;
  }, (sessionID) => client.api.session.get({
    sessionID
  }).then((session) => session.id === sessionID ? session : void 0).catch(() => void 0));
  const openTabs = createMemo(() => new Set(sessionTabs.enabled() ? sessionTabs.tabs().map((tab) => tab.sessionID) : []));
  const currentSessionID = createMemo(() => route.data.type === "session" ? data.session.root(route.data.sessionID) : void 0);
  const attention = (sessionID) => sessionTabs.status(sessionID).attention;
  const sessions = createMemo(() => {
    const seen = /* @__PURE__ */ new Set();
    const match = matched();
    const list = [...data.session.list(), ...props.sessions, ...match ? [match] : []].filter((session) => {
      if (session.parentID && session.id !== match?.id || seen.has(session.id)) return false;
      if (session.time.archived !== void 0 && session.id !== match?.id) return false;
      seen.add(session.id);
      return true;
    });
    const attentionByID = new Map(list.map((session) => [session.id, Boolean(attention(session.id))]));
    return list.toSorted((a, b) => {
      const attentionA = attentionByID.get(a.id) ?? false;
      const attentionB = attentionByID.get(b.id) ?? false;
      if (attentionA !== attentionB) return attentionA ? -1 : 1;
      return b.time.updated - a.time.updated;
    });
  });
  createEffect(() => {
    const knownRoots = new Set(props.sessions.map((session) => session.id));
    const active = data.session.active();
    active.forEach((id) => {
      void data.session.permission.sync(id).catch(() => void 0);
      void data.session.form.sync(id).catch(() => void 0);
    });
    new Set([...data.session.permission.sessions(), ...data.session.form.sessions(), ...recent() === true ? active : []].map((id) => data.session.root(id))).forEach((rootID) => {
      if (!knownRoots.has(rootID) && !data.session.get(rootID)) {
        void data.session.sync(rootID).catch(() => void 0);
      }
    });
  });
  const options = createMemo(() => {
    const tabs = openTabs();
    const currentID = currentSessionID();
    const candidates = sessions().filter((session) => !tabs.has(session.id) || attention(session.id) && session.id !== currentID);
    const attentionCount = candidates.filter((session) => attention(session.id)).length;
    const recent2 = filter().trim() ? sessions() : candidates.slice(0, Math.max(RECENT_LIMIT, attentionCount));
    const sessionOptions = recent2.map((session) => {
      const project = data.project.get(session.projectID);
      const name = projectName(project);
      const basename = path__default.basename(session.location.directory);
      const label = name && session.location.directory !== project?.canonical && name.toLowerCase() !== basename.toLowerCase() ? `${name} · ${basename}` : name || basename;
      const state = attention(session.id);
      const running = !state && (data.session.status(session.id) === "running" || data.session.family(session.id).some((id) => data.session.status(id) === "running"));
      return {
        title: withTimestampedFallback(session),
        searchText: `${session.id} ${session.location.directory}`,
        value: {
          type: "session",
          sessionID: session.id
        },
        category: "Sessions",
        footer: `${label ? `${truncate(label, 30)} · ` : ""}${timeAgo(session.time.updated)}`,
        onSelect: () => location.set(session.location),
        gutter: sessionStatusGutter(theme, state, running, tabs.has(session.id) ? () => (() => {
          var _el$ = createElement("text");
          insertNode(_el$, createTextNode(`▪`));
          effect((_$p) => setProp(_el$, "fg", theme.hue.accent[200], _$p));
          return _el$;
        })() : void 0)
      };
    });
    const current = location.ref ?? data.location.default();
    const projectOptions = data.project.list().filter((project) => project.canonical !== "/").filter((project, index, projects2) => projects2.findIndex((item) => item.canonical === project.canonical) === index).map((project) => ({
      directory: project.canonical,
      project
    })).map((item) => {
      const title = item.directory === item.project?.canonical ? projectName(item.project) ?? path__default.basename(item.directory) : path__default.basename(item.directory);
      const footer = abbreviateHome(item.directory, paths.home);
      const git = item.project?.vcs === "git";
      const width = dialogSelectContentWidth(Math.min(dialogWidth("large"), dimensions().width - 2)) - stringWidth(title) - (git ? 2 : 0);
      return {
        title,
        footer: `${truncateFilePath(footer, width)}${git ? " →" : ""}`,
        searchText: `${footer} ${projectName(item.project) ?? ""}`,
        value: {
          type: "project",
          directory: item.directory,
          ...git ? {
            projectID: item.project.id
          } : {}
        },
        category: "Projects",
        gutter: item.directory === current.directory || item.directory === location.current?.project.canonical ? () => (() => {
          var _el$3 = createElement("text");
          insertNode(_el$3, createTextNode(`●`));
          effect((_$p) => setProp(_el$3, "fg", theme.text.formfield.selected, _$p));
          return _el$3;
        })() : void 0
      };
    });
    return [...sessionOptions, ...projectOptions];
  });
  const worktreeOptions = createMemo(() => {
    const id = projectID();
    if (!id) return [];
    const project = data.project.get(id);
    if (!project) return [];
    const current = location.ref ?? data.location.default();
    const directories = [project.canonical, ...(worktrees.loading ? [] : worktrees() ?? []).map((worktree) => worktree.directory)];
    const width = Math.max(0, dialogSelectContentWidth(Math.min(dialogWidth("large"), dimensions().width - 2)) - Math.max(...directories.map((directory) => stringWidth(directory === project.canonical ? projectName(project) ?? path__default.basename(directory) : path__default.basename(directory)))));
    return directories.filter((directory, index) => directories.indexOf(directory) === index).toSorted((a, b) => {
      if (a === project.canonical) return -1;
      if (b === project.canonical) return 1;
      if (a === current.directory) return -1;
      if (b === current.directory) return 1;
      return 0;
    }).map((directory) => {
      const title = directory === project.canonical ? projectName(project) ?? path__default.basename(directory) : path__default.basename(directory);
      const footer = truncateFilePath(abbreviateHome(directory, paths.home), width);
      return {
        title,
        footer: footer + " ".repeat(Math.max(0, width - stringWidth(footer))),
        value: {
          type: "project",
          directory
        },
        gutter: directory === current.directory ? () => (() => {
          var _el$5 = createElement("text");
          insertNode(_el$5, createTextNode(`●`));
          effect((_$p) => setProp(_el$5, "fg", theme.text.formfield.selected, _$p));
          return _el$5;
        })() : void 0
      };
    });
  });
  return (() => {
    var _el$7 = createElement("box");
    insert(_el$7, createComponent2(Show, {
      get when() {
        return creation();
      },
      get fallback() {
        return createComponent2(DialogSelect, {
          ref: (value) => {
            select = value;
            dialog.setSize("large");
            if (!pending) return;
            const previous = pending;
            pending = void 0;
            restore(previous);
          },
          get title() {
            return memo2(() => !!projectID())() ? `${projectName(data.project.get(projectID())) ?? "Project"} / Worktrees` : "Open";
          },
          get placeholder() {
            return projectID() ? "Search worktrees…" : "Search sessions and projects…";
          },
          get options() {
            return memo2(() => !!projectID())() ? worktreeOptions() : options();
          },
          get current() {
            return memo2(() => !!currentSessionID())() ? {
              type: "session",
              sessionID: currentSessionID()
            } : void 0;
          },
          get focusTarget() {
            return focus();
          },
          get focusCurrent() {
            return focus() !== void 0;
          },
          sectionNavigation: true,
          get preserveSelection() {
            return selectionMoved();
          },
          onMove: () => {
            setSelectionMoved(true);
          },
          get onCancel() {
            return view().type === "projects" ? void 0 : back;
          },
          onFilter: setFilter,
          get emptyView() {
            return createComponent2(Show, {
              get when() {
                return memo2(() => !!!recent.loading)() && !projects.loading;
              },
              get children() {
                var _el$8 = createElement("box"), _el$9 = createElement("text");
                insertNode(_el$8, _el$9);
                setProp(_el$8, "paddingLeft", DIALOG_LIST_INSET);
                setProp(_el$8, "paddingRight", DIALOG_LIST_INSET);
                insertNode(_el$9, createTextNode(`No recent sessions or projects`));
                effect((_$p) => setProp(_el$9, "fg", theme.text.muted, _$p));
                return _el$8;
              }
            });
          },
          get footer() {
            return createComponent2(Show, {
              get when() {
                return memo2(() => !!projectID())() ? worktrees.loading : recent.loading || projects.loading || recent() === false || projects() === false;
              },
              get children() {
                var _el$1 = createElement("box");
                insert(_el$1, createComponent2(Show, {
                  get when() {
                    return memo2(() => !!projectID())() && worktrees.loading;
                  },
                  get children() {
                    return createComponent2(Spinner, {
                      get color() {
                        return theme.text.muted;
                      },
                      children: "Loading worktrees…"
                    });
                  }
                }), null);
                insert(_el$1, createComponent2(Show, {
                  get when() {
                    return memo2(() => !!!projectID())() && (recent.loading || projects.loading);
                  },
                  get children() {
                    return createComponent2(Spinner, {
                      get color() {
                        return theme.text.muted;
                      },
                      children: "Refreshing sessions and projects…"
                    });
                  }
                }), null);
                insert(_el$1, createComponent2(Show, {
                  get when() {
                    return memo2(() => !!!projectID())() && (recent() === false || projects() === false);
                  },
                  get children() {
                    var _el$10 = createElement("text"), _el$11 = createTextNode(`Could not refresh `), _el$13 = createTextNode(`.`);
                    insertNode(_el$10, _el$11);
                    insertNode(_el$10, _el$13);
                    insert(_el$10, (() => {
                      var _c$ = memo2(() => recent() === false);
                      return () => _c$() ? projects() === false ? "sessions and projects" : "sessions" : "projects";
                    })(), _el$13);
                    effect((_$p) => setProp(_el$10, "fg", theme.text.feedback.error.base, _$p));
                    return _el$10;
                  }
                }), null);
                return _el$1;
              }
            });
          },
          get bindings() {
            return [...!projectID() ? [{
              bind: "right",
              title: "Show project worktrees",
              group: "Dialog",
              run: () => {
                const target = select?.selected?.value;
                if (target?.type !== "project" || !target.projectID) return;
                projectsSelection = snapshot();
                restore({
                  view: {
                    type: "worktrees",
                    projectID: target.projectID
                  },
                  filter: "",
                  selected: {
                    type: "project",
                    directory: target.directory
                  }
                });
              }
            }] : [], ...projectID() ? [{
              bind: "left",
              title: "Return to projects",
              group: "Dialog",
              run: back
            }, {
              bind: "ctrl+n",
              title: "New worktree",
              group: "Dialog",
              run: newWorktree
            }] : []];
          },
          get footerHints() {
            return [...projectID() ? [{
              title: "new worktree",
              label: "ctrl+n"
            }] : []];
          },
          get noMatchView() {
            return (() => {
              var _el$14 = createElement("box"), _el$15 = createElement("text");
              insertNode(_el$14, _el$15);
              setProp(_el$14, "paddingLeft", DIALOG_LIST_INSET);
              setProp(_el$14, "paddingRight", DIALOG_LIST_INSET);
              insert(_el$15, (() => {
                var _c$2 = memo2(() => !!projectID());
                return () => _c$2() ? worktrees.loading ? "Loading worktrees…" : "No matching worktrees" : memo2(() => !!(recent.loading || projects.loading || matched.loading))() ? "Searching sessions and projects…" : memo2(() => !!shortcuts.get("session.list"))() ? `No matches · search all sessions with ${shortcuts.get("session.list")}` : "No matches";
              })());
              effect((_$p) => setProp(_el$15, "fg", theme.text.muted, _$p));
              return _el$14;
            })();
          },
          onSelect: (option) => {
            dialog.clear();
            if (option.value.type === "session") {
              route.navigate({
                type: "session",
                sessionID: option.value.sessionID
              });
              return;
            }
            const target = {
              directory: option.value.directory
            };
            route.navigate({
              type: "home",
              location: target
            });
            location.set(target);
          }
        });
      },
      get children() {
        return createComponent2(DialogPrompt, {
          size: "large",
          get title() {
            return `${projectName(data.project.get(projectID())) ?? "Project"} / New worktree`;
          },
          placeholder: "Worktree name (optional)",
          description: () => (() => {
            var _el$16 = createElement("text");
            insertNode(_el$16, createTextNode(`Leave blank for a random name.`));
            effect((_$p) => setProp(_el$16, "fg", theme.text.muted, _$p));
            return _el$16;
          })(),
          get busy() {
            return creating();
          },
          busyText: "Creating worktree…",
          onCancel: cancelCreation,
          onConfirm: (value) => {
            const id = projectID();
            const previous = creation();
            setCreating(true);
            void client.api.worktree.create({
              projectID: id,
              ...value.trim() ? {
                name: value.trim()
              } : {}
            }).then((created) => {
              if (closed || creation() !== previous) return;
              const target = {
                directory: created.directory
              };
              dialog.clear();
              route.navigate({
                type: "home",
                location: target
              });
              location.set(target);
            }).catch((error) => toast.show({
              title: "Creating worktree failed",
              message: errorMessage(error),
              variant: "error"
            })).finally(() => setCreating(false));
          }
        });
      }
    }));
    return _el$7;
  })();
}
function moveOpenSession(session, event) {
  return {
    ...session,
    location: event.data.location,
    projectID: event.data.projectID ?? session.projectID,
    subpath: event.data.subpath,
    time: {
      ...session.time,
      updated: Math.max(session.time.updated, event.created)
    }
  };
}
function timeAgo(timestamp) {
  const minutes = Math.floor((Date.now() - timestamp) / 6e4);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo`;
  return `${Math.floor(days / 365)}y`;
}

export { DialogOpen, DialogOpenKey, moveOpenSession };
