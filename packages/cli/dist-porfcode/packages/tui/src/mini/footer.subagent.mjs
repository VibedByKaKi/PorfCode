import { useTerminalDimensions, createElement, setProp, insert, memo as memo2, createComponent as createComponent2, useKeyboard, insertNode, effect, createTextNode, use } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../component/spinner-renderable.mjs';
import { createSignal, createMemo, indexArray, Show } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { SPINNER_FRAMES } from '../component/spinner-frames.mjs';
import { separatorRows, RunEntryContent } from './scrollback.writer.mjs';
import { stringWidth } from '../util/string-width.node.mjs';
import { footerMenuText } from './footer.menu.mjs';

const SUBAGENT_INSPECTOR_ROWS = 14;
function statusColor(theme, status) {
  if (status === "completed") {
    return theme.success;
  }
  if (status === "cancelled") {
    return theme.muted;
  }
  if (status === "error") {
    return theme.error;
  }
  return theme.running;
}
function statusIcon(status, mono) {
  if (status === "completed") {
    return mono ? "*" : "●";
  }
  if (status === "cancelled") {
    return mono ? "-" : "○";
  }
  if (status === "error") {
    return mono ? "!" : "◍";
  }
  return mono ? "." : "◔";
}
function RunFooterSubagentBody(props) {
  const dims = useTerminalDimensions();
  const [size, setSize] = createSignal(dims());
  const width = () => size().width;
  const compact = () => width() < 56 || size().height < 12;
  const theme = createMemo(() => props.theme());
  const footer = createMemo(() => theme().footer);
  const tab = createMemo(() => props.tab());
  const commits = createMemo(() => props.detail()?.commits ?? []);
  const scrollbar = createMemo(() => ({
    trackOptions: {
      backgroundColor: footer().surface,
      foregroundColor: footer().line
    },
    visible: !props.mono
  }));
  const title = createMemo(() => {
    const current = tab();
    if (!current) {
      return "";
    }
    return current.description || current.title || current.label;
  });
  const subtitle = createMemo(() => {
    const current = tab();
    if (!current || title() === current.label) {
      return "";
    }
    return current.label;
  });
  const rows = indexArray(commits, (commit, index) => (() => {
    var _el$ = createElement("box");
    setProp(_el$, "flexDirection", "column");
    setProp(_el$, "gap", 0);
    setProp(_el$, "flexShrink", 0);
    insert(_el$, (() => {
      var _c$ = memo2(() => !!(index > 0 && separatorRows(commits()[index - 1], commit()) > 0));
      return () => _c$() ? (() => {
        var _el$2 = createElement("box");
        setProp(_el$2, "height", 1);
        setProp(_el$2, "flexShrink", 0);
        return _el$2;
      })() : null;
    })(), null);
    insert(_el$, createComponent2(RunEntryContent, {
      get commit() {
        return commit();
      },
      get theme() {
        return theme();
      },
      get opts() {
        return {
          shellOutput: props.shellOutput?.() ?? true,
          mono: props.mono,
          markdown: props.markdown
        };
      }
    }), null);
    return _el$;
  })());
  let scroll;
  const interruptHint = createMemo(() => {
    if (tab()?.status !== "running") return void 0;
    return props.interrupt?.();
  });
  const count = () => props.total() > 1 && props.index() > 0 ? `${props.index()} of ${props.total()}` : "";
  const headerControlsWidth = () => (interruptHint() ? stringWidth(`${interruptHint()} interrupt`) + 1 : 0) + (count() ? stringWidth(count()) + 1 : 0);
  const headerControls = () => !compact() && stringWidth(title()) + 2 + headerControlsWidth() <= width() - 4;
  const titleWidth = () => Math.max(1, width() - (compact() ? 2 : 6) - (headerControls() ? headerControlsWidth() : 0));
  useKeyboard((event) => {
    if (!props.active()) {
      return;
    }
    if (event.name === "escape") {
      event.preventDefault();
      props.onClose();
      return;
    }
    if (event.name === "tab" && !event.shift) {
      event.preventDefault();
      props.onCycle(1);
      return;
    }
    if (event.name === "up" || event.name === "k") {
      event.preventDefault();
      scroll?.scrollBy(-1);
      return;
    }
    if (event.name === "down" || event.name === "j") {
      event.preventDefault();
      scroll?.scrollBy(1);
      return;
    }
    if (event.name === "pageup" || event.name === "pagedown") {
      event.preventDefault();
      scroll?.scrollBy(event.name === "pageup" ? -1 : 1, "viewport");
    }
  });
  return (() => {
    var _el$3 = createElement("box"), _el$4 = createElement("scrollbox"), _el$5 = createElement("box");
    insertNode(_el$3, _el$4);
    setProp(_el$3, "width", "100%");
    setProp(_el$3, "height", "100%");
    setProp(_el$3, "minHeight", 0);
    setProp(_el$3, "flexDirection", "column");
    setProp(_el$3, "onSizeChange", function() {
      setSize({
        width: this.width,
        height: this.height
      });
    });
    insert(_el$3, createComponent2(Show, {
      get when() {
        return tab();
      },
      children: (current) => (() => {
        var _el$12 = createElement("box"), _el$13 = createElement("text");
        insertNode(_el$12, _el$13);
        setProp(_el$12, "width", "100%");
        setProp(_el$12, "flexDirection", "row");
        setProp(_el$12, "gap", 1);
        setProp(_el$12, "flexShrink", 0);
        insert(_el$12, (() => {
          var _c$3 = memo2(() => current().status === "running");
          return () => _c$3() ? (() => {
            var _el$15 = createElement("box"), _el$16 = createElement("spinner");
            insertNode(_el$15, _el$16);
            setProp(_el$15, "flexShrink", 0);
            effect((_p$) => {
              var _v$11 = props.mono ? ["-", "\\", "|", "/"] : SPINNER_FRAMES, _v$12 = props.mono ? 160 : 80, _v$13 = statusColor(footer(), current().status);
              _v$11 !== _p$.e && (_p$.e = setProp(_el$16, "frames", _v$11, _p$.e));
              _v$12 !== _p$.t && (_p$.t = setProp(_el$16, "interval", _v$12, _p$.t));
              _v$13 !== _p$.a && (_p$.a = setProp(_el$16, "color", _v$13, _p$.a));
              return _p$;
            }, {
              e: void 0,
              t: void 0,
              a: void 0
            });
            return _el$15;
          })() : (() => {
            var _el$17 = createElement("text");
            setProp(_el$17, "wrapMode", "none");
            setProp(_el$17, "truncate", true);
            setProp(_el$17, "flexShrink", 0);
            insert(_el$17, () => statusIcon(current().status, props.mono ?? false));
            effect((_$p) => setProp(_el$17, "fg", statusColor(footer(), current().status), _$p));
            return _el$17;
          })();
        })(), _el$13);
        setProp(_el$13, "wrapMode", "none");
        setProp(_el$13, "flexGrow", 1);
        setProp(_el$13, "flexShrink", 1);
        insert(_el$13, () => footerMenuText(title(), titleWidth(), props.mono), null);
        insert(_el$13, createComponent2(Show, {
          get when() {
            return memo2(() => subtitle().length > 0)() && titleWidth() >= stringWidth(title()) + stringWidth(subtitle()) + 2;
          },
          get children() {
            var _el$14 = createElement("span");
            insert(_el$14, () => "  " + subtitle());
            effect((_$p) => setProp(_el$14, "style", {
              fg: footer().muted
            }, _$p));
            return _el$14;
          }
        }), null);
        insert(_el$12, createComponent2(Show, {
          get when() {
            return headerControls();
          },
          get children() {
            return [createComponent2(Show, {
              get when() {
                return interruptHint();
              },
              children: (hint) => (() => {
                var _el$18 = createElement("text"), _el$19 = createTextNode(` interrupt`);
                insertNode(_el$18, _el$19);
                setProp(_el$18, "wrapMode", "none");
                setProp(_el$18, "flexShrink", 0);
                insert(_el$18, hint, _el$19);
                effect((_$p) => setProp(_el$18, "fg", footer().muted, _$p));
                return _el$18;
              })()
            }), createComponent2(Show, {
              get when() {
                return count();
              },
              children: (value) => (() => {
                var _el$20 = createElement("text");
                setProp(_el$20, "wrapMode", "none");
                setProp(_el$20, "flexShrink", 0);
                insert(_el$20, value);
                effect((_$p) => setProp(_el$20, "fg", footer().muted, _$p));
                return _el$20;
              })()
            })];
          }
        }), null);
        effect((_p$) => {
          var _v$0 = compact() ? 1 : 2, _v$1 = compact() ? 0 : 1, _v$10 = footer().text;
          _v$0 !== _p$.e && (_p$.e = setProp(_el$12, "height", _v$0, _p$.e));
          _v$1 !== _p$.t && (_p$.t = setProp(_el$12, "paddingBottom", _v$1, _p$.t));
          _v$10 !== _p$.a && (_p$.a = setProp(_el$13, "fg", _v$10, _p$.a));
          return _p$;
        }, {
          e: void 0,
          t: void 0,
          a: void 0
        });
        return _el$12;
      })()
    }), _el$4);
    insertNode(_el$4, _el$5);
    use((item) => {
      scroll = item;
    }, _el$4);
    setProp(_el$4, "width", "100%");
    setProp(_el$4, "flexGrow", 1);
    setProp(_el$4, "minHeight", 0);
    setProp(_el$4, "stickyScroll", true);
    setProp(_el$4, "stickyStart", "bottom");
    setProp(_el$5, "width", "100%");
    setProp(_el$5, "flexDirection", "column");
    setProp(_el$5, "gap", 0);
    setProp(_el$5, "flexShrink", 0);
    insert(_el$5, (() => {
      var _c$2 = memo2(() => commits().length > 0);
      return () => _c$2() ? rows() : (() => {
        var _el$21 = createElement("text");
        insertNode(_el$21, createTextNode(`No subagent activity yet`));
        setProp(_el$21, "width", "100%");
        setProp(_el$21, "wrapMode", "word");
        setProp(_el$21, "flexShrink", 0);
        effect((_$p) => setProp(_el$21, "fg", footer().muted, _$p));
        return _el$21;
      })();
    })());
    insert(_el$3, createComponent2(Show, {
      get when() {
        return !headerControls();
      },
      get children() {
        var _el$6 = createElement("box"), _el$7 = createElement("text");
        insertNode(_el$6, _el$7);
        setProp(_el$6, "width", "100%");
        setProp(_el$6, "flexDirection", "row");
        setProp(_el$6, "flexWrap", "wrap");
        setProp(_el$6, "columnGap", 1);
        setProp(_el$6, "flexShrink", 0);
        insertNode(_el$7, createTextNode(`esc back`));
        setProp(_el$7, "height", 1);
        setProp(_el$7, "wrapMode", "none");
        setProp(_el$7, "flexShrink", 0);
        insert(_el$6, createComponent2(Show, {
          get when() {
            return interruptHint();
          },
          children: (hint) => (() => {
            var _el$23 = createElement("text"), _el$24 = createTextNode(` `);
            insertNode(_el$23, _el$24);
            setProp(_el$23, "maxWidth", "100%");
            setProp(_el$23, "wrapMode", "word");
            setProp(_el$23, "flexShrink", 0);
            insert(_el$23, hint, _el$24);
            insert(_el$23, () => width() >= stringWidth(hint()) + 10 ? "interrupt" : "stop", null);
            effect((_$p) => setProp(_el$23, "fg", footer().actionSecondaryText, _$p));
            return _el$23;
          })()
        }), null);
        insert(_el$6, createComponent2(Show, {
          get when() {
            return width() >= 56;
          },
          get children() {
            return [(() => {
              var _el$9 = createElement("text");
              insertNode(_el$9, createTextNode(`pgup/pgdn scroll`));
              setProp(_el$9, "height", 1);
              setProp(_el$9, "wrapMode", "none");
              setProp(_el$9, "flexShrink", 0);
              effect((_$p) => setProp(_el$9, "fg", footer().muted, _$p));
              return _el$9;
            })(), createComponent2(Show, {
              get when() {
                return memo2(() => props.total() > 1)() && props.index() > 0;
              },
              get children() {
                var _el$1 = createElement("text"), _el$10 = createTextNode(`tab next `), _el$11 = createTextNode(`/`);
                insertNode(_el$1, _el$10);
                insertNode(_el$1, _el$11);
                setProp(_el$1, "height", 1);
                setProp(_el$1, "wrapMode", "none");
                setProp(_el$1, "flexShrink", 0);
                setProp(_el$1, "onMouseUp", () => props.onCycle(1));
                insert(_el$1, () => props.index(), _el$11);
                insert(_el$1, () => props.total(), null);
                effect((_$p) => setProp(_el$1, "fg", footer().actionSecondaryText, _$p));
                return _el$1;
              }
            })];
          }
        }), null);
        effect((_p$) => {
          var _v$ = footer().actionSecondaryText, _v$2 = props.onClose;
          _v$ !== _p$.e && (_p$.e = setProp(_el$7, "fg", _v$, _p$.e));
          _v$2 !== _p$.t && (_p$.t = setProp(_el$7, "onMouseUp", _v$2, _p$.t));
          return _p$;
        }, {
          e: void 0,
          t: void 0
        });
        return _el$6;
      }
    }), null);
    effect((_p$) => {
      var _v$3 = footer().surface, _v$4 = compact() ? 0 : 1, _v$5 = compact() ? 0 : 1, _v$6 = compact() ? 0 : 3, _v$7 = compact() ? 0 : 1, _v$8 = scrollbar(), _v$9 = {
        paddingRight: props.mono ? 0 : 1
      };
      _v$3 !== _p$.e && (_p$.e = setProp(_el$3, "backgroundColor", _v$3, _p$.e));
      _v$4 !== _p$.t && (_p$.t = setProp(_el$3, "paddingTop", _v$4, _p$.t));
      _v$5 !== _p$.a && (_p$.a = setProp(_el$3, "paddingLeft", _v$5, _p$.a));
      _v$6 !== _p$.o && (_p$.o = setProp(_el$3, "paddingRight", _v$6, _p$.o));
      _v$7 !== _p$.i && (_p$.i = setProp(_el$3, "paddingBottom", _v$7, _p$.i));
      _v$8 !== _p$.n && (_p$.n = setProp(_el$4, "verticalScrollbarOptions", _v$8, _p$.n));
      _v$9 !== _p$.s && (_p$.s = setProp(_el$4, "viewportOptions", _v$9, _p$.s));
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
    return _el$3;
  })();
}

export { RunFooterSubagentBody, SUBAGENT_INSPECTOR_ROWS };
