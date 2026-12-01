import { useRenderer, useTerminalDimensions, createComponent as createComponent2, createElement, use, setProp, insert, memo as memo2, effect, insertNode, createTextNode } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { Keymap } from '../context/keymap.mjs';
import { useTheme } from '../context/theme.mjs';
import { a as i } from '../../../../node_modules/.bun/remeda@2.26.0/node_modules/remeda/dist/chunk-HVPVHFDT.mjs';
import { a as k } from '../../../../node_modules/.bun/remeda@2.26.0/node_modules/remeda/dist/chunk-HGKLN5KY.mjs';
import { a as u } from '../../../../node_modules/.bun/remeda@2.26.0/node_modules/remeda/dist/chunk-FRNNS7AX.mjs';
import { a as t } from '../../../../node_modules/.bun/remeda@2.26.0/node_modules/remeda/dist/chunk-VVM5DH6Z.mjs';
import { a as m } from '../../../../node_modules/.bun/remeda@2.26.0/node_modules/remeda/dist/chunk-7U7TOHLV.mjs';
import { a as C } from '../../../../node_modules/.bun/remeda@2.26.0/node_modules/remeda/dist/chunk-3GOCSNFN.mjs';
import { createMemo, createEffect, on, onCleanup, onMount, Show, For, batch } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { createStore } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/store/dist/store.mjs';
import { f as fuzzysortExports } from '../../../../_virtual/fuzzysort.mjs';
import { useDialog, DialogLayout, DialogBleed, DIALOG_LIST_INSET, DialogFooter, DIALOG_INSET, DialogHeader, dialogWidth } from './dialog.mjs';
import { truncateMiddle, truncateLeft, truncate } from '../util/locale.mjs';
import { getScrollAcceleration } from '../util/scroll.mjs';
import { useConfig, useCursorStyle, useNewDesigns } from '../config/index.mjs';
import { reconcileSelection, moveSelection } from './select-controller.mjs';
import { CliRenderEvents2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';
import { TextAttributes2, RGBA2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function dialogSelectContentWidth(dialogWidth2) {
  return dialogWidth2 - DIALOG_LIST_INSET * 2 - 4;
}
function DialogSelect(props) {
  const dialog = useDialog();
  const theme = useTheme().surface("dialog");
  const config = useConfig().data;
  const cursorStyle = useCursorStyle();
  const newDesigns = useNewDesigns();
  const scrollAcceleration = createMemo(() => getScrollAcceleration(config));
  const renderer = useRenderer();
  const [store, setStore] = createStore({
    selected: 0,
    filter: ""
  });
  let selection;
  let resetSelection = false;
  let pendingScroll;
  function scrollAfterLayout(center, value) {
    if (pendingScroll) renderer.off(CliRenderEvents2.FRAME, pendingScroll);
    pendingScroll = () => {
      pendingScroll = void 0;
      if (!k(selected()?.value, value)) return;
      scrollToSelection(center);
    };
    renderer.once(CliRenderEvents2.FRAME, pendingScroll);
    renderer.requestRender();
  }
  createEffect(on([() => props.focusTarget ?? props.current, () => props.focusTarget === void 0 ? void 0 : flat()], ([current]) => {
    if (props.search || props.focusCurrent === false) return;
    if (props.focusTarget !== void 0 && (props.preserveSelection || store.filter.length > 0)) return;
    if (current !== void 0) {
      const currentIndex = flat().findIndex((opt) => k(opt.value, current));
      if (currentIndex >= 0) {
        setStore("selected", currentIndex);
        selection = flat()[currentIndex];
        scrollAfterLayout(true, current);
      }
    }
  }));
  let input;
  const actions = createMemo(() => props.actions ?? []);
  const shownActions = createMemo(() => actions().filter((item) => !item.hidden));
  const shortcuts = Keymap.useShortcuts();
  const actionLabels = createMemo(() => {
    const labels = /* @__PURE__ */ new Map();
    for (const action of shownActions()) {
      const label = shortcuts.all(action.command);
      if (label) labels.set(action.command, label);
    }
    return labels;
  });
  const visibleActions = createMemo(() => [...shownActions().map((item) => ({
    ...item,
    label: actionLabels().get(item.command) ?? ""
  })).filter((item) => item.label), ...props.footerHints ?? []]);
  const filtered = createMemo(() => {
    if (props.search) return props.search(store.filter).filter((x) => x.disabled !== true);
    if (props.skipFilter || props.renderFilter === false) return props.options.filter((x) => x.disabled !== true);
    const needle = store.filter.toLowerCase();
    const options = C(props.options, m((x) => x.disabled !== true));
    if (!needle) return options;
    const result = fuzzysortExports.go(needle, options, {
      keys: ["title", "category", "searchText"],
      scoreFn: (r) => r[0].score * 2 + r[1].score + r[2].score,
      threshold: props.filterThreshold
    }).map((x) => x.obj);
    return result;
  });
  const flatten = createMemo(() => props.search !== void 0 || props.flat && store.filter.length > 0);
  const grouped = createMemo(() => {
    if (flatten()) return filtered().length ? [["", filtered()]] : [];
    const result = C(
      filtered(),
      i((x) => x.category ?? ""),
      // mapValues((x) => x.sort((a, b) => a.title.localeCompare(b.title))),
      t()
    );
    return result;
  });
  const headers = /* @__PURE__ */ new Map();
  const listed = createMemo(() => grouped().flatMap(([category, options]) => {
    if (!category) return options;
    const header = headers.get(category) ?? {
      header: category
    };
    headers.set(category, header);
    return [header, ...options];
  }));
  const flat = createMemo(() => {
    return C(grouped(), u(([_, options]) => options));
  });
  const rows = createMemo(() => {
    const headers2 = grouped().reduce((acc, [category], i) => {
      if (!category) return acc;
      return acc + (i > 0 ? 2 : 1);
    }, 0);
    return flat().reduce((acc, option) => acc + 1 + (option.details?.length ?? 0), headers2);
  });
  const dimensions = useTerminalDimensions();
  const limit = createMemo(() => Math.floor(dimensions().height / 2) - 6);
  const detailsWidth = createMemo(() => dialogSelectContentWidth(Math.min(dialogWidth(dialog.size), dimensions().width)));
  const height = createMemo(() => Math.min(rows(), limit()));
  const selected = createMemo(() => flat()[store.selected]);
  const detailView = () => {
    const detail = selected()?.detail;
    return typeof detail === "function" ? detail : void 0;
  };
  const detailText = () => {
    const detail = selected()?.detail;
    return typeof detail === "string" ? detail : void 0;
  };
  createEffect(on(() => props.options, () => {
    if (props.search) return;
    if (!props.preserveSelection && ((props.focusTarget ?? props.current) === void 0 || props.focusCurrent === false)) {
      const count = flat().length;
      if (count === 0) return;
      const next2 = reconcileSelection(store.selected, count);
      if (next2 !== store.selected) setStore("selected", next2);
      return;
    }
    if (resetSelection && store.filter.length > 0) {
      const option = flat()[0];
      if (!option) return;
      setStore("selected", 0);
      selection = option;
      return;
    }
    if (!selection) {
      if (props.focusCurrent !== false && (props.focusTarget ?? props.current) !== void 0) {
        const index2 = flat().findIndex((option2) => k(option2.value, props.focusTarget ?? props.current));
        if (index2 >= 0) {
          setStore("selected", index2);
          selection = flat()[index2];
          return;
        }
      }
      const option = selected();
      if (!option) return;
      selection = option;
      return;
    }
    const previous = selection;
    const index = flat().findIndex((option) => k(option.value, previous.value));
    if (index >= 0) {
      const option = flat()[index];
      const moved = index !== store.selected || option.category !== previous.category;
      setStore("selected", index);
      selection = option;
      if (!moved) return;
      if (!props.preserveSelection && ((props.focusTarget ?? props.current) === void 0 || props.focusCurrent === false || store.filter.length > 0)) return;
      scrollAfterLayout(false, option.value);
      return;
    }
    const next = reconcileSelection(store.selected, flat().length);
    if (flat().length === 0) return;
    setStore("selected", next);
    selection = flat()[next];
  }));
  createEffect(on([flat, () => store.filter, () => props.focusCurrent === false ? void 0 : props.focusTarget ?? props.current], ([options, query, current], previous) => {
    if (!props.search) return;
    const queryChanged = previous !== void 0 && query !== previous[1];
    const currentChanged = current !== void 0 && (previous === void 0 || !k(current, previous[2]));
    selection = intent();
    const intended = selection;
    const index = intended ? options.findIndex((option2) => k(option2.value, intended.value)) : -1;
    const next = index >= 0 ? index : reconcileSelection(store.selected, options.length);
    const option = options[next];
    if (!option) return;
    setStore("selected", next);
    selection = option;
    scrollAfterLayout(queryChanged || currentChanged, option.value);
    function intent() {
      if (queryChanged && query) return options[0];
      if ((queryChanged || currentChanged) && current !== void 0) return {
        value: current
      };
      if (queryChanged) return options[reconcileSelection(store.selected, options.length)];
      return selection;
    }
  }));
  onCleanup(() => {
    if (!pendingScroll) return;
    renderer.off(CliRenderEvents2.FRAME, pendingScroll);
    pendingScroll = void 0;
  });
  createEffect(on([() => store.filter, () => props.focusTarget ?? props.current], ([filter2, current]) => {
    if (props.search) return;
    if (filter2.length > 0) resetSelection = true;
    if (filter2.length > 0) {
      const option = flat()[0];
      if (!option) return;
      moveTo(0, true, false);
      scrollAfterLayout(true, option.value);
      return;
    }
    if (current === void 0 || props.focusCurrent === false) return;
    const currentIndex = flat().findIndex((opt) => k(opt.value, current));
    if (currentIndex < 0) return;
    moveTo(currentIndex, true);
    scrollAfterLayout(true, current);
  }));
  function move(direction) {
    if (props.locked) return;
    if (flat().length === 0) return;
    moveTo(moveSelection(store.selected, {
      count: flat().length,
      delta: direction,
      policy: "wrap"
    }), true);
  }
  function moveSection(direction) {
    if (props.locked) return;
    const sections = grouped().filter(([_, options]) => options.length > 0);
    if (sections.length === 0) return;
    const current = sections.findIndex(([category]) => category === selected()?.category);
    const section = sections[(current + direction + sections.length) % sections.length];
    moveTo(flat().indexOf(section[1][0]), true);
  }
  function moveTo(next, center = false, preserve = true) {
    setStore("selected", next);
    const option = selected();
    if (option) {
      selection = option;
      resetSelection = !preserve;
    }
    const groups = grouped();
    if (option) props.onMove?.(option);
    if (groups !== grouped()) {
      const current = selected();
      if (current) scrollAfterLayout(center, current.value);
      return;
    }
    scrollToSelection(center);
  }
  function scrollToSelection(center) {
    if (!scroll) return;
    let remaining = store.selected;
    let index = 0;
    for (const [category, options] of grouped()) {
      if (category) index++;
      if (remaining < options.length) {
        index += remaining;
        break;
      }
      index += options.length;
      remaining -= options.length;
    }
    const target = scroll.getChildren()[index];
    if (!target) return;
    const y = target.y - scroll.y;
    if (center) {
      const centerOffset = Math.floor(scroll.height / 2);
      scroll.scrollBy(y - centerOffset);
    } else {
      if (y >= scroll.height) {
        scroll.scrollBy(y - scroll.height + 1);
      }
      if (y < 0) {
        scroll.scrollBy(y);
        if (k(flat()[0].value, selected()?.value)) {
          scroll.scrollTo(0);
        }
      }
    }
  }
  function submit() {
    if (props.locked) return;
    const option = selected();
    if (!option) return;
    option.onSelect?.(dialog);
    props.onSelect?.(option);
  }
  Keymap.createLayer(() => {
    const visible = shownActions();
    return {
      mode: "modal",
      commands: [{
        id: "dialog.select.prev",
        title: "Previous item",
        group: "Dialog",
        run() {
          move(-1);
        }
      }, {
        id: "dialog.select.next",
        title: "Next item",
        group: "Dialog",
        run() {
          move(1);
        }
      }, {
        id: "dialog.select.page_up",
        title: "Page up",
        group: "Dialog",
        run() {
          move(-10);
        }
      }, {
        id: "dialog.select.page_down",
        title: "Page down",
        group: "Dialog",
        run() {
          move(10);
        }
      }, {
        id: "dialog.select.home",
        title: "First item",
        group: "Dialog",
        run() {
          if (props.locked) return;
          moveTo(0);
        }
      }, {
        id: "dialog.select.end",
        title: "Last item",
        group: "Dialog",
        run() {
          if (props.locked) return;
          moveTo(flat().length - 1);
        }
      }, {
        id: "dialog.select.submit",
        title: "Select item",
        group: "Dialog",
        run: submit
      }, ...visible.map((item) => ({
        id: item.command,
        // Resolved without a selection so moving through the list does not rebuild the layer.
        title: typeof item.title === "function" ? item.title(void 0) : item.title,
        group: "Dialog",
        bind: item.bind,
        run: () => trigger(item)
      })), ...props.bindings ?? [], ...props.onCancel ? [{
        bind: "escape",
        title: "Back",
        group: "Dialog",
        run: () => {
          if (renderer.getSelection()) {
            renderer.clearSelection();
            return;
          }
          props.onCancel?.();
        }
      }] : [], ...props.sectionNavigation ? [{
        bind: "alt+up",
        title: "Previous section",
        group: "Dialog",
        run: () => moveSection(-1)
      }, {
        bind: "alt+down",
        title: "Next section",
        group: "Dialog",
        run: () => moveSection(1)
      }] : []]
    };
  });
  let scroll;
  const ref = {
    get filter() {
      return store.filter;
    },
    get filtered() {
      return filtered();
    },
    get selected() {
      return selected();
    },
    setFilter(value) {
      if (input) {
        input.value = value;
        return;
      }
      if (value === store.filter) return;
      batch(() => {
        setStore("filter", value);
        props.onFilter?.(value);
      });
    },
    moveTo(value) {
      const index = flat().findIndex((option) => k(option.value, value));
      if (index >= 0) moveTo(index, true);
    }
  };
  onMount(() => props.ref?.(ref));
  const footerActions = createMemo(() => visibleActions().map((item) => {
    if (!isActionItem(item)) return {
      side: item.side,
      group: item.group ?? "secondary",
      action: {
        title: item.title,
        key: item.label
      }
    };
    return {
      side: item.side,
      group: item.group ?? (item.selection === "none" ? "secondary" : "primary"),
      action: {
        title: actionTitle(item),
        key: item.label,
        disabled: isActionDisabled(item),
        onTrigger: () => trigger(item)
      }
    };
  }));
  const footerGroup = (match) => footerActions().filter(match).map((item) => item.action);
  function trigger(item) {
    if (props.locked || !item || isActionDisabled(item)) return;
    if (item.selection === "none") {
      item.onTrigger();
      return;
    }
    const option = selected();
    if (!option) return;
    item.onTrigger(option);
  }
  function actionTitle(item) {
    return typeof item.title === "function" ? item.title(selected()) : item.title;
  }
  function isActionItem(item) {
    return "onTrigger" in item;
  }
  function isActionDisabled(item) {
    const option = selected();
    if (item.selection !== "none" && !option) return true;
    return typeof item.disabled === "function" ? item.disabled(option) : item.disabled;
  }
  const searchInTitle = () => newDesigns() && props.searchInTitle === true && props.renderFilter !== false;
  const searchCursorColor = () => newDesigns() ? theme.text.base : theme.text.formfield.focused;
  const searchInput = () => (() => {
    var _el$ = createElement("input");
    use((r) => {
      input = r;
      input.traits = {
        status: "FILTER"
      };
      setTimeout(() => {
        if (!input) return;
        if (r.isDestroyed) return;
        r.focus();
      }, 1);
    }, _el$);
    setProp(_el$, "flexGrow", 1);
    setProp(_el$, "onInput", (e) => {
      if (props.locked) return;
      batch(() => {
        setStore("filter", e);
        props.onFilter?.(e);
      });
    });
    effect((_p$) => {
      var _v$ = theme.background.formfield.focused, _v$2 = searchCursorColor(), _v$3 = cursorStyle(), _v$4 = newDesigns() ? theme.text.formfield.base : theme.text.formfield.focused, _v$5 = (searchInTitle() ? props.titlePlaceholder : void 0) ?? props.placeholder ?? "Search", _v$6 = theme.text.muted;
      _v$ !== _p$.e && (_p$.e = setProp(_el$, "focusedBackgroundColor", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = setProp(_el$, "cursorColor", _v$2, _p$.t));
      _v$3 !== _p$.a && (_p$.a = setProp(_el$, "cursorStyle", _v$3, _p$.a));
      _v$4 !== _p$.o && (_p$.o = setProp(_el$, "focusedTextColor", _v$4, _p$.o));
      _v$5 !== _p$.i && (_p$.i = setProp(_el$, "placeholder", _v$5, _p$.i));
      _v$6 !== _p$.n && (_p$.n = setProp(_el$, "placeholderColor", _v$6, _p$.n));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0,
      o: void 0,
      i: void 0,
      n: void 0
    });
    return _el$;
  })();
  return createComponent2(DialogLayout, {
    get footerGap() {
      return props.footerGap;
    },
    get grow() {
      return props.grow;
    },
    get header() {
      return (
        // Rows reserve a gutter, so the header and footer line up with the list's inset rather than the layout's.
        (() => {
          var _el$4 = createElement("box");
          setProp(_el$4, "paddingLeft", DIALOG_LIST_INSET - DIALOG_INSET);
          setProp(_el$4, "paddingRight", DIALOG_LIST_INSET - DIALOG_INSET);
          insert(_el$4, createComponent2(Show, {
            get when() {
              return searchInTitle();
            },
            get fallback() {
              return [createComponent2(DialogHeader, {
                get title() {
                  return props.title;
                },
                get titleView() {
                  return props.titleView;
                },
                get description() {
                  return props.description;
                },
                get onClose() {
                  return props.onCancel;
                }
              }), createComponent2(Show, {
                get when() {
                  return props.renderFilter !== false;
                },
                get children() {
                  var _el$5 = createElement("box");
                  setProp(_el$5, "paddingTop", 1);
                  insert(_el$5, searchInput);
                  return _el$5;
                }
              })];
            },
            get children() {
              return createComponent2(DialogHeader, {
                get titleView() {
                  return searchInput();
                },
                gap: 2,
                get onClose() {
                  return props.onCancel;
                }
              });
            }
          }));
          return _el$4;
        })()
      );
    },
    get footer() {
      return memo2(() => !!(props.footer || visibleActions().length > 0))() ? {
        inset: DIALOG_LIST_INSET - DIALOG_INSET,
        actions: {
          secondary: footerGroup((item) => item.group === "secondary"),
          primary: footerGroup((item) => item.group === "primary")
        },
        get children() {
          return props.footer;
        }
      } : void 0;
    },
    get legacyFooter() {
      return createComponent2(Show, {
        get when() {
          return props.footer || visibleActions().length;
        },
        get fallback() {
          return (() => {
            var _el$6 = createElement("box");
            setProp(_el$6, "flexShrink", 0);
            return _el$6;
          })();
        },
        get children() {
          return createComponent2(DialogFooter, {
            inset: DIALOG_LIST_INSET - DIALOG_INSET,
            get actions() {
              return {
                secondary: footerGroup((item) => item.side !== "right"),
                primary: footerGroup((item) => item.side === "right")
              };
            },
            get children() {
              return props.footer;
            }
          });
        }
      });
    },
    get children() {
      return createComponent2(DialogBleed, {
        get children() {
          return createComponent2(Show, {
            get when() {
              return grouped().length > 0;
            },
            get fallback() {
              return createComponent2(Show, {
                get when() {
                  return memo2(() => props.renderFilter !== false)() && store.filter.length > 0;
                },
                get fallback() {
                  return props.emptyView ?? (() => {
                    var _el$7 = createElement("box"), _el$8 = createElement("text");
                    insertNode(_el$7, _el$8);
                    setProp(_el$7, "paddingLeft", DIALOG_LIST_INSET);
                    setProp(_el$7, "paddingRight", DIALOG_LIST_INSET);
                    insertNode(_el$8, createTextNode(`No items available`));
                    effect((_$p) => setProp(_el$8, "fg", theme.text.muted, _$p));
                    return _el$7;
                  })();
                },
                get children() {
                  return props.noMatchView ?? (() => {
                    var _el$0 = createElement("box"), _el$1 = createElement("text");
                    insertNode(_el$0, _el$1);
                    setProp(_el$0, "paddingLeft", DIALOG_LIST_INSET);
                    setProp(_el$0, "paddingRight", DIALOG_LIST_INSET);
                    insertNode(_el$1, createTextNode(`No results found`));
                    effect((_$p) => setProp(_el$1, "fg", theme.text.muted, _$p));
                    return _el$0;
                  })();
                }
              });
            },
            get children() {
              return [(() => {
                var _el$2 = createElement("scrollbox");
                use((r) => {
                  scroll = r;
                }, _el$2);
                setProp(_el$2, "scrollbarOptions", {
                  visible: false
                });
                insert(_el$2, createComponent2(For, {
                  get each() {
                    return listed();
                  },
                  children: (entry) => {
                    if ("header" in entry) return createComponent2(DialogSelectCategory, {
                      get title() {
                        return entry.header;
                      },
                      get first() {
                        return listed()[0] === entry;
                      }
                    });
                    const option = entry;
                    const active = createMemo(() => !props.locked && k(option.value, selected()?.value));
                    const current = createMemo(() => k(option.value, props.current));
                    return (() => {
                      var _el$11 = createElement("box");
                      setProp(_el$11, "flexDirection", "column");
                      setProp(_el$11, "position", "relative");
                      setProp(_el$11, "onMouseMove", () => {
                        if (props.locked) return;
                        const index = flat().findIndex((x) => k(x.value, option.value));
                        if (index === -1 || index === store.selected) return;
                        moveTo(index);
                      });
                      setProp(_el$11, "onMouseUp", () => {
                        if (props.locked) return;
                        option.onSelect?.(dialog);
                        props.onSelect?.(option);
                      });
                      setProp(_el$11, "onMouseDown", () => {
                        if (props.locked) return;
                        const index = flat().findIndex((x) => k(x.value, option.value));
                        if (index === -1) return;
                        moveTo(index);
                      });
                      insert(_el$11, createComponent2(DialogSelectRow, {
                        get title() {
                          return option.title;
                        },
                        get titleView() {
                          return option.titleView;
                        },
                        get footer() {
                          return memo2(() => !!flatten())() ? option.searchFooter ?? option.category ?? option.footer : option.footer;
                        },
                        get footerColor() {
                          return option.footerColor;
                        },
                        get footerOverhang() {
                          return option.footerOverhang;
                        },
                        get titleWidth() {
                          return option.titleWidth;
                        },
                        get truncateTitle() {
                          return option.truncateTitle;
                        },
                        get description() {
                          return memo2(() => !!flatten())() ? option.searchDescription || option.description || void 0 : memo2(() => option.description !== (option.category ?? ""))() ? option.description : void 0;
                        },
                        get active() {
                          return active();
                        },
                        get current() {
                          return current();
                        },
                        get activeBackground() {
                          return option.bg;
                        },
                        get activeColor() {
                          return option.fg;
                        },
                        get gutter() {
                          return option.gutter;
                        },
                        get margin() {
                          return option.margin;
                        }
                      }), null);
                      insert(_el$11, createComponent2(DialogSelectDetails, {
                        get details() {
                          return option.details;
                        },
                        get width() {
                          return detailsWidth();
                        }
                      }), null);
                      return _el$11;
                    })();
                  }
                }));
                effect((_p$) => {
                  var _v$7 = newDesigns() ? 0 : 1, _v$8 = newDesigns() ? 0 : 1, _v$9 = scrollAcceleration(), _v$0 = height();
                  _v$7 !== _p$.e && (_p$.e = setProp(_el$2, "paddingLeft", _v$7, _p$.e));
                  _v$8 !== _p$.t && (_p$.t = setProp(_el$2, "paddingRight", _v$8, _p$.t));
                  _v$9 !== _p$.a && (_p$.a = setProp(_el$2, "scrollAcceleration", _v$9, _p$.a));
                  _v$0 !== _p$.o && (_p$.o = setProp(_el$2, "maxHeight", _v$0, _p$.o));
                  return _p$;
                }, {
                  e: void 0,
                  t: void 0,
                  a: void 0,
                  o: void 0
                });
                return _el$2;
              })(), createComponent2(Show, {
                get when() {
                  return memo2(() => !!newDesigns())() && flat().some((option) => option.detail !== void 0);
                },
                get children() {
                  var _el$3 = createElement("box");
                  setProp(_el$3, "paddingTop", 1);
                  setProp(_el$3, "paddingLeft", DIALOG_LIST_INSET);
                  setProp(_el$3, "paddingRight", DIALOG_LIST_INSET);
                  setProp(_el$3, "flexShrink", 0);
                  insert(_el$3, createComponent2(Show, {
                    get when() {
                      return detailView();
                    },
                    keyed: true,
                    get fallback() {
                      return (() => {
                        var _el$12 = createElement("text");
                        setProp(_el$12, "wrapMode", "word");
                        insert(_el$12, () => detailText() || " ");
                        effect((_$p) => setProp(_el$12, "fg", theme.surface("dialog.footer").text.muted, _$p));
                        return _el$12;
                      })();
                    },
                    children: (render) => render()
                  }));
                  return _el$3;
                }
              })];
            }
          });
        }
      });
    }
  });
}
function DialogSelectChoice(props) {
  const theme = useTheme().surface("dialog");
  const text = () => {
    if (!props.active) return `  ${props.value}  `;
    return props.open ? `  ${props.value} ↵` : `‹ ${props.value} ›`;
  };
  return (() => {
    var _el$13 = createElement("span");
    insert(_el$13, text);
    effect((_$p) => setProp(_el$13, "style", {
      fg: props.active ? theme.text.action.primary.focused : theme.text.muted
    }, _$p));
    return _el$13;
  })();
}
function DialogSelectCategory(props) {
  const theme = useTheme().surface("dialog");
  const newDesigns = useNewDesigns();
  return (() => {
    var _el$14 = createElement("box"), _el$15 = createElement("text");
    insertNode(_el$14, _el$15);
    insert(_el$15, () => props.title);
    effect((_p$) => {
      var _v$1 = props.first ? 0 : 1, _v$10 = DIALOG_LIST_INSET - (newDesigns() ? 0 : 1), _v$11 = newDesigns() ? theme.text.muted : theme.hue.accent[200], _v$12 = TextAttributes2.BOLD;
      _v$1 !== _p$.e && (_p$.e = setProp(_el$14, "paddingTop", _v$1, _p$.e));
      _v$10 !== _p$.t && (_p$.t = setProp(_el$14, "paddingLeft", _v$10, _p$.t));
      _v$11 !== _p$.a && (_p$.a = setProp(_el$15, "fg", _v$11, _p$.a));
      _v$12 !== _p$.o && (_p$.o = setProp(_el$15, "attributes", _v$12, _p$.o));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0,
      o: void 0
    });
    return _el$14;
  })();
}
function DialogSelectRow(props) {
  const theme = useTheme().surface("dialog");
  const newDesigns = useNewDesigns();
  const text = createMemo(() => {
    if (props.active) return props.activeColor ?? theme.text.action.primary.focused;
    if (props.current && !newDesigns()) return theme.text.formfield.selected;
    return theme.text.base;
  });
  const secondary = () => {
    if (!newDesigns()) return props.active ? text() : theme.text.muted;
    return props.active ? theme.text.action.secondary.focused : theme.text.muted;
  };
  const row = () => (
    // A marker or gutter takes its cell plus the row gap out of the left padding,
    // so titles line up with unmarked rows: scroll pad (1) + marker (1) + gap (1).
    (() => {
      var _el$16 = createElement("box"), _el$20 = createElement("text");
      insertNode(_el$16, _el$20);
      setProp(_el$16, "flexDirection", "row");
      setProp(_el$16, "gap", 1);
      insert(_el$16, createComponent2(Show, {
        get when() {
          return memo2(() => !!!props.current)() && props.margin;
        },
        get children() {
          var _el$17 = createElement("box");
          setProp(_el$17, "position", "absolute");
          setProp(_el$17, "left", DIALOG_LIST_INSET - 3);
          setProp(_el$17, "flexShrink", 0);
          insert(_el$17, () => props.margin);
          return _el$17;
        }
      }), _el$20);
      insert(_el$16, createComponent2(Show, {
        get when() {
          return memo2(() => !!props.current)() && !props.gutter;
        },
        get children() {
          var _el$18 = createElement("text");
          setProp(_el$18, "flexShrink", 0);
          insert(_el$18, () => newDesigns() ? "▪" : "●");
          effect((_$p) => setProp(_el$18, "fg", newDesigns() ? theme.text.formfield.selected : text(), _$p));
          return _el$18;
        }
      }), _el$20);
      insert(_el$16, createComponent2(Show, {
        get when() {
          return props.gutter;
        },
        get children() {
          var _el$19 = createElement("box");
          setProp(_el$19, "flexShrink", 0);
          insert(_el$19, () => props.gutter?.(props.current && !props.active ? theme.text.formfield.selected : text()));
          return _el$19;
        }
      }), _el$20);
      setProp(_el$20, "flexGrow", 1);
      setProp(_el$20, "overflow", "hidden");
      setProp(_el$20, "wrapMode", "none");
      insert(_el$20, () => props.titleView ?? (props.truncateTitle === false ? props.title : props.truncateTitle === "left" ? truncateLeft(props.title, props.titleWidth ?? 61) : truncate(props.title, props.titleWidth ?? 61)), null);
      insert(_el$20, createComponent2(Show, {
        get when() {
          return props.description;
        },
        get children() {
          var _el$21 = createElement("span");
          insert(_el$21, () => " " + props.description);
          effect((_$p) => setProp(_el$21, "style", {
            fg: secondary()
          }, _$p));
          return _el$21;
        }
      }), null);
      insert(_el$16, createComponent2(Show, {
        get when() {
          return props.footer;
        },
        get children() {
          var _el$22 = createElement("box"), _el$23 = createElement("text");
          insertNode(_el$22, _el$23);
          setProp(_el$22, "flexShrink", 0);
          insert(_el$23, () => props.footer);
          effect((_p$) => {
            var _v$13 = props.footerOverhang ? -props.footerOverhang : void 0, _v$14 = props.active || !props.footerColor ? secondary() : props.footerColor;
            _v$13 !== _p$.e && (_p$.e = setProp(_el$22, "marginRight", _v$13, _p$.e));
            _v$14 !== _p$.t && (_p$.t = setProp(_el$23, "fg", _v$14, _p$.t));
            return _p$;
          }, {
            e: void 0,
            t: void 0
          });
          return _el$22;
        }
      }), null);
      effect((_p$) => {
        var _v$15 = newDesigns() ? 1 : void 0, _v$16 = props.current || props.gutter ? DIALOG_LIST_INSET - 3 : DIALOG_LIST_INSET - 1, _v$17 = DIALOG_LIST_INSET - (newDesigns() ? 0 : 1), _v$18 = props.active ? props.activeBackground ?? theme.background.action.primary.focused : RGBA2.fromInts(0, 0, 0, 0), _v$19 = text(), _v$20 = props.active && !newDesigns() ? TextAttributes2.BOLD : void 0;
        _v$15 !== _p$.e && (_p$.e = setProp(_el$16, "flexGrow", _v$15, _p$.e));
        _v$16 !== _p$.t && (_p$.t = setProp(_el$16, "paddingLeft", _v$16, _p$.t));
        _v$17 !== _p$.a && (_p$.a = setProp(_el$16, "paddingRight", _v$17, _p$.a));
        _v$18 !== _p$.o && (_p$.o = setProp(_el$16, "backgroundColor", _v$18, _p$.o));
        _v$19 !== _p$.i && (_p$.i = setProp(_el$20, "fg", _v$19, _p$.i));
        _v$20 !== _p$.n && (_p$.n = setProp(_el$20, "attributes", _v$20, _p$.n));
        return _p$;
      }, {
        e: void 0,
        t: void 0,
        a: void 0,
        o: void 0,
        i: void 0,
        n: void 0
      });
      return _el$16;
    })()
  );
  return createComponent2(Show, {
    get when() {
      return newDesigns();
    },
    get fallback() {
      return row();
    },
    get children() {
      var _el$24 = createElement("box"), _el$25 = createElement("text");
      insertNode(_el$24, _el$25);
      setProp(_el$24, "flexDirection", "row");
      setProp(_el$25, "width", 1);
      setProp(_el$25, "flexShrink", 0);
      insert(_el$25, () => props.active ? "┃" : " ");
      insert(_el$24, row, null);
      effect((_$p) => setProp(_el$25, "fg", props.activeBackground ?? theme.text.formfield.focused, _$p));
      return _el$24;
    }
  });
}
function DialogSelectDetails(props) {
  const theme = useTheme().surface("dialog");
  const newDesigns = useNewDesigns();
  return createComponent2(For, {
    get each() {
      return props.details;
    },
    children: (detail) => (() => {
      var _el$26 = createElement("box"), _el$27 = createElement("text");
      insertNode(_el$26, _el$27);
      setProp(_el$27, "wrapMode", "none");
      insert(_el$27, () => truncateMiddle(detail, Math.max(1, props.width)));
      effect((_p$) => {
        var _v$21 = DIALOG_LIST_INSET - (newDesigns() ? 0 : 1), _v$22 = DIALOG_LIST_INSET - (newDesigns() ? 0 : 1), _v$23 = theme.text.muted;
        _v$21 !== _p$.e && (_p$.e = setProp(_el$26, "paddingLeft", _v$21, _p$.e));
        _v$22 !== _p$.t && (_p$.t = setProp(_el$26, "paddingRight", _v$22, _p$.t));
        _v$23 !== _p$.a && (_p$.a = setProp(_el$27, "fg", _v$23, _p$.a));
        return _p$;
      }, {
        e: void 0,
        t: void 0,
        a: void 0
      });
      return _el$26;
    })()
  });
}

export { DialogSelect, DialogSelectChoice, dialogSelectContentWidth };
