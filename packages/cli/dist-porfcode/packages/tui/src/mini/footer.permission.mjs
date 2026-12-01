import { useTerminalDimensions, useKeyboard, createElement, insertNode, setProp, insert, createComponent as createComponent2, createTextNode, effect, memo as memo2, use, useRenderer } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { createSignal, createMemo, createEffect, Show, Switch, Match, For } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { createPermissionBodyState, permissionInfo, permissionOptions, permissionEscape, permissionHover, permissionShift, permissionRun, permissionLabel, permissionCancel, permissionReject } from './permission.shared.mjs';
import { stringWidth } from '../util/string-width.node.mjs';
import { toolFiletype } from './tool.mjs';
import { transparent } from './theme.mjs';
import { PatchDiff } from '../component/patch-diff.mjs';
import { permissionAlwaysLines } from '../util/permission.mjs';
import { TextAttributes2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';
import { measureEditText2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';

function buttons(list, selected, theme, disabled, onHover, onSelect, mono) {
  return (() => {
    var _el$ = createElement("box");
    setProp(_el$, "width", "100%");
    setProp(_el$, "flexDirection", "row");
    setProp(_el$, "flexWrap", "wrap");
    setProp(_el$, "columnGap", 1);
    setProp(_el$, "flexShrink", 0);
    insert(_el$, createComponent2(For, {
      each: list,
      children: (option) => (() => {
        var _el$2 = createElement("box"), _el$3 = createElement("text");
        insertNode(_el$2, _el$3);
        setProp(_el$2, "height", 1);
        setProp(_el$2, "flexShrink", 0);
        setProp(_el$2, "paddingLeft", 1);
        setProp(_el$2, "paddingRight", 1);
        setProp(_el$2, "onMouseMove", () => {
          if (!disabled) onHover(option);
        });
        setProp(_el$2, "onMouseUp", () => {
          if (!disabled) onSelect(option);
        });
        setProp(_el$3, "wrapMode", "none");
        insert(_el$3, () => permissionLabel(option));
        effect((_p$) => {
          var _v$ = stringWidth(permissionLabel(option)) + 2, _v$2 = option === selected ? theme.actionFocusedBg : transparent, _v$3 = option === selected ? theme.actionFocusedText : theme.actionSecondaryText, _v$4 = option === selected && mono ? TextAttributes2.INVERSE : void 0;
          _v$ !== _p$.e && (_p$.e = setProp(_el$2, "width", _v$, _p$.e));
          _v$2 !== _p$.t && (_p$.t = setProp(_el$2, "backgroundColor", _v$2, _p$.t));
          _v$3 !== _p$.a && (_p$.a = setProp(_el$3, "fg", _v$3, _p$.a));
          _v$4 !== _p$.o && (_p$.o = setProp(_el$3, "attributes", _v$4, _p$.o));
          return _p$;
        }, {
          e: void 0,
          t: void 0,
          a: void 0,
          o: void 0
        });
        return _el$2;
      })()
    }));
    return _el$;
  })();
}
function RejectField(props) {
  const renderer = useRenderer();
  let area;
  createEffect(() => {
    if (!area || area.isDestroyed) {
      return;
    }
    if (area.plainText !== props.text) {
      area.setText(props.text);
      area.cursorOffset = measureEditText2(props.text, {
        widthMethod: renderer.widthMethod
      });
    }
    queueMicrotask(() => {
      if (!area || area.isDestroyed || props.disabled) {
        return;
      }
      area.focus();
    });
  });
  return (() => {
    var _el$4 = createElement("textarea");
    use((item) => {
      area = item;
    }, _el$4);
    setProp(_el$4, "width", "100%");
    setProp(_el$4, "minHeight", 1);
    setProp(_el$4, "maxHeight", 3);
    setProp(_el$4, "wrapMode", "word");
    setProp(_el$4, "placeholder", "Tell OpenCode what to do differently");
    setProp(_el$4, "onContentChange", () => {
      if (!area || area.isDestroyed) {
        return;
      }
      props.onChange(area.plainText);
    });
    setProp(_el$4, "onKeyDown", (event) => {
      if (event.name === "escape") {
        event.preventDefault();
        props.onCancel();
        return;
      }
    });
    effect((_p$) => {
      var _v$5 = props.theme.muted, _v$6 = props.theme.formfieldText, _v$7 = props.theme.formfieldFocusedText, _v$8 = props.theme.surface, _v$9 = props.theme.formfieldFocusedBg, _v$0 = props.theme.formfieldFocusedText, _v$1 = !props.disabled, _v$10 = props.onConfirm;
      _v$5 !== _p$.e && (_p$.e = setProp(_el$4, "placeholderColor", _v$5, _p$.e));
      _v$6 !== _p$.t && (_p$.t = setProp(_el$4, "textColor", _v$6, _p$.t));
      _v$7 !== _p$.a && (_p$.a = setProp(_el$4, "focusedTextColor", _v$7, _p$.a));
      _v$8 !== _p$.o && (_p$.o = setProp(_el$4, "backgroundColor", _v$8, _p$.o));
      _v$9 !== _p$.i && (_p$.i = setProp(_el$4, "focusedBackgroundColor", _v$9, _p$.i));
      _v$0 !== _p$.n && (_p$.n = setProp(_el$4, "cursorColor", _v$0, _p$.n));
      _v$1 !== _p$.s && (_p$.s = setProp(_el$4, "focused", _v$1, _p$.s));
      _v$10 !== _p$.h && (_p$.h = setProp(_el$4, "onSubmit", _v$10, _p$.h));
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
    return _el$4;
  })();
}
function RunPermissionBody(props) {
  const dims = useTerminalDimensions();
  const [size, setSize] = createSignal(dims());
  const width = () => size().width;
  const compact = () => width() < 56 || size().height < 12;
  const [state, setState] = createSignal(createPermissionBodyState(props.request));
  const stage = createMemo(() => state().stage);
  const info = createMemo(() => permissionInfo(props.request, props.directory?.(), props.mono));
  const ft = createMemo(() => toolFiletype(info().file));
  let scroll;
  const scrollbar = createMemo(() => ({
    visible: !props.mono,
    trackOptions: {
      backgroundColor: props.theme.surface,
      foregroundColor: props.theme.line
    }
  }));
  const opts = createMemo(() => permissionOptions(stage()).filter((option) => option !== "always" || (props.request.save?.length ?? 0) > 0));
  const busy = createMemo(() => state().submitting);
  const controlsWidth = () => opts().reduce((total, option) => total + stringWidth(permissionLabel(option)) + 3, -1);
  const hint = () => compact() && width() < 56 ? "pgup/pgdn scroll" : `${props.mono ? "left/right" : "⇆"} select  enter confirm  esc ${stage() === "always" ? "cancel" : "reject"}`;
  const inlineControls = () => controlsWidth() + stringWidth(hint()) + 1 <= width() - (compact() ? 0 : 5);
  const title = createMemo(() => {
    if (stage() === "always") {
      return "Always allow";
    }
    if (stage() === "reject") {
      return width() < 24 ? "Reject" : "Reject permission";
    }
    return width() < 24 ? "Permission" : "Permission required";
  });
  createEffect(() => {
    const id = props.request.id;
    if (state().requestID === id) {
      return;
    }
    setState(createPermissionBodyState(props.request));
  });
  const shift = (dir) => {
    setState((prev) => permissionShift(prev, dir, opts()));
  };
  createEffect(() => {
    stage();
    props.request.id;
    if (scroll && !scroll.isDestroyed) scroll.scrollTo(0);
  });
  const submit = async (next) => {
    setState((prev) => ({
      ...prev,
      submitting: true
    }));
    try {
      await props.onReply(next);
    } catch {
      setState((prev) => ({
        ...prev,
        submitting: false
      }));
    }
  };
  const run = (option) => {
    const cur = state();
    const next = permissionRun(cur, props.request.id, option);
    if (next.state !== cur) {
      setState(next.state);
    }
    if (!next.reply) {
      return;
    }
    void submit(next.reply);
  };
  const reject = () => {
    const next = permissionReject(state(), props.request.id);
    if (!next) {
      return;
    }
    void submit(next);
  };
  const cancelReject = () => {
    setState((prev) => permissionCancel(prev));
  };
  useKeyboard((event) => {
    const cur = state();
    if (cur.stage === "reject") {
      return;
    }
    if (event.name === "pageup" || event.name === "pagedown") {
      scroll?.scrollBy(event.name === "pageup" ? -1 : 1, "viewport");
      event.preventDefault();
      return;
    }
    if (cur.submitting) {
      if (["left", "right", "h", "l", "tab", "return", "escape"].includes(event.name)) {
        event.preventDefault();
      }
      return;
    }
    if (event.name === "tab") {
      shift(event.shift ? -1 : 1);
      event.preventDefault();
      return;
    }
    if (event.name === "left" || event.name === "h") {
      shift(-1);
      event.preventDefault();
      return;
    }
    if (event.name === "right" || event.name === "l") {
      shift(1);
      event.preventDefault();
      return;
    }
    if (event.name === "return") {
      run(state().selected);
      event.preventDefault();
      return;
    }
    if (event.name !== "escape") {
      return;
    }
    setState((prev) => permissionEscape(prev));
    event.preventDefault();
  });
  return (() => {
    var _el$5 = createElement("box"), _el$6 = createElement("box"), _el$7 = createElement("text"), _el$8 = createElement("span");
    insertNode(_el$5, _el$6);
    setProp(_el$5, "width", "100%");
    setProp(_el$5, "height", "100%");
    setProp(_el$5, "minHeight", 0);
    setProp(_el$5, "flexDirection", "column");
    setProp(_el$5, "onSizeChange", function() {
      setSize({
        width: this.width,
        height: this.height
      });
    });
    insertNode(_el$6, _el$7);
    setProp(_el$6, "flexShrink", 0);
    insertNode(_el$7, _el$8);
    setProp(_el$7, "height", 1);
    setProp(_el$7, "wrapMode", "none");
    setProp(_el$7, "truncate", true);
    insert(_el$8, () => props.mono ? "! " : "△ ");
    insert(_el$7, title, null);
    insert(_el$6, createComponent2(Show, {
      get when() {
        return memo2(() => !!!compact())() && stage() === "reject";
      },
      get children() {
        var _el$9 = createElement("text");
        insertNode(_el$9, createTextNode(`Tell OpenCode what to do differently`));
        effect((_$p) => setProp(_el$9, "fg", props.theme.muted, _$p));
        return _el$9;
      }
    }), null);
    insert(_el$5, createComponent2(Show, {
      get when() {
        return stage() !== "reject";
      },
      get fallback() {
        return (() => {
          var _el$24 = createElement("box"), _el$25 = createElement("box"), _el$26 = createElement("box");
          insertNode(_el$24, _el$25);
          setProp(_el$24, "width", "100%");
          setProp(_el$24, "flexGrow", 1);
          setProp(_el$24, "minHeight", 0);
          setProp(_el$24, "justifyContent", "flex-end");
          insertNode(_el$25, _el$26);
          setProp(_el$25, "justifyContent", "space-between");
          setProp(_el$25, "flexShrink", 0);
          setProp(_el$26, "flexGrow", 1);
          setProp(_el$26, "flexShrink", 1);
          setProp(_el$26, "minWidth", 0);
          insert(_el$26, createComponent2(RejectField, {
            get theme() {
              return props.theme;
            },
            get text() {
              return state().message;
            },
            get disabled() {
              return busy();
            },
            onChange: (text) => {
              setState((prev) => ({
                ...prev,
                message: text
              }));
            },
            onConfirm: reject,
            onCancel: cancelReject
          }));
          insert(_el$25, createComponent2(Show, {
            get when() {
              return !busy();
            },
            get fallback() {
              return (() => {
                var _el$34 = createElement("text");
                setProp(_el$34, "height", 1);
                setProp(_el$34, "wrapMode", "none");
                setProp(_el$34, "truncate", true);
                setProp(_el$34, "flexShrink", 0);
                insert(_el$34, () => compact() ? "Waiting…" : "Waiting for permission event…");
                effect((_$p) => setProp(_el$34, "fg", props.theme.running, _$p));
                return _el$34;
              })();
            },
            get children() {
              var _el$27 = createElement("box"), _el$28 = createElement("text"), _el$29 = createTextNode(`enter `), _el$30 = createElement("span"), _el$31 = createElement("text"), _el$32 = createTextNode(`esc `), _el$33 = createElement("span");
              insertNode(_el$27, _el$28);
              insertNode(_el$27, _el$31);
              setProp(_el$27, "flexDirection", "row");
              setProp(_el$27, "flexWrap", "wrap");
              setProp(_el$27, "flexShrink", 0);
              insertNode(_el$28, _el$29);
              insertNode(_el$28, _el$30);
              setProp(_el$28, "height", 1);
              setProp(_el$28, "wrapMode", "none");
              setProp(_el$28, "flexShrink", 0);
              insert(_el$30, () => compact() ? "reject" : "confirm");
              insertNode(_el$31, _el$32);
              insertNode(_el$31, _el$33);
              setProp(_el$31, "height", 1);
              setProp(_el$31, "wrapMode", "none");
              setProp(_el$31, "flexShrink", 0);
              insert(_el$33, () => compact() ? "back" : "cancel");
              effect((_p$) => {
                var _v$36 = compact() ? 1 : 2, _v$37 = props.theme.text, _v$38 = {
                  fg: props.theme.muted
                }, _v$39 = props.theme.text, _v$40 = {
                  fg: props.theme.muted
                };
                _v$36 !== _p$.e && (_p$.e = setProp(_el$27, "columnGap", _v$36, _p$.e));
                _v$37 !== _p$.t && (_p$.t = setProp(_el$28, "fg", _v$37, _p$.t));
                _v$38 !== _p$.a && (_p$.a = setProp(_el$30, "style", _v$38, _p$.a));
                _v$39 !== _p$.o && (_p$.o = setProp(_el$31, "fg", _v$39, _p$.o));
                _v$40 !== _p$.i && (_p$.i = setProp(_el$33, "style", _v$40, _p$.i));
                return _p$;
              }, {
                e: void 0,
                t: void 0,
                a: void 0,
                o: void 0,
                i: void 0
              });
              return _el$27;
            }
          }), null);
          effect((_p$) => {
            var _v$41 = props.theme.line, _v$42 = width() >= 80 ? "row" : "column", _v$43 = width() >= 80 ? "center" : "stretch", _v$44 = compact() ? 0 : 2, _v$45 = compact() ? 0 : 3, _v$46 = compact() ? 0 : 1, _v$47 = compact() ? 0 : 1, _v$48 = compact() ? 0 : 1, _v$49 = width() >= 80 ? void 0 : "100%";
            _v$41 !== _p$.e && (_p$.e = setProp(_el$25, "backgroundColor", _v$41, _p$.e));
            _v$42 !== _p$.t && (_p$.t = setProp(_el$25, "flexDirection", _v$42, _p$.t));
            _v$43 !== _p$.a && (_p$.a = setProp(_el$25, "alignItems", _v$43, _p$.a));
            _v$44 !== _p$.o && (_p$.o = setProp(_el$25, "paddingLeft", _v$44, _p$.o));
            _v$45 !== _p$.i && (_p$.i = setProp(_el$25, "paddingRight", _v$45, _p$.i));
            _v$46 !== _p$.n && (_p$.n = setProp(_el$25, "paddingTop", _v$46, _p$.n));
            _v$47 !== _p$.s && (_p$.s = setProp(_el$25, "paddingBottom", _v$47, _p$.s));
            _v$48 !== _p$.h && (_p$.h = setProp(_el$25, "gap", _v$48, _p$.h));
            _v$49 !== _p$.r && (_p$.r = setProp(_el$26, "width", _v$49, _p$.r));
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
            r: void 0
          });
          return _el$24;
        })();
      },
      get children() {
        return [(() => {
          var _el$1 = createElement("box"), _el$10 = createElement("scrollbox");
          insertNode(_el$1, _el$10);
          setProp(_el$1, "width", "100%");
          setProp(_el$1, "flexGrow", 1);
          setProp(_el$1, "minHeight", 0);
          use((item) => {
            scroll = item;
          }, _el$10);
          setProp(_el$10, "width", "100%");
          setProp(_el$10, "flexGrow", 1);
          setProp(_el$10, "minHeight", 0);
          insert(_el$10, createComponent2(Switch, {
            get children() {
              return [createComponent2(Match, {
                get when() {
                  return stage() === "permission";
                },
                get children() {
                  var _el$11 = createElement("box"), _el$12 = createElement("box"), _el$13 = createElement("text"), _el$14 = createElement("span"), _el$15 = createTextNode(` `);
                  insertNode(_el$11, _el$12);
                  setProp(_el$11, "width", "100%");
                  setProp(_el$11, "flexDirection", "column");
                  setProp(_el$11, "flexShrink", 0);
                  insertNode(_el$12, _el$13);
                  setProp(_el$12, "width", "100%");
                  setProp(_el$12, "flexShrink", 0);
                  insertNode(_el$13, _el$14);
                  setProp(_el$13, "width", "100%");
                  setProp(_el$13, "wrapMode", "word");
                  setProp(_el$13, "flexShrink", 0);
                  insertNode(_el$14, _el$15);
                  insert(_el$14, () => info().icon, _el$15);
                  insert(_el$13, () => info().title, null);
                  insert(_el$11, createComponent2(Show, {
                    get when() {
                      return info().diff;
                    },
                    get fallback() {
                      return createComponent2(Show, {
                        get when() {
                          return info().patch;
                        },
                        get fallback() {
                          return (() => {
                            var _el$35 = createElement("box");
                            setProp(_el$35, "width", "100%");
                            setProp(_el$35, "flexDirection", "column");
                            setProp(_el$35, "flexShrink", 0);
                            insert(_el$35, createComponent2(For, {
                              get each() {
                                return info().lines;
                              },
                              children: (line) => (() => {
                                var _el$36 = createElement("text");
                                setProp(_el$36, "width", "100%");
                                setProp(_el$36, "wrapMode", "word");
                                setProp(_el$36, "flexShrink", 0);
                                insert(_el$36, line);
                                effect((_$p) => setProp(_el$36, "fg", props.theme.text, _$p));
                                return _el$36;
                              })()
                            }));
                            effect((_$p) => setProp(_el$35, "gap", compact() ? 0 : 1, _$p));
                            return _el$35;
                          })();
                        },
                        children: (patch) => createComponent2(Show, {
                          get when() {
                            return props.block.syntax;
                          },
                          get fallback() {
                            return (() => {
                              var _el$37 = createElement("text");
                              setProp(_el$37, "width", "100%");
                              setProp(_el$37, "wrapMode", "word");
                              setProp(_el$37, "flexShrink", 0);
                              insert(_el$37, patch);
                              effect((_$p) => setProp(_el$37, "fg", props.theme.muted, _$p));
                              return _el$37;
                            })();
                          },
                          children: (syntax) => (() => {
                            var _el$38 = createElement("code");
                            setProp(_el$38, "width", "100%");
                            setProp(_el$38, "flexShrink", 0);
                            setProp(_el$38, "wrapMode", "word");
                            setProp(_el$38, "filetype", "diff");
                            setProp(_el$38, "drawUnstyledText", false);
                            setProp(_el$38, "streaming", true);
                            effect((_p$) => {
                              var _v$50 = syntax(), _v$51 = patch(), _v$52 = props.theme.muted;
                              _v$50 !== _p$.e && (_p$.e = setProp(_el$38, "syntaxStyle", _v$50, _p$.e));
                              _v$51 !== _p$.t && (_p$.t = setProp(_el$38, "content", _v$51, _p$.t));
                              _v$52 !== _p$.a && (_p$.a = setProp(_el$38, "fg", _v$52, _p$.a));
                              return _p$;
                            }, {
                              e: void 0,
                              t: void 0,
                              a: void 0
                            });
                            return _el$38;
                          })()
                        })
                      });
                    },
                    get children() {
                      return createComponent2(Show, {
                        get when() {
                          return width() >= 40;
                        },
                        get fallback() {
                          return (() => {
                            var _el$39 = createElement("text");
                            setProp(_el$39, "width", "100%");
                            setProp(_el$39, "wrapMode", "word");
                            setProp(_el$39, "flexShrink", 0);
                            insert(_el$39, () => info().diff);
                            effect((_$p) => setProp(_el$39, "fg", props.theme.text, _$p));
                            return _el$39;
                          })();
                        },
                        get children() {
                          return createComponent2(PatchDiff, {
                            get diff() {
                              return info().diff;
                            },
                            get hunkFg() {
                              return props.block.diffLineNumber;
                            },
                            view: "unified",
                            get filetype() {
                              return ft();
                            },
                            get syntaxStyle() {
                              return props.block.syntax;
                            },
                            showLineNumbers: true,
                            width: "100%",
                            flexShrink: 0,
                            wrapMode: "word",
                            get fg() {
                              return props.theme.text;
                            },
                            get addedBg() {
                              return props.block.diffAddedBg;
                            },
                            get removedBg() {
                              return props.block.diffRemovedBg;
                            },
                            get contextBg() {
                              return props.block.diffContextBg;
                            },
                            get addedSignColor() {
                              return props.block.diffHighlightAdded;
                            },
                            get removedSignColor() {
                              return props.block.diffHighlightRemoved;
                            },
                            get lineNumberFg() {
                              return props.block.diffLineNumber;
                            },
                            get lineNumberBg() {
                              return props.block.diffContextBg;
                            },
                            get addedLineNumberBg() {
                              return props.block.diffAddedLineNumberBg;
                            },
                            get removedLineNumberBg() {
                              return props.block.diffRemovedLineNumberBg;
                            }
                          });
                        }
                      });
                    }
                  }), null);
                  insert(_el$11, createComponent2(Show, {
                    get when() {
                      return memo2(() => !!(!info().diff && !info().patch))() && info().lines.length === 0;
                    },
                    get children() {
                      var _el$16 = createElement("text");
                      insertNode(_el$16, createTextNode(`No diff provided`));
                      setProp(_el$16, "width", "100%");
                      setProp(_el$16, "flexShrink", 0);
                      effect((_$p) => setProp(_el$16, "fg", props.theme.muted, _$p));
                      return _el$16;
                    }
                  }), null);
                  effect((_p$) => {
                    var _v$11 = compact() ? 0 : 1, _v$12 = compact() ? 0 : 1, _v$13 = props.theme.text, _v$14 = {
                      fg: props.theme.muted
                    };
                    _v$11 !== _p$.e && (_p$.e = setProp(_el$11, "gap", _v$11, _p$.e));
                    _v$12 !== _p$.t && (_p$.t = setProp(_el$12, "paddingLeft", _v$12, _p$.t));
                    _v$13 !== _p$.a && (_p$.a = setProp(_el$13, "fg", _v$13, _p$.a));
                    _v$14 !== _p$.o && (_p$.o = setProp(_el$14, "style", _v$14, _p$.o));
                    return _p$;
                  }, {
                    e: void 0,
                    t: void 0,
                    a: void 0,
                    o: void 0
                  });
                  return _el$11;
                }
              }), createComponent2(Match, {
                when: true,
                get children() {
                  var _el$18 = createElement("box");
                  setProp(_el$18, "width", "100%");
                  setProp(_el$18, "flexDirection", "column");
                  setProp(_el$18, "flexShrink", 0);
                  insert(_el$18, createComponent2(For, {
                    get each() {
                      return permissionAlwaysLines(props.request);
                    },
                    children: (line) => (() => {
                      var _el$40 = createElement("text");
                      setProp(_el$40, "width", "100%");
                      setProp(_el$40, "wrapMode", "word");
                      setProp(_el$40, "flexShrink", 0);
                      insert(_el$40, line);
                      effect((_$p) => setProp(_el$40, "fg", props.theme.text, _$p));
                      return _el$40;
                    })()
                  }));
                  effect((_$p) => setProp(_el$18, "gap", compact() ? 0 : 1, _$p));
                  return _el$18;
                }
              })];
            }
          }));
          effect((_p$) => {
            var _v$15 = compact() ? 0 : 1, _v$16 = compact() ? 0 : 3, _v$17 = compact() ? 0 : 1, _v$18 = {
              paddingLeft: compact() ? 0 : 1,
              paddingRight: props.mono ? 0 : 1
            }, _v$19 = scrollbar();
            _v$15 !== _p$.e && (_p$.e = setProp(_el$1, "paddingLeft", _v$15, _p$.e));
            _v$16 !== _p$.t && (_p$.t = setProp(_el$1, "paddingRight", _v$16, _p$.t));
            _v$17 !== _p$.a && (_p$.a = setProp(_el$1, "paddingBottom", _v$17, _p$.a));
            _v$18 !== _p$.o && (_p$.o = setProp(_el$10, "viewportOptions", _v$18, _p$.o));
            _v$19 !== _p$.i && (_p$.i = setProp(_el$10, "verticalScrollbarOptions", _v$19, _p$.i));
            return _p$;
          }, {
            e: void 0,
            t: void 0,
            a: void 0,
            o: void 0,
            i: void 0
          });
          return _el$1;
        })(), (() => {
          var _el$19 = createElement("box"), _el$20 = createElement("box");
          insertNode(_el$19, _el$20);
          setProp(_el$19, "width", "100%");
          setProp(_el$19, "justifyContent", "space-between");
          setProp(_el$19, "flexShrink", 0);
          setProp(_el$20, "flexShrink", 0);
          insert(_el$20, () => buttons(opts(), state().selected, props.theme, busy(), (option) => {
            setState((prev) => permissionHover(prev, option));
          }, run, props.mono ?? false));
          insert(_el$19, createComponent2(Show, {
            get when() {
              return !busy();
            },
            get fallback() {
              return (() => {
                var _el$41 = createElement("text");
                setProp(_el$41, "height", 1);
                setProp(_el$41, "wrapMode", "none");
                setProp(_el$41, "truncate", true);
                setProp(_el$41, "flexShrink", 0);
                insert(_el$41, () => compact() ? "Waiting…" : "Waiting for permission event…");
                effect((_$p) => setProp(_el$41, "fg", props.theme.running, _$p));
                return _el$41;
              })();
            },
            get children() {
              var _el$21 = createElement("text");
              setProp(_el$21, "height", 1);
              setProp(_el$21, "wrapMode", "none");
              setProp(_el$21, "flexShrink", 0);
              insert(_el$21, createComponent2(Show, {
                get when() {
                  return memo2(() => !!compact())() && width() < 56;
                },
                get fallback() {
                  return [memo2(() => props.mono ? "left/right" : "⇆"), (() => {
                    var _el$42 = createElement("span");
                    insertNode(_el$42, createTextNode(` select  `));
                    effect((_$p) => setProp(_el$42, "style", {
                      fg: props.theme.muted
                    }, _$p));
                    return _el$42;
                  })(), "enter", (() => {
                    var _el$44 = createElement("span");
                    insertNode(_el$44, createTextNode(` confirm  `));
                    effect((_$p) => setProp(_el$44, "style", {
                      fg: props.theme.muted
                    }, _$p));
                    return _el$44;
                  })(), "esc", (() => {
                    var _el$46 = createElement("span"), _el$47 = createTextNode(` `);
                    insertNode(_el$46, _el$47);
                    insert(_el$46, () => stage() === "always" ? "cancel" : "reject", null);
                    effect((_$p) => setProp(_el$46, "style", {
                      fg: props.theme.muted
                    }, _$p));
                    return _el$46;
                  })()];
                },
                get children() {
                  return ["pgup/pgdn", (() => {
                    var _el$22 = createElement("span");
                    insertNode(_el$22, createTextNode(` scroll`));
                    effect((_$p) => setProp(_el$22, "style", {
                      fg: props.theme.muted
                    }, _$p));
                    return _el$22;
                  })()];
                }
              }));
              effect((_$p) => setProp(_el$21, "fg", props.theme.text, _$p));
              return _el$21;
            }
          }), null);
          effect((_p$) => {
            var _v$20 = inlineControls() ? "row" : "column", _v$21 = compact() ? 0 : 1, _v$22 = compact() ? 0 : 2, _v$23 = compact() ? 0 : 3, _v$24 = compact() ? 0 : 1, _v$25 = compact() ? 0 : 1, _v$26 = props.theme.pane, _v$27 = inlineControls() ? controlsWidth() : "100%";
            _v$20 !== _p$.e && (_p$.e = setProp(_el$19, "flexDirection", _v$20, _p$.e));
            _v$21 !== _p$.t && (_p$.t = setProp(_el$19, "gap", _v$21, _p$.t));
            _v$22 !== _p$.a && (_p$.a = setProp(_el$19, "paddingLeft", _v$22, _p$.a));
            _v$23 !== _p$.o && (_p$.o = setProp(_el$19, "paddingRight", _v$23, _p$.o));
            _v$24 !== _p$.i && (_p$.i = setProp(_el$19, "paddingTop", _v$24, _p$.i));
            _v$25 !== _p$.n && (_p$.n = setProp(_el$19, "paddingBottom", _v$25, _p$.n));
            _v$26 !== _p$.s && (_p$.s = setProp(_el$19, "backgroundColor", _v$26, _p$.s));
            _v$27 !== _p$.h && (_p$.h = setProp(_el$20, "width", _v$27, _p$.h));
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
          return _el$19;
        })()];
      }
    }), null);
    effect((_p$) => {
      var _v$28 = props.theme.surface, _v$29 = compact() ? 0 : 2, _v$30 = compact() ? 0 : 3, _v$31 = compact() ? 0 : 1, _v$32 = compact() ? 0 : 1, _v$33 = compact() ? 0 : 1, _v$34 = props.theme.text, _v$35 = {
        fg: props.theme.permission
      };
      _v$28 !== _p$.e && (_p$.e = setProp(_el$5, "backgroundColor", _v$28, _p$.e));
      _v$29 !== _p$.t && (_p$.t = setProp(_el$6, "paddingLeft", _v$29, _p$.t));
      _v$30 !== _p$.a && (_p$.a = setProp(_el$6, "paddingRight", _v$30, _p$.a));
      _v$31 !== _p$.o && (_p$.o = setProp(_el$6, "paddingTop", _v$31, _p$.o));
      _v$32 !== _p$.i && (_p$.i = setProp(_el$6, "paddingBottom", _v$32, _p$.i));
      _v$33 !== _p$.n && (_p$.n = setProp(_el$6, "gap", _v$33, _p$.n));
      _v$34 !== _p$.s && (_p$.s = setProp(_el$7, "fg", _v$34, _p$.s));
      _v$35 !== _p$.h && (_p$.h = setProp(_el$8, "style", _v$35, _p$.h));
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
    return _el$5;
  })();
}

export { RejectField, RunPermissionBody };
