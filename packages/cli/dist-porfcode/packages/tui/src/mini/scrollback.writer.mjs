import { createScrollbackWriter, createComponent as createComponent2, useRenderer, createElement, insertNode, setProp, insert, effect, use, memo as memo2, createTextNode } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { onCleanup, createMemo, Switch, Match, For } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { entryBody, entryFlags } from './entry.body.mjs';
import { monoMarkdownRenderable, monoMarkdownTableOptions } from './mono.mjs';
import { entrySyntax, entryLook, entryColor } from './scrollback.shared.mjs';
import { toolStructuredFinal, toolFiletype } from './tool.mjs';
import { RUN_THEME_FALLBACK, transparent } from './theme.mjs';
import { todoMarker } from '../util/todo.mjs';
import { PatchDiff } from '../component/patch-diff.mjs';
import { TextRenderable2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';
import { TextAttributes2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function entryGroupKey(commit) {
  if (!commit.partID) {
    return void 0;
  }
  const part = `${commit.messageID ?? ""}\0${commit.partID}`;
  if (toolStructuredFinal(commit)) {
    return `tool:${part}:final`;
  }
  return `${commit.kind}:${part}`;
}
function sameEntryGroup(left, right) {
  if (!left) {
    return false;
  }
  const current = entryGroupKey(left);
  const next = entryGroupKey(right);
  return Boolean(current && next && current === next);
}
function entryLayout(commit, body = entryBody(commit)) {
  if (commit.image) return "block";
  if (commit.kind === "tool") {
    if (body.type === "structured" || body.type === "markdown") {
      return "block";
    }
    if (commit.phase === "progress" && commit.toolState === "completed" && body.type === "text" && body.content.includes("\n")) {
      return "block";
    }
    return "inline";
  }
  return "block";
}
function separatorRows(prev, next, body = entryBody(next)) {
  if (!prev || sameEntryGroup(prev, next)) {
    return 0;
  }
  if (entryLayout(prev) === "inline" && entryLayout(next, body) === "inline") {
    return 0;
  }
  return 1;
}
function RunEntryContent(props) {
  const renderer = useRenderer();
  const borrowers = [];
  let fallback;
  const theme = createMemo(() => props.theme ?? RUN_THEME_FALLBACK);
  const body = createMemo(() => props.body ?? entryBody(props.commit, props.opts));
  const style = createMemo(() => entryLook(props.commit, theme().entry));
  const syntax = () => theme().block.syntax ?? (fallback ??= entrySyntax(RUN_THEME_FALLBACK, renderer.nativeScene));
  onCleanup(() => {
    if (!fallback) return;
    borrowers.forEach((node) => node.destroyRecursively());
    fallback.destroy();
  });
  const color = createMemo(() => entryColor(props.commit, theme()));
  const suppressBackgrounds = createMemo(() => props.opts?.suppressBackgrounds === true);
  const diffBg = (color2) => suppressBackgrounds() ? transparent : color2;
  const streaming = createMemo(() => props.commit.phase === "progress");
  const text = createMemo(() => {
    const next = body();
    return next.type === "text" ? next : void 0;
  });
  const code = createMemo(() => {
    const next = body();
    return next.type === "code" ? next : void 0;
  });
  const structured = createMemo(() => {
    const next = body();
    return next.type === "structured" ? next.snapshot : void 0;
  });
  const markdown = createMemo(() => {
    const next = body();
    return next.type === "markdown" ? next : void 0;
  });
  const code_snapshot = createMemo(() => {
    const next = structured();
    return next?.kind === "code" ? next : void 0;
  });
  const diff_snapshot = createMemo(() => {
    const next = structured();
    return next?.kind === "diff" ? next : void 0;
  });
  const task_snapshot = createMemo(() => {
    const next = structured();
    return next?.kind === "task" ? next : void 0;
  });
  const todo_snapshot = createMemo(() => {
    const next = structured();
    return next?.kind === "todo" ? next : void 0;
  });
  const todoColor = (status) => {
    if (status === "in_progress") return theme().block.warning;
    if (status === "cancelled") return theme().block.faint;
    return theme().block.muted;
  };
  const question_snapshot = createMemo(() => {
    const next = structured();
    return next?.kind === "question" ? next : void 0;
  });
  return createComponent2(Switch, {
    fallback: null,
    get children() {
      return [createComponent2(Match, {
        get when() {
          return props.commit.compaction;
        },
        get children() {
          var _el$ = createElement("box"), _el$2 = createElement("box"), _el$3 = createElement("box"), _el$4 = createElement("text"), _el$5 = createElement("box");
          insertNode(_el$, _el$2);
          insertNode(_el$, _el$3);
          insertNode(_el$, _el$5);
          setProp(_el$, "width", "100%");
          setProp(_el$, "flexDirection", "row");
          setProp(_el$, "alignItems", "center");
          setProp(_el$2, "border", ["top"]);
          setProp(_el$2, "flexGrow", 1);
          insertNode(_el$3, _el$4);
          setProp(_el$3, "paddingLeft", 1);
          setProp(_el$3, "paddingRight", 1);
          insert(_el$4, () => props.commit.text);
          setProp(_el$5, "border", ["top"]);
          setProp(_el$5, "flexGrow", 1);
          effect((_p$) => {
            var _v$ = theme().block.muted, _v$2 = theme().block.muted, _v$3 = theme().block.muted;
            _v$ !== _p$.e && (_p$.e = setProp(_el$2, "borderColor", _v$, _p$.e));
            _v$2 !== _p$.t && (_p$.t = setProp(_el$4, "fg", _v$2, _p$.t));
            _v$3 !== _p$.a && (_p$.a = setProp(_el$5, "borderColor", _v$3, _p$.a));
            return _p$;
          }, {
            e: void 0,
            t: void 0,
            a: void 0
          });
          return _el$;
        }
      }), createComponent2(Match, {
        get when() {
          return text();
        },
        get children() {
          var _el$6 = createElement("text");
          setProp(_el$6, "width", "100%");
          setProp(_el$6, "wrapMode", "word");
          insert(_el$6, () => text().content);
          effect((_p$) => {
            var _v$4 = style().fg, _v$5 = style().attrs;
            _v$4 !== _p$.e && (_p$.e = setProp(_el$6, "fg", _v$4, _p$.e));
            _v$5 !== _p$.t && (_p$.t = setProp(_el$6, "attributes", _v$5, _p$.t));
            return _p$;
          }, {
            e: void 0,
            t: void 0
          });
          return _el$6;
        }
      }), createComponent2(Match, {
        get when() {
          return code();
        },
        get children() {
          var _el$7 = createElement("code");
          use((node) => borrowers.push(node), _el$7);
          setProp(_el$7, "width", "100%");
          setProp(_el$7, "wrapMode", "word");
          setProp(_el$7, "drawUnstyledText", false);
          effect((_p$) => {
            var _v$6 = code().filetype, _v$7 = streaming(), _v$8 = syntax(), _v$9 = code().content, _v$0 = color();
            _v$6 !== _p$.e && (_p$.e = setProp(_el$7, "filetype", _v$6, _p$.e));
            _v$7 !== _p$.t && (_p$.t = setProp(_el$7, "streaming", _v$7, _p$.t));
            _v$8 !== _p$.a && (_p$.a = setProp(_el$7, "syntaxStyle", _v$8, _p$.a));
            _v$9 !== _p$.o && (_p$.o = setProp(_el$7, "content", _v$9, _p$.o));
            _v$0 !== _p$.i && (_p$.i = setProp(_el$7, "fg", _v$0, _p$.i));
            return _p$;
          }, {
            e: void 0,
            t: void 0,
            a: void 0,
            o: void 0,
            i: void 0
          });
          return _el$7;
        }
      }), createComponent2(Match, {
        get when() {
          return code_snapshot();
        },
        get children() {
          var _el$8 = createElement("box"), _el$9 = createElement("text"), _el$0 = createElement("box"), _el$1 = createElement("line_number"), _el$10 = createElement("code");
          insertNode(_el$8, _el$9);
          insertNode(_el$8, _el$0);
          setProp(_el$8, "width", "100%");
          setProp(_el$8, "flexDirection", "column");
          setProp(_el$8, "gap", 1);
          setProp(_el$9, "width", "100%");
          setProp(_el$9, "wrapMode", "word");
          insert(_el$9, () => code_snapshot().title);
          insertNode(_el$0, _el$1);
          setProp(_el$0, "width", "100%");
          setProp(_el$0, "paddingLeft", 1);
          insertNode(_el$1, _el$10);
          setProp(_el$1, "width", "100%");
          setProp(_el$1, "minWidth", 3);
          setProp(_el$1, "paddingRight", 1);
          use((node) => borrowers.push(node), _el$10);
          setProp(_el$10, "width", "100%");
          setProp(_el$10, "wrapMode", "char");
          setProp(_el$10, "streaming", false);
          effect((_p$) => {
            var _v$1 = theme().block.muted, _v$10 = theme().block.muted, _v$11 = toolFiletype(code_snapshot().file), _v$12 = syntax(), _v$13 = code_snapshot().content, _v$14 = theme().block.text;
            _v$1 !== _p$.e && (_p$.e = setProp(_el$9, "fg", _v$1, _p$.e));
            _v$10 !== _p$.t && (_p$.t = setProp(_el$1, "fg", _v$10, _p$.t));
            _v$11 !== _p$.a && (_p$.a = setProp(_el$10, "filetype", _v$11, _p$.a));
            _v$12 !== _p$.o && (_p$.o = setProp(_el$10, "syntaxStyle", _v$12, _p$.o));
            _v$13 !== _p$.i && (_p$.i = setProp(_el$10, "content", _v$13, _p$.i));
            _v$14 !== _p$.n && (_p$.n = setProp(_el$10, "fg", _v$14, _p$.n));
            return _p$;
          }, {
            e: void 0,
            t: void 0,
            a: void 0,
            o: void 0,
            i: void 0,
            n: void 0
          });
          return _el$8;
        }
      }), createComponent2(Match, {
        get when() {
          return diff_snapshot();
        },
        get children() {
          var _el$11 = createElement("box");
          setProp(_el$11, "width", "100%");
          setProp(_el$11, "flexDirection", "column");
          setProp(_el$11, "gap", 1);
          insert(_el$11, () => diff_snapshot().items.map((item) => (() => {
            var _el$23 = createElement("box"), _el$24 = createElement("text");
            insertNode(_el$23, _el$24);
            setProp(_el$23, "width", "100%");
            setProp(_el$23, "flexDirection", "column");
            setProp(_el$23, "gap", 1);
            setProp(_el$24, "width", "100%");
            setProp(_el$24, "wrapMode", "word");
            insert(_el$24, () => item.title);
            insert(_el$23, (() => {
              var _c$3 = memo2(() => !!item.diff.trim());
              return () => _c$3() ? (() => {
                var _el$25 = createElement("box");
                use((node) => borrowers.push(node), _el$25);
                setProp(_el$25, "width", "100%");
                setProp(_el$25, "paddingLeft", 1);
                insert(_el$25, createComponent2(PatchDiff, {
                  get diff() {
                    return item.diff;
                  },
                  get hunkFg() {
                    return theme().block.diffLineNumber;
                  },
                  view: "unified",
                  get filetype() {
                    return toolFiletype(item.file);
                  },
                  get syntaxStyle() {
                    return syntax();
                  },
                  showLineNumbers: true,
                  width: "100%",
                  wrapMode: "word",
                  get fg() {
                    return theme().block.text;
                  },
                  get addedBg() {
                    return diffBg(theme().block.diffAddedBg);
                  },
                  get removedBg() {
                    return diffBg(theme().block.diffRemovedBg);
                  },
                  get contextBg() {
                    return diffBg(theme().block.diffContextBg);
                  },
                  get addedSignColor() {
                    return theme().block.diffHighlightAdded;
                  },
                  get removedSignColor() {
                    return theme().block.diffHighlightRemoved;
                  },
                  get lineNumberFg() {
                    return theme().block.diffLineNumber;
                  },
                  get lineNumberBg() {
                    return diffBg(theme().block.diffContextBg);
                  },
                  get addedLineNumberBg() {
                    return diffBg(theme().block.diffAddedLineNumberBg);
                  },
                  get removedLineNumberBg() {
                    return diffBg(theme().block.diffRemovedLineNumberBg);
                  }
                }));
                return _el$25;
              })() : (() => {
                var _el$26 = createElement("text"), _el$27 = createTextNode(`-`), _el$28 = createTextNode(` line`);
                insertNode(_el$26, _el$27);
                insertNode(_el$26, _el$28);
                setProp(_el$26, "width", "100%");
                setProp(_el$26, "wrapMode", "word");
                insert(_el$26, () => item.deletions ?? 0, _el$28);
                insert(_el$26, () => item.deletions === 1 ? "" : "s", null);
                effect((_$p) => setProp(_el$26, "fg", theme().block.diffRemoved, _$p));
                return _el$26;
              })();
            })(), null);
            effect((_$p) => setProp(_el$24, "fg", theme().block.muted, _$p));
            return _el$23;
          })()));
          return _el$11;
        }
      }), createComponent2(Match, {
        get when() {
          return task_snapshot();
        },
        get children() {
          var _el$12 = createElement("box"), _el$13 = createElement("text"), _el$14 = createElement("box");
          insertNode(_el$12, _el$13);
          insertNode(_el$12, _el$14);
          setProp(_el$12, "width", "100%");
          setProp(_el$12, "flexDirection", "column");
          setProp(_el$12, "gap", 1);
          setProp(_el$13, "width", "100%");
          setProp(_el$13, "wrapMode", "word");
          insert(_el$13, () => task_snapshot().title);
          setProp(_el$14, "width", "100%");
          setProp(_el$14, "flexDirection", "column");
          setProp(_el$14, "gap", 0);
          setProp(_el$14, "paddingLeft", 1);
          insert(_el$14, () => task_snapshot().rows.map((row) => (() => {
            var _el$29 = createElement("text");
            setProp(_el$29, "width", "100%");
            setProp(_el$29, "wrapMode", "word");
            insert(_el$29, row);
            effect((_$p) => setProp(_el$29, "fg", theme().block.text, _$p));
            return _el$29;
          })()), null);
          insert(_el$14, (() => {
            var _c$ = memo2(() => !!task_snapshot().tail);
            return () => _c$() ? (() => {
              var _el$30 = createElement("text");
              setProp(_el$30, "width", "100%");
              setProp(_el$30, "wrapMode", "word");
              insert(_el$30, () => task_snapshot().tail);
              effect((_$p) => setProp(_el$30, "fg", theme().block.muted, _$p));
              return _el$30;
            })() : null;
          })(), null);
          effect((_$p) => setProp(_el$13, "fg", theme().block.muted, _$p));
          return _el$12;
        }
      }), createComponent2(Match, {
        get when() {
          return todo_snapshot();
        },
        get children() {
          var _el$15 = createElement("box"), _el$16 = createElement("text"), _el$18 = createElement("box");
          insertNode(_el$15, _el$16);
          insertNode(_el$15, _el$18);
          setProp(_el$15, "width", "100%");
          setProp(_el$15, "flexDirection", "column");
          setProp(_el$15, "gap", 1);
          insertNode(_el$16, createTextNode(`# Todos`));
          setProp(_el$16, "width", "100%");
          setProp(_el$16, "wrapMode", "word");
          setProp(_el$18, "width", "100%");
          setProp(_el$18, "flexDirection", "column");
          setProp(_el$18, "gap", 0);
          insert(_el$18, () => todo_snapshot().items.map((item) => (() => {
            var _el$31 = createElement("box"), _el$32 = createElement("text"), _el$33 = createTextNode(` `), _el$34 = createElement("text");
            insertNode(_el$31, _el$32);
            insertNode(_el$31, _el$34);
            setProp(_el$31, "width", "100%");
            setProp(_el$31, "flexDirection", "row");
            setProp(_el$31, "gap", 0);
            insertNode(_el$32, _el$33);
            setProp(_el$32, "flexShrink", 0);
            insert(_el$32, () => todoMarker(item.status, props.opts?.mono === true), _el$33);
            setProp(_el$34, "flexGrow", 1);
            setProp(_el$34, "flexShrink", 1);
            setProp(_el$34, "minWidth", 0);
            setProp(_el$34, "wrapMode", "word");
            insert(_el$34, () => item.content);
            effect((_p$) => {
              var _v$15 = todoColor(item.status), _v$16 = todoColor(item.status), _v$17 = item.status === "cancelled" ? TextAttributes2.STRIKETHROUGH : void 0;
              _v$15 !== _p$.e && (_p$.e = setProp(_el$32, "fg", _v$15, _p$.e));
              _v$16 !== _p$.t && (_p$.t = setProp(_el$34, "fg", _v$16, _p$.t));
              _v$17 !== _p$.a && (_p$.a = setProp(_el$34, "attributes", _v$17, _p$.a));
              return _p$;
            }, {
              e: void 0,
              t: void 0,
              a: void 0
            });
            return _el$31;
          })()));
          effect((_$p) => setProp(_el$16, "fg", theme().block.muted, _$p));
          return _el$15;
        }
      }), createComponent2(Match, {
        get when() {
          return question_snapshot();
        },
        get children() {
          var _el$19 = createElement("box"), _el$20 = createElement("text"), _el$22 = createElement("box");
          insertNode(_el$19, _el$20);
          insertNode(_el$19, _el$22);
          setProp(_el$19, "width", "100%");
          setProp(_el$19, "flexDirection", "column");
          setProp(_el$19, "gap", 1);
          insertNode(_el$20, createTextNode(`# Questions`));
          setProp(_el$20, "width", "100%");
          setProp(_el$20, "wrapMode", "word");
          setProp(_el$22, "width", "100%");
          setProp(_el$22, "flexDirection", "column");
          setProp(_el$22, "gap", 1);
          insert(_el$22, () => question_snapshot().items.map((item) => (() => {
            var _el$35 = createElement("box"), _el$36 = createElement("text"), _el$37 = createElement("text");
            insertNode(_el$35, _el$36);
            insertNode(_el$35, _el$37);
            setProp(_el$35, "width", "100%");
            setProp(_el$35, "flexDirection", "column");
            setProp(_el$35, "gap", 0);
            setProp(_el$36, "width", "100%");
            setProp(_el$36, "wrapMode", "word");
            insert(_el$36, () => item.question);
            setProp(_el$37, "width", "100%");
            setProp(_el$37, "wrapMode", "word");
            insert(_el$37, () => item.answer);
            effect((_p$) => {
              var _v$18 = theme().block.muted, _v$19 = theme().block.text;
              _v$18 !== _p$.e && (_p$.e = setProp(_el$36, "fg", _v$18, _p$.e));
              _v$19 !== _p$.t && (_p$.t = setProp(_el$37, "fg", _v$19, _p$.t));
              return _p$;
            }, {
              e: void 0,
              t: void 0
            });
            return _el$35;
          })()), null);
          insert(_el$22, (() => {
            var _c$2 = memo2(() => !!question_snapshot().tail);
            return () => _c$2() ? (() => {
              var _el$38 = createElement("text");
              setProp(_el$38, "width", "100%");
              setProp(_el$38, "wrapMode", "word");
              insert(_el$38, () => question_snapshot().tail);
              effect((_$p) => setProp(_el$38, "fg", theme().block.muted, _$p));
              return _el$38;
            })() : null;
          })(), null);
          effect((_$p) => setProp(_el$20, "fg", theme().block.muted, _$p));
          return _el$19;
        }
      }), createComponent2(Match, {
        get when() {
          return markdown();
        },
        get children() {
          return createComponent2(For, {
            get each() {
              return [props.opts?.mono === true];
            },
            children: (mono) => (() => {
              var _el$39 = createElement("markdown");
              use((renderable) => {
                borrowers.push(renderable);
                if (mono) monoMarkdownRenderable(renderable);
              }, _el$39);
              setProp(_el$39, "width", "100%");
              setProp(_el$39, "tableOptions", mono ? monoMarkdownTableOptions : {
                widthMode: "content"
              });
              effect((_p$) => {
                var _v$20 = syntax(), _v$21 = streaming(), _v$22 = markdown().content, _v$23 = color();
                _v$20 !== _p$.e && (_p$.e = setProp(_el$39, "syntaxStyle", _v$20, _p$.e));
                _v$21 !== _p$.t && (_p$.t = setProp(_el$39, "streaming", _v$21, _p$.t));
                _v$22 !== _p$.a && (_p$.a = setProp(_el$39, "content", _v$22, _p$.a));
                _v$23 !== _p$.o && (_p$.o = setProp(_el$39, "fg", _v$23, _p$.o));
                return _p$;
              }, {
                e: void 0,
                t: void 0,
                a: void 0,
                o: void 0
              });
              return _el$39;
            })()
          });
        }
      })];
    }
  });
}
function entryWriter(input) {
  return createScrollbackWriter((ctx) => {
    const theme = input.theme ?? RUN_THEME_FALLBACK;
    const syntax = entrySyntax(theme, ctx.renderContext.nativeScene);
    onCleanup(() => syntax.destroy());
    return createComponent2(RunEntryContent, {
      get commit() {
        return input.commit;
      },
      get body() {
        return input.body;
      },
      get theme() {
        return {
          ...theme,
          block: {
            ...theme.block,
            syntax
          }
        };
      },
      get opts() {
        return {
          ...input.opts,
          suppressBackgrounds: true
        };
      }
    });
  }, entryFlags(input.commit));
}
function spacerWriter() {
  return (ctx) => ({
    root: new TextRenderable2(ctx.renderContext, {
      width: Math.max(1, Math.trunc(ctx.width)),
      height: 1,
      content: ""
    }),
    width: Math.max(1, Math.trunc(ctx.width)),
    height: 1,
    startOnNewLine: true,
    trailingNewline: true
  });
}
function turnSummaryWriter(input) {
  return createScrollbackWriter(() => (() => {
    var _el$40 = createElement("box"), _el$41 = createElement("text"), _el$42 = createElement("span"), _el$43 = createElement("span"), _el$44 = createTextNode(` `), _el$45 = createTextNode(` `), _el$46 = createTextNode(` `), _el$47 = createTextNode(` `);
    insertNode(_el$40, _el$41);
    setProp(_el$40, "width", "100%");
    setProp(_el$40, "height", 1);
    insertNode(_el$41, _el$42);
    insertNode(_el$41, _el$43);
    setProp(_el$41, "wrapMode", "none");
    setProp(_el$41, "truncate", true);
    insert(_el$42, () => input.agent);
    insertNode(_el$43, _el$44);
    insertNode(_el$43, _el$45);
    insertNode(_el$43, _el$46);
    insertNode(_el$43, _el$47);
    insert(_el$43, () => input.mono ? "-" : "·", _el$45);
    insert(_el$43, () => input.model, _el$46);
    insert(_el$43, () => input.mono ? "-" : "·", _el$47);
    insert(_el$43, () => input.duration, null);
    effect((_p$) => {
      var _v$24 = {
        fg: input.theme.block.text
      }, _v$25 = {
        fg: input.theme.block.muted
      };
      _v$24 !== _p$.e && (_p$.e = setProp(_el$42, "style", _v$24, _p$.e));
      _v$25 !== _p$.t && (_p$.t = setProp(_el$43, "style", _v$25, _p$.t));
      return _p$;
    }, {
      e: void 0,
      t: void 0
    });
    return _el$40;
  })(), {
    startOnNewLine: true,
    trailingNewline: false
  });
}

export { RunEntryContent, entryGroupKey, entryWriter, sameEntryGroup, separatorRows, spacerWriter, turnSummaryWriter };
