import { useRenderer, createComponent as createComponent2, memo as memo2, createElement, setProp, insert, effect, useTerminalDimensions, insertNode } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { Show, createEffect, batch, createContext, useContext, For, children, createSignal, onCleanup } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { Keymap } from '../context/keymap.mjs';
import { useTheme, ThemeContextProvider } from '../context/theme.mjs';
import { InputRenderable } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { createStore } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/store/dist/store.mjs';
import { useToast } from './toast.mjs';
import { useClipboard } from '../context/clipboard.mjs';
import { useConfig, useNewDesigns } from '../config/index.mjs';
import { copy, copyOnSelectRelease } from '../util/selection.mjs';
import { MouseButton2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';
import { RGBA2, TextAttributes2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

const DIALOG_INSET = 3;
const DIALOG_LIST_INSET = DIALOG_INSET + 1;
function dialogWidth(size) {
  if (size === "xlarge") return 116;
  if (size === "large") return 88;
  return 60;
}
function Dialog(props) {
  const dimensions = useTerminalDimensions();
  const theme = useTheme().surface("dialog");
  const renderer = useRenderer();
  let dismiss = false;
  return createComponent2(ThemeContextProvider, {
    context: "dialog",
    get children() {
      var _el$ = createElement("box"), _el$2 = createElement("box");
      insertNode(_el$, _el$2);
      setProp(_el$, "onMouseDown", () => {
        dismiss = !!renderer.getSelection();
      });
      setProp(_el$, "onMouseUp", () => {
        if (dismiss) {
          dismiss = false;
          return;
        }
        props.onClose?.();
      });
      setProp(_el$, "alignItems", "center");
      setProp(_el$, "position", "absolute");
      setProp(_el$, "zIndex", 3e3);
      setProp(_el$, "left", 0);
      setProp(_el$, "top", 0);
      setProp(_el$2, "onMouseUp", (e) => {
        if (renderer.getSelection()?.getSelectedText()) return;
        dismiss = false;
        e.stopPropagation();
      });
      setProp(_el$2, "paddingTop", 1);
      insert(_el$2, () => props.children);
      effect((_p$) => {
        var _v$ = dimensions().width, _v$2 = dimensions().height, _v$3 = props.centered ? "center" : void 0, _v$4 = props.centered ? 0 : dimensions().height / 4, _v$5 = RGBA2.fromInts(0, 0, 0, 150), _v$6 = dialogWidth(props.size ?? "medium"), _v$7 = dimensions().width - 2, _v$8 = theme.background.base;
        _v$ !== _p$.e && (_p$.e = setProp(_el$, "width", _v$, _p$.e));
        _v$2 !== _p$.t && (_p$.t = setProp(_el$, "height", _v$2, _p$.t));
        _v$3 !== _p$.a && (_p$.a = setProp(_el$, "justifyContent", _v$3, _p$.a));
        _v$4 !== _p$.o && (_p$.o = setProp(_el$, "paddingTop", _v$4, _p$.o));
        _v$5 !== _p$.i && (_p$.i = setProp(_el$, "backgroundColor", _v$5, _p$.i));
        _v$6 !== _p$.n && (_p$.n = setProp(_el$2, "width", _v$6, _p$.n));
        _v$7 !== _p$.s && (_p$.s = setProp(_el$2, "maxWidth", _v$7, _p$.s));
        _v$8 !== _p$.h && (_p$.h = setProp(_el$2, "backgroundColor", _v$8, _p$.h));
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
      return _el$;
    }
  });
}
function DialogHeader(props) {
  const dialog = useDialog();
  const theme = useTheme().surface("dialog");
  const newDesigns = useNewDesigns();
  const row = () => (() => {
    var _el$3 = createElement("box"), _el$4 = createElement("text");
    insertNode(_el$3, _el$4);
    setProp(_el$3, "flexDirection", "row");
    setProp(_el$3, "justifyContent", "space-between");
    insert(_el$3, () => props.titleView ?? (() => {
      var _el$5 = createElement("text");
      insert(_el$5, () => props.title);
      effect((_p$) => {
        var _v$1 = newDesigns() ? void 0 : TextAttributes2.BOLD, _v$10 = theme.text.base;
        _v$1 !== _p$.e && (_p$.e = setProp(_el$5, "attributes", _v$1, _p$.e));
        _v$10 !== _p$.t && (_p$.t = setProp(_el$5, "fg", _v$10, _p$.t));
        return _p$;
      }, {
        e: void 0,
        t: void 0
      });
      return _el$5;
    })(), _el$4);
    insert(_el$3, () => props.children, _el$4);
    setProp(_el$4, "flexShrink", 0);
    setProp(_el$4, "onMouseUp", () => (props.onClose ?? dialog.clear)());
    insert(_el$4, () => props.closeLabel ?? "esc");
    effect((_p$) => {
      var _v$9 = props.gap, _v$0 = theme.text.muted;
      _v$9 !== _p$.e && (_p$.e = setProp(_el$3, "gap", _v$9, _p$.e));
      _v$0 !== _p$.t && (_p$.t = setProp(_el$4, "fg", _v$0, _p$.t));
      return _p$;
    }, {
      e: void 0,
      t: void 0
    });
    return _el$3;
  })();
  return createComponent2(Show, {
    get when() {
      return memo2(() => !!newDesigns())() && props.description;
    },
    get fallback() {
      return row();
    },
    get children() {
      var _el$6 = createElement("box"), _el$7 = createElement("text");
      insertNode(_el$6, _el$7);
      insert(_el$6, row, _el$7);
      setProp(_el$7, "wrapMode", "word");
      insert(_el$7, () => props.description);
      effect((_$p) => setProp(_el$7, "fg", theme.text.muted, _$p));
      return _el$6;
    }
  });
}
function DialogLayout(props) {
  const inset = () => props.inset ?? DIALOG_INSET;
  const newDesigns = useNewDesigns();
  const footerGap = () => newDesigns() && props.footer && props.buttons === void 0 ? props.footerGap ?? 1 : 1;
  return (() => {
    var _el$8 = createElement("box"), _el$9 = createElement("box");
    insertNode(_el$8, _el$9);
    setProp(_el$8, "paddingBottom", 1);
    setProp(_el$8, "gap", 1);
    insert(_el$8, () => props.header, _el$9);
    insert(_el$9, () => props.children);
    insert(_el$8, createComponent2(Show, {
      get when() {
        return props.buttons === void 0;
      },
      get fallback() {
        return props.buttons;
      },
      get children() {
        return createComponent2(Show, {
          get when() {
            return newDesigns() || props.legacyFooter === void 0;
          },
          get fallback() {
            return props.legacyFooter;
          },
          get children() {
            return createComponent2(Show, {
              get when() {
                return props.footer;
              },
              children: (footer) => createComponent2(DialogFooter, {
                get actions() {
                  return footer().actions;
                },
                get inset() {
                  return footer().inset;
                },
                get children() {
                  return footer().children;
                }
              })
            });
          }
        });
      }
    }), null);
    effect((_p$) => {
      var _v$11 = props.id, _v$12 = inset(), _v$13 = inset(), _v$14 = props.grow ? 1 : void 0, _v$15 = Math.max(0, footerGap() - 1), _v$16 = Math.min(0, footerGap() - 1), _v$17 = props.grow ? 1 : void 0;
      _v$11 !== _p$.e && (_p$.e = setProp(_el$8, "id", _v$11, _p$.e));
      _v$12 !== _p$.t && (_p$.t = setProp(_el$8, "paddingLeft", _v$12, _p$.t));
      _v$13 !== _p$.a && (_p$.a = setProp(_el$8, "paddingRight", _v$13, _p$.a));
      _v$14 !== _p$.o && (_p$.o = setProp(_el$8, "flexGrow", _v$14, _p$.o));
      _v$15 !== _p$.i && (_p$.i = setProp(_el$9, "paddingBottom", _v$15, _p$.i));
      _v$16 !== _p$.n && (_p$.n = setProp(_el$9, "marginBottom", _v$16, _p$.n));
      _v$17 !== _p$.s && (_p$.s = setProp(_el$9, "flexGrow", _v$17, _p$.s));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0,
      o: void 0,
      i: void 0,
      n: void 0,
      s: void 0
    });
    return _el$8;
  })();
}
function DialogButtons(props) {
  const theme = useTheme().surface("dialog");
  const shortcuts = Keymap.useShortcuts();
  const hints = () => (props.hints ?? []).flatMap((action) => {
    if (action.key !== void 0 || action.command === void 0) return [action];
    const key = shortcuts.get(action.command);
    return key ? [{
      ...action,
      key
    }] : [];
  });
  return (() => {
    var _el$0 = createElement("box"), _el$10 = createElement("box");
    insertNode(_el$0, _el$10);
    setProp(_el$0, "flexDirection", "row");
    insert(_el$0, createComponent2(Show, {
      get when() {
        return hints().length > 0;
      },
      get children() {
        var _el$1 = createElement("box");
        setProp(_el$1, "flexDirection", "row");
        setProp(_el$1, "marginLeft", -1);
        insert(_el$1, createComponent2(For, {
          get each() {
            return hints();
          },
          children: (action) => createComponent2(DialogFooterItem, {
            action,
            variant: "secondary"
          })
        }));
        return _el$1;
      }
    }), _el$10);
    setProp(_el$10, "flexDirection", "row");
    insert(_el$10, createComponent2(For, {
      get each() {
        return props.buttons;
      },
      children: (button, index) => (() => {
        var _el$11 = createElement("box"), _el$12 = createElement("text");
        insertNode(_el$11, _el$12);
        setProp(_el$11, "paddingLeft", 1);
        setProp(_el$11, "paddingRight", 1);
        setProp(_el$11, "onMouseOver", () => props.onActive?.(index()));
        setProp(_el$11, "onMouseUp", () => button.run());
        insert(_el$12, () => button.label);
        effect((_p$) => {
          var _v$18 = props.active === index() ? theme.background.action.primary.focused : void 0, _v$19 = props.active === index() ? theme.text.action.primary.focused : theme.text.muted;
          _v$18 !== _p$.e && (_p$.e = setProp(_el$11, "backgroundColor", _v$18, _p$.e));
          _v$19 !== _p$.t && (_p$.t = setProp(_el$12, "fg", _v$19, _p$.t));
          return _p$;
        }, {
          e: void 0,
          t: void 0
        });
        return _el$11;
      })()
    }));
    effect((_$p) => setProp(_el$0, "justifyContent", hints().length > 0 ? "space-between" : "flex-end", _$p));
    return _el$0;
  })();
}
function DialogBleed(props) {
  return (() => {
    var _el$13 = createElement("box");
    setProp(_el$13, "marginLeft", -3);
    setProp(_el$13, "marginRight", -3);
    insert(_el$13, () => props.children);
    return _el$13;
  })();
}
function DialogFooter(props) {
  const dimensions = useTerminalDimensions();
  const shortcuts = Keymap.useShortcuts();
  const theme = useTheme().surface("dialog");
  const newDesigns = useNewDesigns();
  const narrow = () => dimensions().width < 60;
  const resolve = (actions = []) => actions.flatMap((action) => {
    if (action.key !== void 0 || action.command === void 0) return [action];
    const key = shortcuts.get(action.command);
    return key ? [{
      ...action,
      key
    }] : [];
  });
  const secondary = () => resolve(props.actions?.secondary);
  const primary = () => resolve(props.actions?.primary);
  const content = children(() => props.children);
  const band = () => newDesigns() && (secondary().length > 0 || primary().length > 0 || content.toArray().length > 0);
  const bandInset = () => DIALOG_INSET + (props.inset ?? 0) - 1;
  return (() => {
    var _el$14 = createElement("box"), _el$15 = createElement("box"), _el$16 = createElement("box");
    insertNode(_el$14, _el$15);
    insertNode(_el$14, _el$16);
    setProp(_el$14, "flexDirection", "row");
    setProp(_el$14, "justifyContent", "space-between");
    setProp(_el$14, "flexShrink", 0);
    insert(_el$15, content, null);
    insert(_el$15, createComponent2(For, {
      get each() {
        return secondary();
      },
      children: (action) => createComponent2(DialogFooterItem, {
        action,
        variant: "secondary"
      })
    }), null);
    setProp(_el$16, "flexDirection", "row");
    insert(_el$16, createComponent2(For, {
      get each() {
        return primary();
      },
      children: (action) => createComponent2(DialogFooterItem, {
        action,
        variant: "primary"
      })
    }));
    effect((_p$) => {
      var _v$20 = band() ? -DIALOG_INSET : void 0, _v$21 = band() ? -DIALOG_INSET : void 0, _v$22 = band() ? -1 : void 0, _v$23 = band() ? bandInset() : props.inset, _v$24 = band() ? bandInset() : props.inset, _v$25 = band() ? 1 : void 0, _v$26 = band() ? 1 : void 0, _v$27 = band() ? theme.background.raised.high : void 0, _v$28 = newDesigns() ? 2 : void 0, _v$29 = narrow() ? "column" : "row", _v$30 = narrow() || newDesigns() ? 0 : 2, _v$31 = newDesigns() && !narrow() ? 1 : void 0, _v$32 = newDesigns() ? "wrap" : void 0, _v$33 = newDesigns() ? 1 : void 0, _v$34 = newDesigns() ? 0 : void 0, _v$35 = newDesigns() ? 1 : 2, _v$36 = newDesigns() ? 0 : void 0;
      _v$20 !== _p$.e && (_p$.e = setProp(_el$14, "marginLeft", _v$20, _p$.e));
      _v$21 !== _p$.t && (_p$.t = setProp(_el$14, "marginRight", _v$21, _p$.t));
      _v$22 !== _p$.a && (_p$.a = setProp(_el$14, "marginBottom", _v$22, _p$.a));
      _v$23 !== _p$.o && (_p$.o = setProp(_el$14, "paddingLeft", _v$23, _p$.o));
      _v$24 !== _p$.i && (_p$.i = setProp(_el$14, "paddingRight", _v$24, _p$.i));
      _v$25 !== _p$.n && (_p$.n = setProp(_el$14, "paddingTop", _v$25, _p$.n));
      _v$26 !== _p$.s && (_p$.s = setProp(_el$14, "paddingBottom", _v$26, _p$.s));
      _v$27 !== _p$.h && (_p$.h = setProp(_el$14, "backgroundColor", _v$27, _p$.h));
      _v$28 !== _p$.r && (_p$.r = setProp(_el$14, "gap", _v$28, _p$.r));
      _v$29 !== _p$.d && (_p$.d = setProp(_el$15, "flexDirection", _v$29, _p$.d));
      _v$30 !== _p$.l && (_p$.l = setProp(_el$15, "gap", _v$30, _p$.l));
      _v$31 !== _p$.u && (_p$.u = setProp(_el$15, "columnGap", _v$31, _p$.u));
      _v$32 !== _p$.c && (_p$.c = setProp(_el$15, "flexWrap", _v$32, _p$.c));
      _v$33 !== _p$.w && (_p$.w = setProp(_el$15, "flexShrink", _v$33, _p$.w));
      _v$34 !== _p$.m && (_p$.m = setProp(_el$15, "minWidth", _v$34, _p$.m));
      _v$35 !== _p$.f && (_p$.f = setProp(_el$16, "gap", _v$35, _p$.f));
      _v$36 !== _p$.y && (_p$.y = setProp(_el$16, "flexShrink", _v$36, _p$.y));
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
    return _el$14;
  })();
}
function DialogFooterItem(props) {
  const theme = useTheme().surface("dialog");
  const newDesigns = useNewDesigns();
  const [hovered, setHovered] = createSignal(false);
  const trigger = () => {
    if (props.action.disabled) return;
    props.action.onTrigger?.();
  };
  const label = (key) => [(() => {
    var _el$17 = createElement("span");
    insert(_el$17, () => props.action.title);
    effect((_$p) => setProp(_el$17, "style", {
      fg: props.action.disabled ? theme.text.action.primary.disabled : props.action.color ?? theme.text.base
    }, _$p));
    return _el$17;
  })(), createComponent2(Show, {
    get when() {
      return props.action.key;
    },
    get children() {
      var _el$18 = createElement("span");
      insert(_el$18, () => " " + props.action.key);
      effect((_$p) => setProp(_el$18, "style", {
        fg: props.action.disabled ? theme.text.action.primary.disabled : props.action.color ?? key
      }, _$p));
      return _el$18;
    }
  })];
  return createComponent2(Show, {
    get when() {
      return newDesigns();
    },
    get fallback() {
      return (() => {
        var _el$21 = createElement("text");
        setProp(_el$21, "onMouseUp", trigger);
        insert(_el$21, () => label(theme.text.muted));
        return _el$21;
      })();
    },
    get children() {
      var _el$19 = createElement("box"), _el$20 = createElement("text");
      insertNode(_el$19, _el$20);
      setProp(_el$19, "paddingLeft", 1);
      setProp(_el$19, "paddingRight", 1);
      setProp(_el$19, "flexShrink", 0);
      setProp(_el$19, "onMouseOver", () => setHovered(true));
      setProp(_el$19, "onMouseOut", () => setHovered(false));
      setProp(_el$19, "onMouseUp", trigger);
      insert(_el$20, () => label(theme.text.muted));
      effect((_$p) => setProp(_el$19, "backgroundColor", hovered() && !props.action.disabled ? theme.background.action[props.variant].hovered : void 0, _$p));
      return _el$19;
    }
  });
}
function init() {
  const [store, setStore] = createStore({
    stack: [],
    size: "medium",
    centered: false
  });
  const renderer = useRenderer();
  const keymap = Keymap.use();
  createEffect(() => {
    if (store.stack.length === 0) return;
    const popMode = keymap.mode.push("modal");
    onCleanup(popMode);
  });
  let focus;
  function refocus() {
    setTimeout(() => {
      if (store.stack.length > 0) return;
      if (!focus) return;
      if (focus.isDestroyed) return;
      function find(item) {
        for (const child of item.getChildren()) {
          if (child === focus) return true;
          if (find(child)) return true;
        }
        return false;
      }
      const found = find(renderer.root);
      if (!found) return;
      focus.focus();
    }, 1);
  }
  Keymap.createLayer(() => ({
    mode: "modal",
    enabled: store.stack.length > 0,
    commands: [{
      bind: "escape",
      title: "Close dialog",
      group: "Dialog",
      run: () => {
        if (renderer.getSelection()) {
          renderer.clearSelection();
          return;
        }
        const current = store.stack.at(-1);
        current?.onClose?.();
        setStore("stack", store.stack.slice(0, -1));
        refocus();
      }
    }, {
      bind: "ctrl+c",
      title: "Close dialog",
      group: "Dialog",
      run: () => {
        if (renderer.getSelection()) {
          renderer.clearSelection();
          return;
        }
        const editor = renderer.currentFocusedEditor;
        if (editor?.plainText) {
          if (editor instanceof InputRenderable) editor.value = "";
          else editor.setText("");
          return;
        }
        const current = store.stack.at(-1);
        current?.onClose?.();
        setStore("stack", store.stack.slice(0, -1));
        refocus();
      }
    }]
  }));
  return {
    clear() {
      for (const item of store.stack) {
        if (item.onClose) item.onClose();
      }
      batch(() => {
        setStore("size", "medium");
        setStore("centered", false);
        setStore("stack", []);
      });
      refocus();
    },
    replace(input, onClose, options) {
      if (store.stack.length === 0) {
        focus = renderer.currentFocusedRenderable;
        focus?.blur();
      }
      for (const item of store.stack) {
        if (item.onClose) item.onClose();
      }
      batch(() => {
        setStore("size", options?.size ?? "medium");
        setStore("centered", false);
        setStore("stack", [{
          element: input,
          onClose,
          key: options?.key
        }]);
      });
    },
    get stack() {
      return store.stack;
    },
    get size() {
      return store.size;
    },
    get centered() {
      return store.centered;
    },
    get key() {
      return store.stack.at(-1)?.key;
    },
    setSize(size) {
      setStore("size", size);
    },
    setCentered(centered) {
      setStore("centered", centered);
    }
  };
}
const ctx = createContext();
function DialogProvider(props) {
  const value = init();
  const renderer = useRenderer();
  const toast = useToast();
  const clipboard = useClipboard();
  const config = useConfig();
  const copyOnSelectEnabled = () => (config.data.terminal?.copy ?? (process.platform === "win32" ? "manual" : "select")) === "select";
  return createComponent2(ctx.Provider, {
    value,
    get children() {
      return [memo2(() => props.children), (() => {
        var _el$22 = createElement("box");
        setProp(_el$22, "position", "absolute");
        setProp(_el$22, "zIndex", 3e3);
        setProp(_el$22, "onMouseDown", (evt) => {
          if (copyOnSelectEnabled()) return;
          if (evt.button !== MouseButton2.RIGHT) return;
          if (!copy(renderer, toast, clipboard)) return;
          evt.preventDefault();
          evt.stopPropagation();
        });
        insert(_el$22, createComponent2(Show, {
          get when() {
            return value.stack.length;
          },
          get children() {
            return createComponent2(Dialog, {
              onClose: () => value.clear(),
              get size() {
                return value.size;
              },
              get centered() {
                return value.centered;
              },
              get children() {
                return createComponent2(Show, {
                  get when() {
                    return value.stack.at(-1);
                  },
                  keyed: true,
                  children: (item) => item.element()
                });
              }
            });
          }
        }));
        effect((_$p) => setProp(_el$22, "onMouseUp", copyOnSelectEnabled() ? (event) => copyOnSelectRelease(event, renderer, toast, clipboard) : void 0, _$p));
        return _el$22;
      })()];
    }
  });
}
function useDialog() {
  const value = useContext(ctx);
  if (!value) {
    throw new Error("useDialog must be used within a DialogProvider");
  }
  return value;
}

export { DIALOG_INSET, DIALOG_LIST_INSET, Dialog, DialogBleed, DialogButtons, DialogFooter, DialogHeader, DialogLayout, DialogProvider, dialogWidth, useDialog };
