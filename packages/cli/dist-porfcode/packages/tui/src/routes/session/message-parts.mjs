import { createComponent as createComponent2, createElement, insertNode, setProp, use as use$1, effect, insert, memo as memo2, createTextNode, useRenderer } from '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { Show, createSignal, createMemo, Switch, Match } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { Spinner } from '../../component/spinner.mjs';
import { useTheme, useThemes, createSyntaxStyleMemo } from '../../context/theme.mjs';
import { reasoningSummary } from '../../context/thinking.mjs';
import { usePlugin } from '../../plugin/context.mjs';
import { SplitBorder } from '../../ui/border.mjs';
import { duration } from '../../../../util/src/duration.mjs';
import { use } from './render-context.mjs';
import { generateThinkingSyntax } from './thinking-syntax.mjs';
import { canonicalToolName } from '../../util/tool-display.mjs';
import { useSessionLinks } from '../../ui/session-link.mjs';
import { useFindHighlight } from './find-view.mjs';
import { TextAttributes2, RGBA2 } from '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

const INLINE_TOOL_ICON_WIDTH = 2;
const toolDisplays = /* @__PURE__ */ new Set(["shell", "glob", "read", "grep", "webfetch", "websearch", "write", "edit", "subagent", "execute", "patch", "todowrite", "question", "skill"]);
function toolDisplay(tool) {
  const normalized = canonicalToolName(tool);
  return toolDisplays.has(normalized) ? normalized : "generic";
}
function ReasoningPart(props) {
  const theme = useTheme();
  const ctx = use();
  const [expanded, setExpanded] = createSignal(false);
  const content = createMemo(() => reasoningContent(props.part));
  const isDone = createMemo(() => props.part.time?.completed !== void 0 || props.message.time.completed !== void 0);
  const inMinimal = createMemo(() => ctx.thinkingMode() === "hide");
  const duration$1 = createMemo(() => {
    const end = props.part.time?.completed ?? props.message.time.completed;
    const start = props.part.time?.created ?? props.message.time.created;
    return end === void 0 ? 0 : Math.max(0, end - start);
  });
  const summary = createMemo(() => reasoningSummary(content()));
  const toggle = () => {
    if (!inMinimal()) return;
    setExpanded((prev) => !prev);
  };
  return createComponent2(Show, {
    get when() {
      return content();
    },
    get children() {
      var _el$ = createElement("box"), _el$2 = createElement("box"), _el$3 = createElement("box");
      insertNode(_el$, _el$2);
      setProp(_el$, "paddingLeft", 3);
      setProp(_el$, "flexDirection", "column");
      setProp(_el$, "flexShrink", 0);
      insertNode(_el$2, _el$3);
      setProp(_el$3, "onMouseUp", toggle);
      insert(_el$3, createComponent2(ReasoningHeader, {
        get toggleable() {
          return inMinimal();
        },
        get open() {
          return !inMinimal() || expanded();
        },
        get done() {
          return isDone();
        },
        get title() {
          return memo2(() => !!(inMinimal() && !expanded()))() ? summary().title : null;
        },
        get duration() {
          return memo2(() => !!isDone())() ? duration(duration$1()) : void 0;
        }
      }));
      insert(_el$, createComponent2(Show, {
        get when() {
          return !inMinimal() || expanded();
        },
        get children() {
          var _el$4 = createElement("box"), _el$5 = createElement("box");
          insertNode(_el$4, _el$5);
          setProp(_el$4, "marginTop", 1);
          setProp(_el$5, "border", ["left"]);
          insert(_el$5, createComponent2(ReasoningBody, {
            get content() {
              return content();
            },
            get streaming() {
              return !isDone();
            },
            sourceStreaming: true
          }));
          effect((_p$) => {
            var _v$ = SplitBorder.customBorderChars, _v$2 = theme.decrease(theme.background.base), _v$3 = inMinimal() ? 3 : 1;
            _v$ !== _p$.e && (_p$.e = setProp(_el$5, "customBorderChars", _v$, _p$.e));
            _v$2 !== _p$.t && (_p$.t = setProp(_el$5, "borderColor", _v$2, _p$.t));
            _v$3 !== _p$.a && (_p$.a = setProp(_el$5, "paddingLeft", _v$3, _p$.a));
            return _p$;
          }, {
            e: void 0,
            t: void 0,
            a: void 0
          });
          return _el$4;
        }
      }), null);
      effect((_p$) => {
        var _v$4 = !inMinimal() || expanded() ? ["left"] : void 0, _v$5 = SplitBorder.customBorderChars, _v$6 = theme.decrease(theme.background.base), _v$7 = !inMinimal() || expanded() ? 1 : 0;
        _v$4 !== _p$.e && (_p$.e = setProp(_el$2, "border", _v$4, _p$.e));
        _v$5 !== _p$.t && (_p$.t = setProp(_el$2, "customBorderChars", _v$5, _p$.t));
        _v$6 !== _p$.a && (_p$.a = setProp(_el$2, "borderColor", _v$6, _p$.a));
        _v$7 !== _p$.o && (_p$.o = setProp(_el$2, "paddingLeft", _v$7, _p$.o));
        return _p$;
      }, {
        e: void 0,
        t: void 0,
        a: void 0,
        o: void 0
      });
      return _el$;
    }
  });
}
function ReasoningBody(props) {
  const ctx = use();
  const theme = useTheme();
  const {
    currentSyntax: syntax
  } = useThemes();
  const renderer = useRenderer();
  const thinkingSyntax = createSyntaxStyleMemo(() => generateThinkingSyntax(syntax(), theme.text.muted, renderer.nativeScene));
  return createComponent2(Show, {
    get when() {
      return ctx.markdownMode() === "rendered";
    },
    get fallback() {
      return (() => {
        var _el$7 = createElement("code");
        setProp(_el$7, "filetype", "markdown");
        setProp(_el$7, "drawUnstyledText", false);
        setProp(_el$7, "conceal", false);
        effect((_p$) => {
          var _v$11 = props.sourceStreaming, _v$12 = thinkingSyntax(), _v$13 = props.content, _v$14 = theme.text.muted;
          _v$11 !== _p$.e && (_p$.e = setProp(_el$7, "streaming", _v$11, _p$.e));
          _v$12 !== _p$.t && (_p$.t = setProp(_el$7, "syntaxStyle", _v$12, _p$.t));
          _v$13 !== _p$.a && (_p$.a = setProp(_el$7, "content", _v$13, _p$.a));
          _v$14 !== _p$.o && (_p$.o = setProp(_el$7, "fg", _v$14, _p$.o));
          return _p$;
        }, {
          e: void 0,
          t: void 0,
          a: void 0,
          o: void 0
        });
        return _el$7;
      })();
    },
    get children() {
      var _el$6 = createElement("markdown");
      setProp(_el$6, "conceal", true);
      effect((_p$) => {
        var _v$8 = props.streaming, _v$9 = thinkingSyntax(), _v$0 = props.content, _v$1 = {
          style: "grid",
          cellPaddingX: 1,
          borderColor: theme.border.base
        }, _v$10 = theme.text.muted;
        _v$8 !== _p$.e && (_p$.e = setProp(_el$6, "streaming", _v$8, _p$.e));
        _v$9 !== _p$.t && (_p$.t = setProp(_el$6, "syntaxStyle", _v$9, _p$.t));
        _v$0 !== _p$.a && (_p$.a = setProp(_el$6, "content", _v$0, _p$.a));
        _v$1 !== _p$.o && (_p$.o = setProp(_el$6, "tableOptions", _v$1, _p$.o));
        _v$10 !== _p$.i && (_p$.i = setProp(_el$6, "fg", _v$10, _p$.i));
        return _p$;
      }, {
        e: void 0,
        t: void 0,
        a: void 0,
        o: void 0,
        i: void 0
      });
      return _el$6;
    }
  });
}
function reasoningContent(part) {
  return part.text.replace("[REDACTED]", "").trim();
}
function ReasoningHeader(props) {
  const theme = useTheme();
  const fg = () => props.open ? RGBA2.fromValues(theme.text.feedback.warning.base.r, theme.text.feedback.warning.base.g, theme.text.feedback.warning.base.b, 0.6) : theme.text.feedback.warning.base;
  return createComponent2(Switch, {
    get children() {
      return [createComponent2(Match, {
        get when() {
          return !props.done;
        },
        get children() {
          var _el$8 = createElement("box");
          setProp(_el$8, "flexDirection", "row");
          insert(_el$8, createComponent2(Spinner, {
            get color() {
              return fg();
            },
            get children() {
              return memo2(() => !!props.title)() ? "Thinking: " + props.title : "Thinking";
            }
          }));
          return _el$8;
        }
      }), createComponent2(Match, {
        when: true,
        get children() {
          var _el$9 = createElement("text"), _el$1 = createElement("span");
          insertNode(_el$9, _el$1);
          setProp(_el$9, "wrapMode", "none");
          insert(_el$9, createComponent2(Show, {
            get when() {
              return props.toggleable;
            },
            get children() {
              var _el$0 = createElement("span");
              insert(_el$0, () => props.open ? "- " : "+ ");
              return _el$0;
            }
          }), _el$1);
          insertNode(_el$1, createTextNode(`Thought`));
          insert(_el$9, createComponent2(Show, {
            get when() {
              return props.title || props.duration;
            },
            get children() {
              var _el$11 = createElement("span");
              insertNode(_el$11, createTextNode(`: `));
              return _el$11;
            }
          }), null);
          insert(_el$9, createComponent2(Show, {
            get when() {
              return props.title;
            },
            get children() {
              var _el$13 = createElement("span");
              insert(_el$13, () => props.title);
              return _el$13;
            }
          }), null);
          insert(_el$9, createComponent2(Show, {
            get when() {
              return props.duration;
            },
            get children() {
              var _el$14 = createElement("span");
              insert(_el$14, () => props.title ? " · " : "", null);
              insert(_el$14, () => props.duration, null);
              return _el$14;
            }
          }), null);
          effect((_$p) => setProp(_el$9, "fg", fg(), _$p));
          return _el$9;
        }
      })];
    }
  });
}
function TextPart(props) {
  const ctx = use();
  const theme = useTheme();
  const {
    currentSyntax: syntax
  } = useThemes();
  const plugins = usePlugin();
  const links = useSessionLinks();
  const find = useFindHighlight(() => ({
    messageID: props.message.id,
    partID: props.partID,
    text: props.part.text.trim()
  }));
  return createComponent2(Show, {
    get when() {
      return props.part.text.trim();
    },
    get children() {
      var _el$15 = createElement("box"), _el$16 = createElement("markdown");
      insertNode(_el$15, _el$16);
      setProp(_el$15, "paddingLeft", 3);
      setProp(_el$15, "flexShrink", 0);
      use$1((renderable) => {
        links(renderable);
        find(renderable);
      }, _el$16);
      effect((_p$) => {
        var _v$15 = syntax(), _v$16 = plugins.markdown(), _v$17 = props.part.text.trim(), _v$18 = props.message.time.completed === void 0, _v$19 = {
          style: "grid",
          cellPaddingX: 1,
          borderColor: theme.border.base
        }, _v$20 = ctx.markdownMode() === "rendered", _v$21 = theme.markdown.text, _v$22 = theme.background.base;
        _v$15 !== _p$.e && (_p$.e = setProp(_el$16, "syntaxStyle", _v$15, _p$.e));
        _v$16 !== _p$.t && (_p$.t = setProp(_el$16, "renderBlock", _v$16, _p$.t));
        _v$17 !== _p$.a && (_p$.a = setProp(_el$16, "content", _v$17, _p$.a));
        _v$18 !== _p$.o && (_p$.o = setProp(_el$16, "streaming", _v$18, _p$.o));
        _v$19 !== _p$.i && (_p$.i = setProp(_el$16, "tableOptions", _v$19, _p$.i));
        _v$20 !== _p$.n && (_p$.n = setProp(_el$16, "conceal", _v$20, _p$.n));
        _v$21 !== _p$.s && (_p$.s = setProp(_el$16, "fg", _v$21, _p$.s));
        _v$22 !== _p$.h && (_p$.h = setProp(_el$16, "bg", _v$22, _p$.h));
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
      return _el$15;
    }
  });
}
function InlineToolRow(props) {
  return (() => {
    var _el$17 = createElement("box");
    setProp(_el$17, "paddingLeft", 3);
    insert(_el$17, createComponent2(Switch, {
      get children() {
        return [createComponent2(Match, {
          get when() {
            return props.spinner;
          },
          get children() {
            return createComponent2(Show, {
              get when() {
                return props.status;
              },
              get fallback() {
                return createComponent2(Spinner, {
                  get color() {
                    return props.color;
                  },
                  get children() {
                    return props.children;
                  }
                });
              },
              children: (status) => (() => {
                var _el$22 = createElement("box");
                setProp(_el$22, "flexDirection", "row");
                setProp(_el$22, "gap", 1);
                insert(_el$22, createComponent2(Spinner, {
                  get color() {
                    return props.color;
                  }
                }), null);
                insert(_el$22, createComponent2(InlineToolLabel, {
                  get color() {
                    return props.color;
                  },
                  get status() {
                    return status();
                  },
                  get children() {
                    return props.children;
                  }
                }), null);
                return _el$22;
              })()
            });
          }
        }), createComponent2(Match, {
          when: true,
          get children() {
            return createComponent2(Show, {
              get fallback() {
                return createComponent2(Spinner, {
                  get color() {
                    return props.color;
                  },
                  get children() {
                    return props.pending;
                  }
                });
              },
              get when() {
                return props.complete || props.failed;
              },
              get children() {
                var _el$18 = createElement("box"), _el$19 = createElement("text");
                insertNode(_el$18, _el$19);
                setProp(_el$18, "flexDirection", "row");
                setProp(_el$19, "width", 2);
                insert(_el$19, () => props.icon);
                insert(_el$18, createComponent2(Show, {
                  get when() {
                    return props.status;
                  },
                  get fallback() {
                    return (() => {
                      var _el$23 = createElement("text");
                      setProp(_el$23, "flexGrow", 1);
                      insert(_el$23, (() => {
                        var _c$ = memo2(() => !!(props.failed && !props.complete));
                        return () => _c$() ? props.failure ?? props.children : props.children;
                      })());
                      effect((_p$) => {
                        var _v$28 = props.failed ? props.errorColor : props.color, _v$29 = props.denied ? TextAttributes2.STRIKETHROUGH : void 0;
                        _v$28 !== _p$.e && (_p$.e = setProp(_el$23, "fg", _v$28, _p$.e));
                        _v$29 !== _p$.t && (_p$.t = setProp(_el$23, "attributes", _v$29, _p$.t));
                        return _p$;
                      }, {
                        e: void 0,
                        t: void 0
                      });
                      return _el$23;
                    })();
                  },
                  children: (status) => createComponent2(InlineToolLabel, {
                    get color() {
                      return memo2(() => !!props.failed)() ? props.errorColor : props.color;
                    },
                    get denied() {
                      return props.denied;
                    },
                    get status() {
                      return status();
                    },
                    get children() {
                      return memo2(() => !!(props.failed && !props.complete))() ? props.failure ?? props.children : props.children;
                    }
                  })
                }), null);
                effect((_p$) => {
                  var _v$23 = props.failed ? props.errorColor : props.iconColor ?? props.color, _v$24 = props.denied ? TextAttributes2.STRIKETHROUGH : void 0;
                  _v$23 !== _p$.e && (_p$.e = setProp(_el$19, "fg", _v$23, _p$.e));
                  _v$24 !== _p$.t && (_p$.t = setProp(_el$19, "attributes", _v$24, _p$.t));
                  return _p$;
                }, {
                  e: void 0,
                  t: void 0
                });
                return _el$18;
              }
            });
          }
        })];
      }
    }), null);
    insert(_el$17, createComponent2(Show, {
      get when() {
        return memo2(() => !!props.failed)() && props.errorExpanded;
      },
      get children() {
        var _el$20 = createElement("box"), _el$21 = createElement("text");
        insertNode(_el$20, _el$21);
        setProp(_el$20, "paddingLeft", 2);
        insert(_el$21, () => props.error);
        effect((_$p) => setProp(_el$21, "fg", props.errorColor, _$p));
        return _el$20;
      }
    }), null);
    effect((_p$) => {
      var _v$25 = props.onMouseOver, _v$26 = props.onMouseOut, _v$27 = props.onMouseUp;
      _v$25 !== _p$.e && (_p$.e = setProp(_el$17, "onMouseOver", _v$25, _p$.e));
      _v$26 !== _p$.t && (_p$.t = setProp(_el$17, "onMouseOut", _v$26, _p$.t));
      _v$27 !== _p$.a && (_p$.a = setProp(_el$17, "onMouseUp", _v$27, _p$.a));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0
    });
    return _el$17;
  })();
}
function InlineToolLabel(props) {
  return (() => {
    var _el$24 = createElement("box"), _el$25 = createElement("text");
    insertNode(_el$24, _el$25);
    setProp(_el$24, "flexDirection", "row");
    setProp(_el$24, "flexWrap", "wrap");
    setProp(_el$24, "columnGap", 1);
    setProp(_el$24, "flexGrow", 1);
    setProp(_el$25, "maxWidth", "100%");
    setProp(_el$25, "flexShrink", 0);
    insert(_el$25, () => props.children);
    insert(_el$24, () => props.status, null);
    effect((_p$) => {
      var _v$30 = props.color, _v$31 = props.denied ? TextAttributes2.STRIKETHROUGH : void 0;
      _v$30 !== _p$.e && (_p$.e = setProp(_el$25, "fg", _v$30, _p$.e));
      _v$31 !== _p$.t && (_p$.t = setProp(_el$25, "attributes", _v$31, _p$.t));
      return _p$;
    }, {
      e: void 0,
      t: void 0
    });
    return _el$24;
  })();
}

export { INLINE_TOOL_ICON_WIDTH, InlineToolRow, ReasoningBody, ReasoningPart, TextPart, reasoningContent, toolDisplay };
