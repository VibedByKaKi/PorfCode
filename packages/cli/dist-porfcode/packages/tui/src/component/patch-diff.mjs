import { createComponent as createComponent2, createElement, insertNode, setProp, insert, effect, use, spread, mergeProps as mergeProps3, useRenderer, memo as memo2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { splitProps, createMemo, Show, For, createSignal, batch, onCleanup } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { splitPatchHunks, splitAddedPatch } from '../util/diff.mjs';
import { CodeRenderable2, getTreeSitterClient2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';

const VIRTUAL_MIN_LINES = 3e3;
const VIRTUAL_CHUNK_LINES = 128;
function PatchDiff(props) {
  const [local, diffProps] = splitProps(props, ["diff", "hunkFg", "lineNumberBg", "ref", "scroll", "gutterPadding"]);
  const hunks = createMemo(() => splitPatchHunks(local.diff));
  const chunks = createMemo(() => {
    if (!local.scroll) return;
    const result = splitAddedPatch(local.diff, VIRTUAL_CHUNK_LINES);
    return result && lineCount(result) > VIRTUAL_MIN_LINES ? result : void 0;
  });
  const gutter = createMemo(() => {
    const items = chunks();
    const paddingLeft = 1 + (local.gutterPadding ?? 0);
    if (items) return {
      paddingLeft,
      minDigits: String(lineCount(items)).length
    };
    const last = [...local.diff.matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)].flatMap((match) => [Number(match[1]) + Number(match[2] ?? 1) - 1, Number(match[3]) + Number(match[4] ?? 1) - 1]);
    return {
      paddingLeft,
      minDigits: String(Math.max(1, ...last)).length
    };
  });
  const nodes = /* @__PURE__ */ new Map();
  let virtualRoot;
  local.ref?.({
    hunks: () => {
      if (chunks()) return virtualRoot && !virtualRoot.isDestroyed ? [virtualRoot] : [];
      return [...nodes.entries()].sort(([left], [right]) => left - right).map(([, node]) => node).filter((node) => !node.isDestroyed);
    }
  });
  const register = (index, node) => {
    nodes.set(index, node);
    onCleanup(() => nodes.delete(index));
  };
  return createComponent2(Show, {
    get when() {
      return chunks();
    },
    get fallback() {
      return createComponent2(For, {
        get each() {
          return hunks();
        },
        children: (hunk, index) => [createComponent2(Show, {
          get when() {
            return index() > 0;
          },
          get children() {
            var _el$ = createElement("box"), _el$2 = createElement("text");
            insertNode(_el$, _el$2);
            setProp(_el$, "width", "100%");
            setProp(_el$, "height", 1);
            insert(_el$2, () => ` ${hunk.header ?? ""}`);
            effect((_p$) => {
              var _v$ = local.lineNumberBg, _v$2 = local.hunkFg, _v$3 = local.lineNumberBg;
              _v$ !== _p$.e && (_p$.e = setProp(_el$, "backgroundColor", _v$, _p$.e));
              _v$2 !== _p$.t && (_p$.t = setProp(_el$2, "fg", _v$2, _p$.t));
              _v$3 !== _p$.a && (_p$.a = setProp(_el$2, "bg", _v$3, _p$.a));
              return _p$;
            }, {
              e: void 0,
              t: void 0,
              a: void 0
            });
            return _el$;
          }
        }), (() => {
          var _el$3 = createElement("diff");
          use((node) => register(index(), node), _el$3);
          spread(_el$3, mergeProps3(diffProps, {
            get diff() {
              return hunk.patch;
            },
            get minHeight() {
              return hunk.rows;
            },
            get lineNumberBg() {
              return local.lineNumberBg;
            },
            get gutter() {
              return gutter();
            }
          }), false);
          return _el$3;
        })()]
      });
    },
    children: (items) => createComponent2(VirtualAddedPatch, {
      get chunks() {
        return items();
      },
      get scroll() {
        return local.scroll;
      },
      diffProps,
      get lineNumberBg() {
        return local.lineNumberBg;
      },
      get gutter() {
        return gutter();
      },
      register,
      registerRoot: (root) => virtualRoot = root
    })
  });
}
function VirtualAddedPatch(props) {
  const renderer = useRenderer();
  const [first, setFirst] = createSignal(0);
  const [last, setLast] = createSignal(0);
  const contents = createMemo(() => props.chunks.map((chunk) => chunk.lines.map((line) => line.slice(1)).join("\n")));
  const offsets = createMemo(() => contents().map((_, index, all) => all.slice(0, index).reduce((sum, content) => sum + content.length + 1, 0)));
  const fileHighlights = createMemo(() => {
    const filetype = props.diffProps.filetype;
    if (!filetype) return;
    return getTreeSitterClient2().highlightOnce(contents().join("\n"), filetype).then((result) => result.highlights).catch(() => void 0);
  });
  const chunkHighlights = (index) => async () => {
    const all = await fileHighlights();
    if (!all) return;
    const start = offsets()[index];
    const end = start + contents()[index].length;
    return all.flatMap((highlight) => highlight[0] < end && highlight[1] > start ? [[Math.max(highlight[0], start) - start, Math.min(highlight[1], end) - start, highlight[2], highlight[3]]] : []);
  };
  return (() => {
    var _el$4 = createElement("box");
    use((root) => {
      props.registerRoot(root);
      root.onLifecyclePass = () => {
        const scroll = props.scroll();
        if (!scroll) return;
        const top = scroll.scrollTop - (root.y - scroll.content.y);
        batch(() => {
          setFirst(Math.floor(top / VIRTUAL_CHUNK_LINES));
          setLast(Math.floor((top + scroll.viewport.height) / VIRTUAL_CHUNK_LINES));
        });
      };
      renderer.registerLifecyclePass(root);
      onCleanup(() => renderer.unregisterLifecyclePass(root));
    }, _el$4);
    setProp(_el$4, "width", "100%");
    insert(_el$4, createComponent2(For, {
      get each() {
        return props.chunks;
      },
      children: (chunk, index) => createComponent2(Show, {
        get when() {
          return memo2(() => index() >= first() - 1)() && index() <= last() + 1;
        },
        get fallback() {
          return (() => {
            var _el$6 = createElement("box");
            effect((_$p) => setProp(_el$6, "height", chunk.rows, _$p));
            return _el$6;
          })();
        },
        get children() {
          var _el$5 = createElement("diff");
          use((node) => {
            props.register(index(), node);
            queueMicrotask(() => {
              const code = findCode(node);
              if (code) code.onHighlight = chunkHighlights(index());
            });
          }, _el$5);
          spread(_el$5, mergeProps3(() => props.diffProps, {
            get diff() {
              return chunk.patch;
            },
            "wrapMode": "none",
            get height() {
              return chunk.rows;
            },
            get lineNumberBg() {
              return props.lineNumberBg;
            },
            get gutter() {
              return props.gutter;
            }
          }), false);
          return _el$5;
        }
      })
    }));
    return _el$4;
  })();
}
function findCode(node) {
  if (node instanceof CodeRenderable2) return node;
  return node.getChildren().reduce((found, child) => found ?? findCode(child), void 0);
}
function lineCount(chunks) {
  return chunks.reduce((count, chunk) => count + chunk.rows, 0);
}

export { PatchDiff };
