import { useRenderer, useTerminalDimensions, createElement, insertNode, setProp, use, insert, createComponent as createComponent2, memo as memo2, effect } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { createSignal, createResource, createMemo, createEffect, on, Show, batch, onCleanup } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useConfig } from '../config/index.mjs';
import { useData } from '../context/data.mjs';
import { Keymap } from '../context/keymap.mjs';
import { InteractivityProvider } from '../context/interactivity.mjs';
import { useSessionTerminals } from '../context/session-terminals.mjs';
import { usePromptRef } from '../context/prompt.mjs';
import { usePanel } from '../context/panel.mjs';
import { useStorage } from '../context/storage.mjs';
import { useDialog } from '../ui/dialog.mjs';
import { Session } from '../routes/session/index.mjs';
import { Sidebar } from '../routes/session/sidebar.mjs';
import { clampSessionPaneWidth, SESSION_SIDEBAR_WIDTH } from '../ui/layout.mjs';
import { createPaneResize } from '../ui/pane-resize.mjs';
import { PaneResizeHandle } from '../ui/pane-resize-handle.mjs';
import { useToast } from '../ui/toast.mjs';
import { TerminalPane } from './terminal-pane.mjs';
import { PanelHost } from './panel-host.mjs';
import { CliRenderEvents2, MouseEvent2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';
import { RGBA2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function SessionFrame(props) {
  const sessions = useSessionTerminals();
  const prompt = usePromptRef();
  const config = useConfig();
  const data = useData();
  const toast = useToast();
  const terminalError = () => toast.show({
    variant: "error",
    message: "Unable to load terminal"
  });
  const renderer = useRenderer();
  const dimensions = useTerminalDimensions();
  const panels = usePanel();
  const dialog = useDialog();
  const availableWidth = () => Math.max(0, dimensions().width - props.verticalTabsWidth);
  const defaultPaneWidth = () => Math.max(1, Math.floor(panels.width() / 2));
  const [layout, updateLayout] = useStorage().store("layout", {
    initial: {}
  });
  const paneResize = createPaneResize({
    value: () => layout.paneWidth ?? layout.terminalWidth ?? defaultPaneWidth(),
    defaultValue: defaultPaneWidth,
    clamp: (width) => clampSessionPaneWidth(width, panels.width()),
    fromMouse: (event) => dimensions().width - event.x - 1,
    contains: (event, width) => event.x >= dimensions().width - width - 1 && event.x <= dimensions().width - width,
    onCommit: (width) => {
      void updateLayout((draft) => {
        draft.paneWidth = width;
      }).catch((error) => console.error("Failed to persist TUI layout", error));
    }
  });
  let resizeRelease = false;
  const finishPaneResize = (event) => {
    if (paneResize.resizing()) {
      resizeRelease = true;
      queueMicrotask(() => {
        resizeRelease = false;
      });
    }
    paneResize.onMouseUp(event);
  };
  const [sidebarOpen, setSidebarOpen] = createSignal(false);
  const [sessionWidth, setSessionWidth] = createSignal();
  const [activePane, setActivePane] = createSignal("session");
  const [restoreTerminalFocus, setRestoreTerminalFocus] = createSignal(false);
  let focusTerminal;
  let showTerminals;
  let sessionScroll;
  let sessionNode;
  let rightNode;
  let panelNode;
  createResource(() => sessions.available() ? props.sessionID : void 0, (sessionID) => sessions.refresh(sessionID).catch(() => void 0));
  const session = () => sessions.get(props.sessionID);
  const selectedTerminal = () => {
    if (!sessions.available()) return;
    const value = session();
    return value.terminals.find((terminal) => terminal.id === value.selectedTerminalID);
  };
  const activePanel = createMemo(() => {
    const current = panels.current();
    if (current?.sessionID === props.sessionID) return current;
  });
  const fullscreen = () => activePanel() !== void 0 && panels.presentation() === "fullscreen";
  createEffect(on([activePanel, () => selectedTerminal()?.id], ([panel, terminal], previous) => {
    if (panel && panel !== previous?.[0]) {
      setSidebarOpen(false);
      if (terminal) void sessions.selectTerminal(props.sessionID, null).catch(toast.error);
      return;
    }
    if (terminal && terminal !== previous?.[1]) {
      setSidebarOpen(false);
      if (panel) panels.close();
    }
  }));
  const wide = createMemo(() => dimensions().width - props.verticalTabsWidth > 120);
  const sidebarVisible = createMemo(() => {
    if (data.session.get(props.sessionID)?.parentID) return false;
    if (sidebarOpen()) return true;
    return (config.data.session?.sidebar ?? "auto") === "auto" && wide();
  });
  const rightPane = createMemo(() => {
    if (activePanel()) return "panel";
    if (sidebarOpen() && sidebarVisible()) return "sidebar";
    if (selectedTerminal()) return "terminal";
    if (sidebarVisible()) return "sidebar";
  });
  const toggleSidebar = () => {
    batch(() => {
      const visible = rightPane() === "sidebar";
      void config.update((draft) => {
        draft.session = {
          ...draft.session,
          sidebar: visible ? "hide" : "auto"
        };
      }).catch(toast.error);
      setSidebarOpen(!visible);
      if (!visible && activePanel()) panels.close();
      if (!visible && selectedTerminal()) void sessions.selectTerminal(props.sessionID, null).catch(toast.error);
    });
  };
  const focusSession = () => {
    if (fullscreen()) return;
    if (activePane() === "right") renderer.currentFocusedRenderable?.blur();
    setActivePane("session");
    prompt.current?.focus();
  };
  const focusRightPane = () => {
    setActivePane("right");
    if (activePanel()) {
      panelNode?.focus();
      return;
    }
    focusTerminal?.();
  };
  const onFocused = () => {
    const current = renderer.currentFocusedRenderable;
    if (rightPane() !== "sidebar" && within(current, rightNode)) setActivePane("right");
    if (!fullscreen() && within(current, sessionNode)) setActivePane("session");
  };
  renderer.on(CliRenderEvents2.FOCUSED_RENDERABLE, onFocused);
  onCleanup(() => renderer.off(CliRenderEvents2.FOCUSED_RENDERABLE, onFocused));
  createEffect(() => {
    if (fullscreen()) focusRightPane();
  });
  createEffect(() => {
    if (rightPane() !== "terminal" && rightPane() !== "panel") setActivePane("session");
  });
  createEffect(() => {
    if (!restoreTerminalFocus() || selectedTerminal()) return;
    setRestoreTerminalFocus(false);
    focusSession();
  });
  Keymap.createLayer(() => ({
    mode: "global",
    enabled: () => (rightPane() === "terminal" || activePanel() !== void 0) && dialog.stack.length === 0,
    commands: [{
      id: "pane.focus.left",
      title: "Focus session pane",
      enabled: () => !fullscreen(),
      run: focusSession
    }, {
      id: "pane.focus.right",
      title: "Focus right pane",
      run: focusRightPane
    }]
  }));
  Keymap.createLayer(() => ({
    mode: "global",
    commands: [{
      id: "session.sidebar.toggle",
      title: rightPane() === "sidebar" ? "Hide sidebar" : "Show sidebar",
      group: "Session",
      palette: true,
      run: () => {
        toggleSidebar();
        dialog.clear();
      }
    }, ...sessions.available() ? [{
      id: "terminal.toggle",
      title: rightPane() === "terminal" ? "Hide terminal pane" : "Show terminal pane",
      group: "Session",
      palette: true,
      run: () => {
        dialog.clear();
        if (rightPane() === "terminal") {
          focusSession();
          void sessions.selectTerminal(props.sessionID, null).catch(toast.error);
          return;
        }
        void sessions.refresh(props.sessionID).then(async () => {
          const terminal = sessions.get(props.sessionID).terminals.at(-1);
          if (terminal) return sessions.selectTerminal(props.sessionID, terminal.id);
          await sessions.newTerminal(props.sessionID);
        }).catch(terminalError);
      }
    }, {
      id: "terminal.select",
      title: "Select terminal",
      group: "Session",
      palette: true,
      run: () => {
        dialog.clear();
        if (fullscreen()) panels.close();
        focusSession();
        showTerminals?.();
        void sessions.refresh(props.sessionID).catch(terminalError);
      }
    }, {
      id: "terminal.close",
      title: "Close terminal pane",
      group: "Session",
      palette: true,
      enabled: rightPane() === "terminal",
      run: () => {
        dialog.clear();
        focusSession();
        void sessions.selectTerminal(props.sessionID, null).catch(toast.error);
      }
    }, {
      id: "session.terminal",
      title: "New terminal",
      group: "Session",
      palette: true,
      slash: {
        name: "terminal"
      },
      run: async () => {
        dialog.clear();
        await sessions.newTerminal(props.sessionID).catch(terminalError);
      }
    }] : []]
  }));
  return (() => {
    var _el$ = createElement("box"), _el$2 = createElement("box");
    insertNode(_el$, _el$2);
    setProp(_el$, "flexGrow", 1);
    setProp(_el$, "minWidth", 0);
    setProp(_el$, "minHeight", 0);
    setProp(_el$, "flexDirection", "row");
    setProp(_el$, "position", "relative");
    setProp(_el$, "onMouseDragEnd", finishPaneResize);
    setProp(_el$, "onMouseUp", finishPaneResize);
    use((value) => sessionNode = value, _el$2);
    setProp(_el$2, "id", "session-pane");
    setProp(_el$2, "flexGrow", 1);
    setProp(_el$2, "flexBasis", 0);
    setProp(_el$2, "minWidth", 0);
    setProp(_el$2, "minHeight", 0);
    setProp(_el$2, "height", "100%");
    setProp(_el$2, "onSizeChange", function() {
      setSessionWidth(this.width);
    });
    insert(_el$2, createComponent2(InteractivityProvider, {
      get enabled() {
        return memo2(() => activePane() === "session")() && !fullscreen();
      },
      get children() {
        return createComponent2(Session, {
          scrollRef: (value) => sessionScroll = value,
          get verticalTabsWidth() {
            return props.verticalTabsWidth;
          },
          get promptMuted() {
            return activePane() !== "session";
          },
          get sidebarVisible() {
            return rightPane() === "sidebar";
          },
          onToggleSidebar: toggleSidebar,
          get terminals() {
            return sessions.available();
          },
          get visibleTerminalID() {
            return memo2(() => rightPane() === "terminal")() ? selectedTerminal()?.id : void 0;
          },
          onTerminalPicker: (show) => showTerminals = show,
          get width() {
            return sessionWidth();
          }
        });
      }
    }), null);
    insert(_el$2, createComponent2(Show, {
      get when() {
        return activePane() === "right";
      },
      get children() {
        var _el$3 = createElement("box");
        setProp(_el$3, "position", "absolute");
        setProp(_el$3, "left", 0);
        setProp(_el$3, "top", 0);
        setProp(_el$3, "width", "100%");
        setProp(_el$3, "height", "100%");
        setProp(_el$3, "zIndex", 1);
        setProp(_el$3, "onMouseScroll", (event) => {
          if (!sessionScroll || sessionScroll.isDestroyed) return;
          const viewport = sessionScroll.viewport;
          if (event.x < viewport.x || event.x >= viewport.x + viewport.width) return;
          if (event.y < viewport.y || event.y >= viewport.y + viewport.height) return;
          event.stopPropagation();
          sessionScroll.processMouseEvent(new MouseEvent2(sessionScroll, event));
        });
        setProp(_el$3, "onMouseUp", () => {
          if (paneResize.resizing() || resizeRelease) return;
          focusSession();
        });
        return _el$3;
      }
    }), null);
    insert(_el$, createComponent2(Show, {
      get when() {
        return rightPane() === "terminal" || rightPane() === "panel" || rightPane() === "sidebar" && wide();
      },
      get children() {
        var _el$4 = createElement("box");
        use((value) => rightNode = value, _el$4);
        setProp(_el$4, "flexShrink", 0);
        setProp(_el$4, "minWidth", 0);
        setProp(_el$4, "minHeight", 0);
        insert(_el$4, createComponent2(Show, {
          get when() {
            return rightPane() === "sidebar";
          },
          get fallback() {
            return createComponent2(Show, {
              keyed: true,
              get when() {
                return activePanel();
              },
              get fallback() {
                return createComponent2(Show, {
                  keyed: true,
                  get when() {
                    return selectedTerminal()?.id;
                  },
                  children: (ptyID) => createComponent2(TerminalPane, {
                    ptyID,
                    get resizing() {
                      return paneResize.resizing();
                    },
                    get autoFocus() {
                      return restoreTerminalFocus() || sessions.shouldFocus(ptyID);
                    },
                    onAutoFocus: () => {
                      sessions.clearFocus(ptyID);
                      setRestoreTerminalFocus(false);
                    },
                    onFocusRequest: (value) => focusTerminal = value,
                    onDisconnect: () => setRestoreTerminalFocus(true)
                  })
                });
              },
              children: (item) => createComponent2(PanelHost, {
                panel: item,
                get width() {
                  return memo2(() => !!fullscreen())() ? availableWidth() : paneResize.size();
                },
                get focused() {
                  return activePane() === "right";
                },
                onFocus: focusRightPane,
                onTarget: (node) => {
                  panelNode = node;
                  if (node) {
                    focusRightPane();
                    return;
                  }
                  setActivePane("session");
                }
              })
            });
          },
          get children() {
            return createComponent2(Sidebar, {
              get sessionID() {
                return props.sessionID;
              }
            });
          }
        }));
        effect((_$p) => setProp(_el$4, "width", fullscreen() ? availableWidth() : rightPane() === "sidebar" ? SESSION_SIDEBAR_WIDTH : paneResize.size(), _$p));
        return _el$4;
      }
    }), null);
    insert(_el$, createComponent2(Show, {
      get when() {
        return memo2(() => !!(!fullscreen() && (rightPane() === "terminal" || rightPane() === "panel")))() && availableWidth() >= 3;
      },
      get children() {
        return createComponent2(PaneResizeHandle, {
          resize: paneResize,
          get left() {
            return availableWidth() - paneResize.size() - 1;
          },
          highlight: "right"
        });
      }
    }), null);
    insert(_el$, createComponent2(Show, {
      get when() {
        return memo2(() => rightPane() === "sidebar")() && !wide();
      },
      get children() {
        var _el$5 = createElement("box");
        setProp(_el$5, "position", "absolute");
        setProp(_el$5, "top", 0);
        setProp(_el$5, "left", 0);
        setProp(_el$5, "right", 0);
        setProp(_el$5, "bottom", 0);
        setProp(_el$5, "alignItems", "flex-end");
        insert(_el$5, createComponent2(Sidebar, {
          get sessionID() {
            return props.sessionID;
          }
        }));
        effect((_$p) => setProp(_el$5, "backgroundColor", RGBA2.fromInts(0, 0, 0, 70), _$p));
        return _el$5;
      }
    }), null);
    effect((_p$) => {
      var _v$ = paneResize.onMouseDrag, _v$2 = fullscreen() ? "absolute" : "relative", _v$3 = !fullscreen(), _v$4 = fullscreen() ? Math.max(0, panels.width() - paneResize.size()) : void 0;
      _v$ !== _p$.e && (_p$.e = setProp(_el$, "onMouseDrag", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = setProp(_el$2, "position", _v$2, _p$.t));
      _v$3 !== _p$.a && (_p$.a = setProp(_el$2, "visible", _v$3, _p$.a));
      _v$4 !== _p$.o && (_p$.o = setProp(_el$2, "width", _v$4, _p$.o));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0,
      o: void 0
    });
    return _el$;
  })();
}
function within(node, root) {
  if (!root) return false;
  for (let current = node; current; current = current.parent) {
    if (current === root) return true;
  }
  return false;
}

export { SessionFrame };
