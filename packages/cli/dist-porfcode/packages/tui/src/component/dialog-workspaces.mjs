import { useTerminalDimensions, createElement, insert, createComponent as createComponent2, memo as memo2, insertNode, setProp, createTextNode, effect, mergeProps as mergeProps3 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { createMemo, createSignal, onMount, createResource, createEffect, onCleanup, Show } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import path__default from 'path';
import { DialogSelect, dialogSelectContentWidth } from '../ui/dialog-select.mjs';
import { useDialog, DIALOG_LIST_INSET, dialogWidth } from '../ui/dialog.mjs';
import { useClient } from '../context/client.mjs';
import { Keymap } from '../context/keymap.mjs';
import { useTheme } from '../context/theme.mjs';
import { useData } from '../context/data.mjs';
import { abbreviateHome } from '../util/path-format.mjs';
import { useTuiPaths } from '../context/runtime.mjs';
import { truncateLeft } from '../util/locale.mjs';
import { errorMessage } from '../util/error.mjs';
import { isRecord } from '../util/record.mjs';
import { useToast } from '../ui/toast.mjs';
import { Spinner } from './spinner.mjs';
import { DialogWorkspaceFileChanges } from './dialog-workspace-file-changes.mjs';
import { useRoute } from '../context/route.mjs';
import { DialogWorktreeName } from './dialog-worktree-name.mjs';
import { TextAttributes2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function DialogWorkspaces(props) {
  const dialog = useDialog();
  const client = useClient();
  const dimensions = useTerminalDimensions();
  const theme = useTheme().surface("dialog");
  const sessionData = useData();
  const route = useRoute();
  const toast = useToast();
  const paths = useTuiPaths();
  const shortcuts = Keymap.useShortcuts();
  const location = createMemo(() => sessionData.location.info(props.location));
  const [working, setWorking] = createSignal(Boolean(props.initialRemoving));
  const [toDelete, setToDelete] = createSignal();
  const [removing, setRemoving] = createSignal(props.initialRemoving);
  const [replacementCurrent, setReplacementCurrent] = createSignal();
  const [loadError, setLoadError] = createSignal();
  onMount(() => dialog.setSize("xlarge"));
  function reopen(initialRemoving) {
    dialog.replace(() => createComponent2(DialogWorkspaces, mergeProps3(props, {
      get initialDirectories() {
        return directoryData();
      },
      initialRemoving
    })));
  }
  const [loadedProject] = createResource(() => location()?.project.id === props.projectID ? void 0 : props.projectID, (projectID) => client.api.location.get({
    location: {
      directory: location()?.directory || paths.cwd
    }
  }).then((result) => result.project.id === projectID ? result.project.directory : void 0).catch(() => void 0));
  const currentCheckout = createMemo(() => {
    if (location()?.project.id === props.projectID) return location()?.project.directory;
    return loadedProject();
  });
  const [directories, {
    refetch
  }] = createResource(() => props.fixture || props.initialRemoving ? void 0 : props.projectID, async (projectID, info) => {
    try {
      const directories2 = await client.api.worktree.list({
        projectID
      });
      setLoadError(void 0);
      return directories2;
    } catch (error) {
      setLoadError(error);
      return info.value;
    }
  });
  let refreshed = false;
  createEffect(() => {
    if (props.fixture || props.initialRemoving || directories.latest === void 0 || refreshed) return;
    refreshed = true;
    void refresh().catch(() => void 0);
  });
  onCleanup(client.event.on("worktree.updated", (event) => {
    if (event.data.projectID === props.projectID) void refetch();
  }));
  function refresh() {
    return client.api.worktree.refresh({
      projectID: props.projectID
    });
  }
  const directoryData = createMemo(() => directories.latest ?? props.initialDirectories);
  const showError = createMemo(() => Boolean(loadError()) && !directoryData());
  const currentDirectory = createMemo(() => replacementCurrent() ?? (props.current?.type === "directory" ? props.current.directory : currentCheckout()));
  const currentRoot = createMemo(() => {
    if (showError()) return;
    const directory = currentDirectory();
    if (!directory) return;
    return directoryData()?.filter((root) => contains(root.directory, directory)).toSorted((a, b) => b.directory.length - a.directory.length)[0];
  });
  const options = createMemo(() => {
    if (showError()) return [];
    const data = directoryData();
    const current2 = currentRoot()?.directory;
    if (directories.loading && !data && !current2) return [];
    const roots = [...data ?? []];
    roots.sort((a, b) => {
      if (a.directory === current2) return -1;
      if (b.directory === current2) return 1;
      if (Boolean(a.strategy) !== Boolean(b.strategy)) return a.strategy ? 1 : -1;
      if (!a.strategy && !b.strategy) return a.directory.length - b.directory.length;
      return 0;
    });
    if (roots.length === 0) return [];
    const subdirectories = sessionData.session.list().filter((session) => session.projectID === props.projectID && session.subpath && ![".", "/"].includes(session.subpath)).map((session) => session.location.directory).filter((directory) => currentRoot() || directory !== currentDirectory()).filter((directory) => !roots.some((root) => root.directory === directory)).filter((directory, index, directories2) => directories2.indexOf(directory) === index).map((location2) => ({
      location: location2,
      root: roots.filter((root) => contains(root.directory, location2)).toSorted((a, b) => b.directory.length - a.directory.length)[0]
    })).filter((item) => item.root !== void 0);
    const list = [...roots.map((root) => ({
      location: root.directory,
      root
    })), ...subdirectories].toSorted((a, b) => {
      const root = roots.indexOf(a.root) - roots.indexOf(b.root);
      if (root !== 0) return root;
      if (a.location === a.root.directory) return -1;
      if (b.location === b.root.directory) return 1;
      return a.location.localeCompare(b.location);
    });
    const titleWidth = Math.max(1, dialogSelectContentWidth(Math.min(dialogWidth("xlarge"), dimensions().width - 2)));
    return list.map((item) => {
      const title = abbreviateHome(item.location, paths.home);
      const suffix = item.location === item.root.directory ? void 0 : path__default.sep + path__default.relative(item.root.directory, item.location);
      const visible = truncateLeft(title, titleWidth);
      const split = suffix ? Math.max(0, visible.length - suffix.length) : visible.length;
      const deleting = toDelete() === item.location;
      const isRemoving = removing() === item.location;
      return {
        title,
        titleView: isRemoving ? (() => {
          var _el$ = createElement("span"), _el$2 = createTextNode(`Deleting `);
          insertNode(_el$, _el$2);
          insert(_el$, () => item.location, null);
          effect((_$p) => setProp(_el$, "style", {
            fg: theme.text.feedback.error.base
          }, _$p));
          return _el$;
        })() : deleting ? (() => {
          var _el$3 = createElement("span"), _el$4 = createTextNode(`Press `), _el$5 = createTextNode(` again to confirm`);
          insertNode(_el$3, _el$4);
          insertNode(_el$3, _el$5);
          insert(_el$3, () => shortcuts.get("dialog.move_session.delete"), _el$5);
          effect((_$p) => setProp(_el$3, "style", {
            fg: theme.text.action.destructive.base
          }, _$p));
          return _el$3;
        })() : suffix ? [memo2(() => visible.slice(0, split)), (() => {
          var _el$6 = createElement("span");
          insert(_el$6, () => visible.slice(split));
          effect((_$p) => setProp(_el$6, "style", {
            fg: theme.text.muted
          }, _$p));
          return _el$6;
        })()] : void 0,
        bg: deleting ? theme.background.action.destructive.base : void 0,
        value: {
          type: "directory",
          directory: item.location,
          subdirectory: item.location !== item.root.directory
        },
        category: item.root.directory === current2 ? "Current" : "Other",
        titleWidth,
        truncateTitle: "left"
      };
    });
  });
  const current = createMemo(() => {
    if (directories.loading || loadedProject.loading) return;
    const replacement = replacementCurrent();
    if (replacement) return {
      type: "directory",
      directory: replacement,
      subdirectory: false
    };
    return props.current;
  });
  async function removedCurrent(current2) {
    if (!current2) return false;
    const fallback = directoryData()?.findLast((item) => item.strategy === void 0)?.directory;
    if (fallback) setReplacementCurrent(fallback);
    if (route.data.type === "session") {
      route.navigate({
        type: "home"
      });
      dialog.clear();
      return true;
    }
    if (fallback) {
      props.onCurrentChange?.({
        type: "directory",
        directory: fallback,
        subdirectory: false
      });
      return true;
    }
    dialog.clear();
    return true;
  }
  async function remove(option) {
    if (!option.value || option.value.type !== "directory" || option.value.subdirectory || removing()) return;
    const data = directoryData();
    const selected = option.value;
    const root = data?.find((item) => item.directory === selected.directory);
    if (!root?.strategy) return;
    const deletingCurrent = selected.directory === currentRoot()?.directory;
    if (toDelete() !== selected.directory) {
      setToDelete(selected.directory);
      return;
    }
    setToDelete(void 0);
    setRemoving(selected.directory);
    setWorking(true);
    const request = {
      directory: selected.directory,
      projectID: props.projectID
    };
    const error = await client.api.worktree.remove({
      ...request,
      force: false
    }).then(() => void 0, (error2) => error2);
    if (error) {
      setRemoving(void 0);
      setWorking(false);
      if (isRecord(error) && isRecord(error.data) && error.data.forceRequired === true) {
        const status = await client.api.vcs.status({
          location: {
            directory: selected.directory
          }
        }).catch(() => void 0);
        const choice = await DialogWorkspaceFileChanges.show(dialog, status?.data ?? [], {
          title: "Delete worktree?",
          message: "This worktree has file changes. Do you want to delete it anyway?",
          confirm: {
            title: "delete",
            key: "d"
          }
        });
        if (choice !== "yes") {
          reopen();
          return;
        }
        reopen(selected.directory);
        const forcedError = await client.api.worktree.remove({
          ...request,
          force: true
        }).then(() => void 0, (error2) => error2);
        if (forcedError) {
          toast.show({
            variant: "error",
            title: "Failed to delete worktree",
            message: errorMessage(forcedError)
          });
          reopen();
          return;
        }
        setRemoving(void 0);
        setWorking(false);
        if (await removedCurrent(deletingCurrent)) return;
        reopen();
        return;
      }
      toast.show({
        variant: "error",
        title: "Failed to delete worktree",
        message: errorMessage(error)
      });
      return;
    }
    await refetch();
    setRemoving(void 0);
    setWorking(false);
    if (await removedCurrent(deletingCurrent)) return;
  }
  async function create() {
    const name = await DialogWorktreeName.show(dialog);
    if (name === null) return;
    props.onSelect({
      type: "new",
      name
    });
  }
  async function move(option) {
    if (route.data.type !== "session" || option.value?.type !== "directory") return;
    const sessionID = route.data.sessionID;
    const directory = option.value.directory;
    dialog.clear();
    await client.api.session.move({
      sessionID,
      directory
    }).catch(toast.error);
  }
  const fullHeight = createMemo(() => Math.max(8, Math.min(16, dimensions().height - Math.floor(dimensions().height / 4) - 2)));
  return (() => {
    var _el$7 = createElement("box");
    insert(_el$7, createComponent2(DialogSelect, {
      grow: true,
      title: "Worktrees",
      get titleView() {
        return (() => {
          var _el$8 = createElement("box"), _el$9 = createElement("text");
          insertNode(_el$8, _el$9);
          setProp(_el$8, "flexDirection", "row");
          setProp(_el$8, "gap", 1);
          insertNode(_el$9, createTextNode(`Worktrees`));
          insert(_el$8, createComponent2(Show, {
            get when() {
              return working() || directories.loading || loadedProject.loading;
            },
            get children() {
              return createComponent2(Spinner, {});
            }
          }), null);
          effect((_p$) => {
            var _v$ = theme.text.base, _v$2 = TextAttributes2.BOLD;
            _v$ !== _p$.e && (_p$.e = setProp(_el$9, "fg", _v$, _p$.e));
            _v$2 !== _p$.t && (_p$.t = setProp(_el$9, "attributes", _v$2, _p$.t));
            return _p$;
          }, {
            e: void 0,
            t: void 0
          });
          return _el$8;
        })();
      },
      get renderFilter() {
        return !showError();
      },
      flat: true,
      get options() {
        return options();
      },
      get emptyView() {
        return memo2(() => !!showError())() ? (() => {
          var _el$1 = createElement("box"), _el$10 = createElement("text"), _el$12 = createElement("text"), _el$13 = createElement("text");
          insertNode(_el$1, _el$10);
          insertNode(_el$1, _el$12);
          insertNode(_el$1, _el$13);
          setProp(_el$1, "paddingLeft", DIALOG_LIST_INSET);
          setProp(_el$1, "paddingRight", DIALOG_LIST_INSET);
          insertNode(_el$10, createTextNode(`Could not load worktrees`));
          insert(_el$12, () => errorMessage(loadError()));
          insertNode(_el$13, createTextNode(`Close and reopen Worktrees to try again.`));
          effect((_p$) => {
            var _v$3 = theme.text.feedback.error.base, _v$4 = TextAttributes2.BOLD, _v$5 = theme.text.muted, _v$6 = theme.text.muted;
            _v$3 !== _p$.e && (_p$.e = setProp(_el$10, "fg", _v$3, _p$.e));
            _v$4 !== _p$.t && (_p$.t = setProp(_el$10, "attributes", _v$4, _p$.t));
            _v$5 !== _p$.a && (_p$.a = setProp(_el$12, "fg", _v$5, _p$.a));
            _v$6 !== _p$.o && (_p$.o = setProp(_el$13, "fg", _v$6, _p$.o));
            return _p$;
          }, {
            e: void 0,
            t: void 0,
            a: void 0,
            o: void 0
          });
          return _el$1;
        })() : memo2(() => !!(directories.loading || loadedProject.loading))() ? (() => {
          var _el$15 = createElement("box"), _el$16 = createElement("text");
          insertNode(_el$15, _el$16);
          setProp(_el$15, "paddingLeft", DIALOG_LIST_INSET);
          setProp(_el$15, "paddingRight", DIALOG_LIST_INSET);
          insertNode(_el$16, createTextNode(`Loading worktrees…`));
          effect((_$p) => setProp(_el$16, "fg", theme.text.muted, _$p));
          return _el$15;
        })() : (() => {
          var _el$18 = createElement("box"), _el$19 = createElement("text");
          insertNode(_el$18, _el$19);
          setProp(_el$18, "paddingLeft", DIALOG_LIST_INSET);
          setProp(_el$18, "paddingRight", DIALOG_LIST_INSET);
          insertNode(_el$19, createTextNode(`No worktrees available`));
          effect((_$p) => setProp(_el$19, "fg", theme.text.muted, _$p));
          return _el$18;
        })();
      },
      get noMatchView() {
        return (() => {
          var _el$21 = createElement("box"), _el$22 = createElement("text");
          insertNode(_el$21, _el$22);
          setProp(_el$21, "paddingLeft", DIALOG_LIST_INSET);
          setProp(_el$21, "paddingRight", DIALOG_LIST_INSET);
          insertNode(_el$22, createTextNode(`No worktrees found`));
          effect((_$p) => setProp(_el$22, "fg", theme.text.muted, _$p));
          return _el$21;
        })();
      },
      get locked() {
        return showError() || directories.loading || loadedProject.loading || Boolean(removing());
      },
      get current() {
        return current();
      },
      onSelect: (option) => {
        if (option.value) props.onSelect(option.value);
      },
      onMove: () => setToDelete(void 0),
      get actions() {
        return memo2(() => !!(showError() || props.fixture))() ? [] : [...route.data.type === "session" ? [{
          command: "dialog.move_session.move",
          title: "move",
          onTrigger: move
        }] : [], {
          command: "dialog.move_session.new",
          title: "new",
          selection: "none",
          onTrigger: () => void create()
        }, {
          command: "dialog.move_session.delete",
          title: "delete",
          disabled: (option) => {
            const value = option?.value;
            if (!value || value.type !== "directory" || value.subdirectory) return true;
            return !directoryData()?.find((item) => item.directory === value.directory)?.strategy;
          },
          onTrigger: remove
        }, {
          command: "dialog.move_session.refresh",
          title: "refresh",
          selection: "none",
          onTrigger: () => void refresh().catch(toast.error)
        }];
      }
    }));
    effect((_$p) => setProp(_el$7, "minHeight", showError() ? 5 : fullHeight(), _$p));
    return _el$7;
  })();
}
function contains(root, directory) {
  if (root === directory) return true;
  const relative = path__default.relative(root, directory);
  return relative && relative !== ".." && !relative.startsWith(".." + path__default.sep) && !path__default.isAbsolute(relative);
}

export { DialogWorkspaces };
