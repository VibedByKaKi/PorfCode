import { useTerminalDimensions, createElement, setProp, insert, memo as memo2, insertNode, effect } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { createSignal, createMemo, createEffect } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { transparent } from './theme.mjs';
import { truncateWidth, takeWidth } from '../util/locale.mjs';
import { stringWidth } from '../util/string-width.node.mjs';
import { moveSelectionOffset, revealSelectionOffset, reconcileSelection, moveSelection } from '../ui/select-controller.mjs';
import { TextAttributes2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

const FOOTER_MENU_ROWS = 8;
const FOOTER_COMPACT_WIDTH = 40;
function footerMenuText(text, width, mono = false) {
  if (!mono) return truncateWidth(text, width);
  if (stringWidth(text) <= width) return text;
  const suffix = ".".repeat(Math.min(3, Math.max(0, width)));
  return takeWidth(text, width - suffix.length) + suffix;
}
function createFooterMenuState(input) {
  const [selected, setSelected] = createSignal(0);
  const [offset, setOffset] = createSignal(0);
  const limit = () => Math.max(1, typeof input.limit === "function" ? input.limit() : input.limit ?? FOOTER_MENU_ROWS);
  const rows = createMemo(() => Math.max(1, Math.min(limit(), input.count())));
  const reveal = (index) => {
    const count = input.count();
    const next = reconcileSelection(index, count);
    setSelected(next);
    setOffset((value) => revealSelectionOffset(value, {
      count,
      limit: limit(),
      selected: next
    }));
  };
  const reset = () => {
    setSelected(0);
    setOffset(0);
  };
  createEffect(() => {
    const count = input.count();
    const next = reconcileSelection(selected(), count);
    setSelected(next);
    setOffset((value) => revealSelectionOffset(value, {
      count,
      limit: limit(),
      selected: next
    }));
  });
  const move = (dir) => {
    const count = input.count();
    const next = moveSelection(selected(), {
      count,
      delta: dir,
      policy: "clamp"
    });
    setSelected(next);
    setOffset((value) => moveSelectionOffset(value, {
      count,
      limit: limit(),
      selected: next,
      direction: dir
    }));
  };
  return {
    selected,
    offset,
    rows,
    limit,
    reveal,
    reset,
    move
  };
}
function RunFooterMenu(props) {
  const term = useTerminalDimensions();
  const limit = () => Math.max(1, Math.min(props.rows(), props.limit ?? FOOTER_MENU_ROWS));
  const border = () => props.border ?? true;
  const paddingLeft = () => Math.min(props.paddingLeft ?? 1, term().width < FOOTER_COMPACT_WIDTH ? 1 : Infinity);
  const paddingRight = () => Math.min(props.paddingRight ?? 0, term().width < FOOTER_COMPACT_WIDTH ? 1 : Infinity);
  const width = () => Math.max(0, term().width - (border() ? 1 : 0) - paddingLeft() - paddingRight());
  const [groupOffset, setGroupOffset] = createSignal(0);
  let previous = -1;
  const groupedRows = createMemo(() => {
    const all = [];
    let category = "";
    props.items().forEach((item, index) => {
      if (item.category && item.category !== category) {
        if (all.length > 0 && !props.compact) {
          all.push({
            type: "spacer"
          });
        }
        category = item.category;
        if (!props.compact) all.push({
          type: "header",
          label: item.category
        });
      }
      all.push({
        type: "item",
        item,
        index
      });
    });
    return all;
  });
  createEffect(() => {
    if (!props.grouped) {
      return;
    }
    const all = groupedRows();
    const selected = all.findIndex((item) => item.type === "item" && item.index === props.selected());
    if (all.length === 0 || selected === -1) {
      setGroupOffset(0);
      previous = props.selected();
      return;
    }
    const dir = props.selected() === previous + 1 ? 1 : props.selected() === previous - 1 ? -1 : void 0;
    setGroupOffset((value) => dir ? moveSelectionOffset(value, {
      count: all.length,
      limit: limit(),
      selected,
      direction: dir
    }) : revealSelectionOffset(value, {
      count: all.length,
      limit: limit(),
      selected
    }));
    previous = props.selected();
  });
  const rows = createMemo(() => {
    if (!props.grouped) {
      return props.items().slice(props.offset(), props.offset() + limit()).map((item, index) => ({
        type: "item",
        item,
        index: index + props.offset()
      }));
    }
    const all = groupedRows();
    const start = Math.max(0, Math.min(groupOffset(), all.length - limit()));
    return all.slice(start, start + limit());
  });
  const descriptionColumn = createMemo(() => {
    const width2 = Math.max(0, ...props.items().filter((item) => item.description).map((item) => stringWidth(item.display)));
    return width2 === 0 ? 0 : width2 + 2;
  });
  return (() => {
    var _el$ = createElement("box");
    setProp(_el$, "width", "100%");
    setProp(_el$, "flexShrink", 0);
    setProp(_el$, "flexDirection", "column");
    insert(_el$, (() => {
      var _c$ = memo2(() => rows().length === 0);
      return () => _c$() ? (() => {
        var _el$2 = createElement("box"), _el$3 = createElement("box"), _el$4 = createElement("text");
        insertNode(_el$2, _el$3);
        setProp(_el$2, "paddingRight", 0);
        setProp(_el$2, "flexDirection", "row");
        insert(_el$2, (() => {
          var _c$2 = memo2(() => !!border());
          return () => _c$2() ? (() => {
            var _el$5 = createElement("text");
            setProp(_el$5, "wrapMode", "none");
            insert(_el$5, () => props.mono ? "|" : "┃");
            effect((_$p) => setProp(_el$5, "fg", props.theme().border, _$p));
            return _el$5;
          })() : void 0;
        })(), _el$3);
        insertNode(_el$3, _el$4);
        setProp(_el$3, "flexGrow", 1);
        setProp(_el$3, "flexShrink", 1);
        setProp(_el$4, "wrapMode", "none");
        setProp(_el$4, "truncate", true);
        insert(_el$4, () => props.empty ?? "No matching items");
        effect((_p$) => {
          var _v$3 = props.background ? props.theme().shade : transparent, _v$4 = paddingLeft(), _v$5 = paddingRight(), _v$6 = props.background ? props.theme().shade : transparent, _v$7 = props.theme().muted;
          _v$3 !== _p$.e && (_p$.e = setProp(_el$2, "backgroundColor", _v$3, _p$.e));
          _v$4 !== _p$.t && (_p$.t = setProp(_el$3, "paddingLeft", _v$4, _p$.t));
          _v$5 !== _p$.a && (_p$.a = setProp(_el$3, "paddingRight", _v$5, _p$.a));
          _v$6 !== _p$.o && (_p$.o = setProp(_el$3, "backgroundColor", _v$6, _p$.o));
          _v$7 !== _p$.i && (_p$.i = setProp(_el$4, "fg", _v$7, _p$.i));
          return _p$;
        }, {
          e: void 0,
          t: void 0,
          a: void 0,
          o: void 0,
          i: void 0
        });
        return _el$2;
      })() : rows().map((row) => {
        if (row.type === "spacer") {
          return (() => {
            var _el$6 = createElement("box");
            setProp(_el$6, "height", 1);
            setProp(_el$6, "flexShrink", 0);
            return _el$6;
          })();
        }
        if (row.type === "header") {
          return (() => {
            var _el$7 = createElement("box"), _el$8 = createElement("text");
            insertNode(_el$7, _el$8);
            setProp(_el$7, "height", 1);
            setProp(_el$7, "flexShrink", 0);
            setProp(_el$8, "wrapMode", "none");
            setProp(_el$8, "truncate", true);
            insert(_el$8, () => row.label);
            effect((_p$) => {
              var _v$8 = paddingLeft(), _v$9 = paddingRight(), _v$0 = props.headerColor ?? props.theme().muted, _v$1 = TextAttributes2.BOLD;
              _v$8 !== _p$.e && (_p$.e = setProp(_el$7, "paddingLeft", _v$8, _p$.e));
              _v$9 !== _p$.t && (_p$.t = setProp(_el$7, "paddingRight", _v$9, _p$.t));
              _v$0 !== _p$.a && (_p$.a = setProp(_el$8, "fg", _v$0, _p$.a));
              _v$1 !== _p$.o && (_p$.o = setProp(_el$8, "attributes", _v$1, _p$.o));
              return _p$;
            }, {
              e: void 0,
              t: void 0,
              a: void 0,
              o: void 0
            });
            return _el$7;
          })();
        }
        const active = () => row.index === props.selected();
        const available = () => Math.max(0, width() - (row.item.icon ? 2 : 0));
        const attributes = () => active() ? TextAttributes2.BOLD | (props.mono ? TextAttributes2.INVERSE : 0) : void 0;
        const background = () => active() ? props.theme().actionFocusedBg : props.background ? props.theme().shade : transparent;
        const footer = () => {
          if (!row.item.footer) return;
          const title = stringWidth(row.item.display);
          const primary = row.item.footerTone && !(row.item.current && row.item.footerTone === "selection");
          return (primary ? Math.min(row.item.icon ? 4 : 8, title) : title) + 1 + stringWidth(row.item.footer) <= available() ? row.item.footer : void 0;
        };
        const description = () => {
          if (!row.item.description) return;
          const remaining = available() - descriptionColumn() - (footer() ? stringWidth(footer()) + 1 : 0);
          if (remaining < Math.min(12, stringWidth(row.item.description))) return;
          return footerMenuText(row.item.description, remaining, props.mono);
        };
        return (() => {
          var _el$9 = createElement("box"), _el$0 = createElement("box"), _el$1 = createElement("box"), _el$10 = createElement("box"), _el$11 = createElement("text");
          insertNode(_el$9, _el$0);
          setProp(_el$9, "height", 1);
          setProp(_el$9, "flexShrink", 0);
          setProp(_el$9, "paddingRight", 0);
          setProp(_el$9, "flexDirection", "row");
          insert(_el$9, (() => {
            var _c$3 = memo2(() => !!border());
            return () => _c$3() ? (() => {
              var _el$12 = createElement("text");
              setProp(_el$12, "wrapMode", "none");
              insert(_el$12, (() => {
                var _c$7 = memo2(() => !!active());
                return () => _c$7() ? props.mono ? ">" : "▌" : " ";
              })());
              effect((_p$) => {
                var _v$16 = props.theme().actionFocusedText, _v$17 = background();
                _v$16 !== _p$.e && (_p$.e = setProp(_el$12, "fg", _v$16, _p$.e));
                _v$17 !== _p$.t && (_p$.t = setProp(_el$12, "bg", _v$17, _p$.t));
                return _p$;
              }, {
                e: void 0,
                t: void 0
              });
              return _el$12;
            })() : void 0;
          })(), _el$0);
          insertNode(_el$0, _el$1);
          setProp(_el$0, "flexGrow", 1);
          setProp(_el$0, "flexShrink", 1);
          insertNode(_el$1, _el$10);
          setProp(_el$1, "width", "100%");
          setProp(_el$1, "flexDirection", "row");
          setProp(_el$1, "justifyContent", "space-between");
          setProp(_el$1, "gap", 1);
          insertNode(_el$10, _el$11);
          setProp(_el$10, "flexDirection", "row");
          setProp(_el$10, "gap", 0);
          setProp(_el$10, "flexGrow", 1);
          setProp(_el$10, "flexShrink", 1);
          insert(_el$10, (() => {
            var _c$4 = memo2(() => !!row.item.icon);
            return () => _c$4() ? (() => {
              var _el$13 = createElement("box");
              setProp(_el$13, "width", 2);
              setProp(_el$13, "flexShrink", 0);
              insert(_el$13, () => row.item.icon(active() ? props.theme().actionFocusedText : props.theme().formfieldText));
              return _el$13;
            })() : void 0;
          })(), _el$11);
          setProp(_el$11, "wrapMode", "none");
          setProp(_el$11, "flexShrink", 0);
          insert(_el$11, () => footerMenuText(row.item.display, available() - (footer() ? stringWidth(footer()) + 1 : 0), props.mono));
          insert(_el$10, (() => {
            var _c$5 = memo2(() => !!description());
            return () => _c$5() ? [(() => {
              var _el$14 = createElement("text");
              setProp(_el$14, "wrapMode", "none");
              setProp(_el$14, "flexShrink", 0);
              insert(_el$14, () => " ".repeat(Math.max(1, descriptionColumn() - stringWidth(row.item.display))));
              effect((_$p) => setProp(_el$14, "fg", active() ? props.theme().actionFocusedText : props.theme().muted, _$p));
              return _el$14;
            })(), (() => {
              var _el$15 = createElement("text");
              setProp(_el$15, "wrapMode", "none");
              setProp(_el$15, "flexGrow", 1);
              setProp(_el$15, "flexShrink", 1);
              insert(_el$15, description);
              effect((_$p) => setProp(_el$15, "fg", active() ? props.theme().actionFocusedText : props.theme().muted, _$p));
              return _el$15;
            })()] : void 0;
          })(), null);
          insert(_el$1, (() => {
            var _c$6 = memo2(() => !!footer());
            return () => _c$6() ? (() => {
              var _el$16 = createElement("text");
              setProp(_el$16, "wrapMode", "none");
              setProp(_el$16, "flexShrink", 0);
              insert(_el$16, footer);
              effect((_p$) => {
                var _v$18 = active() ? props.theme().actionFocusedText : props.theme()[row.item.footerTone ?? "muted"], _v$19 = attributes();
                _v$18 !== _p$.e && (_p$.e = setProp(_el$16, "fg", _v$18, _p$.e));
                _v$19 !== _p$.t && (_p$.t = setProp(_el$16, "attributes", _v$19, _p$.t));
                return _p$;
              }, {
                e: void 0,
                t: void 0
              });
              return _el$16;
            })() : void 0;
          })(), null);
          effect((_p$) => {
            var _v$10 = background(), _v$11 = paddingLeft(), _v$12 = paddingRight(), _v$13 = background(), _v$14 = active() ? props.theme().actionFocusedText : props.theme().formfieldText, _v$15 = attributes();
            _v$10 !== _p$.e && (_p$.e = setProp(_el$9, "backgroundColor", _v$10, _p$.e));
            _v$11 !== _p$.t && (_p$.t = setProp(_el$0, "paddingLeft", _v$11, _p$.t));
            _v$12 !== _p$.a && (_p$.a = setProp(_el$0, "paddingRight", _v$12, _p$.a));
            _v$13 !== _p$.o && (_p$.o = setProp(_el$0, "backgroundColor", _v$13, _p$.o));
            _v$14 !== _p$.i && (_p$.i = setProp(_el$11, "fg", _v$14, _p$.i));
            _v$15 !== _p$.n && (_p$.n = setProp(_el$11, "attributes", _v$15, _p$.n));
            return _p$;
          }, {
            e: void 0,
            t: void 0,
            a: void 0,
            o: void 0,
            i: void 0,
            n: void 0
          });
          return _el$9;
        })();
      });
    })());
    effect((_p$) => {
      var _v$ = props.rows(), _v$2 = props.background ? props.theme().shade : transparent;
      _v$ !== _p$.e && (_p$.e = setProp(_el$, "height", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = setProp(_el$, "backgroundColor", _v$2, _p$.t));
      return _p$;
    }, {
      e: void 0,
      t: void 0
    });
    return _el$;
  })();
}

export { FOOTER_COMPACT_WIDTH, FOOTER_MENU_ROWS, RunFooterMenu, createFooterMenuState, footerMenuText };
