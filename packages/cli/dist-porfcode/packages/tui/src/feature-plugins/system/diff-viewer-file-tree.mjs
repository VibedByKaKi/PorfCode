import { useRenderer, createElement, createTextNode, insertNode, setProp, insert, createComponent as createComponent2, effect, use } from '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { truncateFilePath } from '../../ui/file-path.mjs';
import { stringWidth } from '../../util/string-width.node.mjs';
import { useTheme } from '../../context/theme.mjs';
import { tint } from '../../theme/color.mjs';
import { createSignal, createMemo, createEffect, Show, Switch, Match, For } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { buildFileTree, flattenFileTree } from './diff-viewer-file-tree-utils.mjs';
import { MouseButton2 } from '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';
import { TextAttributes2 } from '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

const FILE_TREE_STATUS_WIDTH = 1;
function DiffViewerFileTree(props) {
  const renderer = useRenderer();
  const theme = useTheme();
  const [sourceHovered, setSourceHovered] = createSignal(false);
  const list = () => props.layout === "list";
  const tree = createMemo(() => buildFileTree(props.files));
  const rows = createMemo(() => list() ? flattenFileTree(tree()).filter((row) => row.fileIndex !== void 0) : flattenFileTree(tree(), props.expandedNodes));
  const faint = createMemo(() => tint(theme.text.muted, theme.background.raised.base, 0.45));
  const rail = createMemo(() => tint(theme.text.muted, theme.background.raised.base, 0.7));
  const reviewedCount = createMemo(() => props.files.filter((file) => props.reviewedFileNames?.has(file.file)).length);
  const contentWidth = () => Math.max(0, props.width - 4 - FILE_TREE_STATUS_WIDTH - 1);
  let scroll;
  createEffect(() => {
    const index = rows().findIndex((row) => row.fileIndex !== void 0 && row.fileIndex === props.selectedFileIndex);
    if (index === -1) return;
    const top = index * (list() ? 3 : 1);
    const height = list() ? 2 : 1;
    const scrollSelectedIntoView = () => scrollFileTreeRowIntoView(scroll, top, height);
    scrollSelectedIntoView();
    renderer.requestAnimationFrame(scrollSelectedIntoView);
  });
  return (() => {
    var _el$ = createElement("box"), _el$2 = createElement("box"), _el$3 = createElement("box"), _el$4 = createElement("box"), _el$5 = createElement("box"), _el$6 = createElement("text"), _el$8 = createElement("text"), _el$9 = createTextNode(`/`), _el$0 = createElement("scrollbox");
    insertNode(_el$, _el$2);
    insertNode(_el$, _el$3);
    setProp(_el$, "height", "100%");
    setProp(_el$, "minWidth", 0);
    setProp(_el$, "minHeight", 0);
    setProp(_el$, "flexShrink", 0);
    setProp(_el$, "flexDirection", "column");
    setProp(_el$2, "id", "diff-tree-top-edge");
    setProp(_el$2, "height", 1);
    setProp(_el$2, "flexShrink", 0);
    insertNode(_el$3, _el$4);
    insertNode(_el$3, _el$0);
    setProp(_el$3, "flexGrow", 1);
    setProp(_el$3, "minWidth", 0);
    setProp(_el$3, "minHeight", 0);
    setProp(_el$3, "paddingBottom", 1);
    setProp(_el$3, "paddingLeft", 2);
    setProp(_el$3, "paddingRight", 2);
    insertNode(_el$4, _el$5);
    insertNode(_el$4, _el$8);
    setProp(_el$4, "id", "diff-source-header");
    setProp(_el$4, "height", 1);
    setProp(_el$4, "flexShrink", 0);
    setProp(_el$4, "flexDirection", "row");
    setProp(_el$4, "marginBottom", 1);
    setProp(_el$4, "gap", 1);
    insertNode(_el$5, _el$6);
    setProp(_el$5, "id", "diff-source-switch");
    setProp(_el$5, "flexDirection", "row");
    setProp(_el$5, "flexGrow", 1);
    setProp(_el$5, "minWidth", 0);
    setProp(_el$5, "onMouseOver", () => setSourceHovered(true));
    setProp(_el$5, "onMouseOut", () => setSourceHovered(false));
    setProp(_el$5, "onMouseUp", (event) => {
      if (event.button !== MouseButton2.LEFT) return;
      event.stopPropagation();
      props.onSwitchSource?.();
    });
    setProp(_el$6, "flexShrink", 0);
    setProp(_el$6, "wrapMode", "none");
    setProp(_el$6, "selectable", false);
    insert(_el$6, () => props.source ?? "Files");
    insert(_el$5, createComponent2(Show, {
      get when() {
        return props.sourceDetail;
      },
      get children() {
        var _el$7 = createElement("text");
        setProp(_el$7, "selectable", false);
        setProp(_el$7, "flexGrow", 1);
        setProp(_el$7, "minWidth", 0);
        setProp(_el$7, "wrapMode", "none");
        setProp(_el$7, "truncate", true);
        insert(_el$7, () => ` · ${props.sourceDetail}`);
        effect((_$p) => setProp(_el$7, "fg", theme.text.muted, _$p));
        return _el$7;
      }
    }), null);
    insertNode(_el$8, _el$9);
    setProp(_el$8, "id", "diff-review-count");
    setProp(_el$8, "wrapMode", "none");
    setProp(_el$8, "flexShrink", 0);
    insert(_el$8, reviewedCount, _el$9);
    insert(_el$8, () => props.files.length, null);
    insert(_el$8, () => props.source ? "" : " reviewed", null);
    use((element) => scroll = element, _el$0);
    setProp(_el$0, "id", "diff-files");
    setProp(_el$0, "flexGrow", 1);
    setProp(_el$0, "minHeight", 0);
    setProp(_el$0, "verticalScrollbarOptions", {
      visible: false
    });
    setProp(_el$0, "horizontalScrollbarOptions", {
      visible: false
    });
    insert(_el$0, createComponent2(Switch, {
      get children() {
        return [createComponent2(Match, {
          get when() {
            return props.loading || props.error;
          },
          get children() {
            return createElement("text");
          }
        }), createComponent2(Match, {
          get when() {
            return props.files.length === 0;
          },
          get children() {
            var _el$10 = createElement("text");
            insertNode(_el$10, createTextNode(`No files`));
            effect((_$p) => setProp(_el$10, "fg", theme.text.muted, _$p));
            return _el$10;
          }
        }), createComponent2(Match, {
          get when() {
            return props.files.length > 0;
          },
          get children() {
            var _el$12 = createElement("box");
            setProp(_el$12, "flexShrink", 0);
            insert(_el$12, createComponent2(For, {
              get each() {
                return rows();
              },
              children: (row) => {
                const [hovered, setHovered] = createSignal(false);
                const selected = () => row.fileIndex !== void 0 && props.selectedFileIndex === row.fileIndex;
                const reviewed = () => {
                  const file = row.fileIndex === void 0 ? void 0 : props.files[row.fileIndex]?.file;
                  return file !== void 0 && (props.reviewedFileNames?.has(file) ?? false);
                };
                const foreground = () => {
                  if (row.kind === "directory") return theme.text.muted;
                  if (selected()) return theme.text.action.primary.selected;
                  return reviewed() ? theme.text.muted : theme.text.base;
                };
                const background = () => {
                  if (hovered()) return theme.background.raised.high;
                  return theme.background.raised.base;
                };
                const marker = () => {
                  if (row.kind !== "directory") return "≡ ";
                  return props.expandedNodes && !props.expandedNodes.has(row.id) ? "▸ " : "▾ ";
                };
                const indent = createMemo(() => {
                  if (list()) return "";
                  return "│ ".repeat(Math.max(0, Math.min(row.depth, Math.floor((contentWidth() - 3) / 2))));
                });
                const status = () => fileTreeRowStatus(row, props.files, reviewed());
                const statusColor = () => {
                  if (reviewed()) return theme.text.muted;
                  const status2 = row.fileIndex === void 0 ? void 0 : props.files[row.fileIndex]?.status;
                  if (status2 === "added") return theme.diff.text.added;
                  if (status2 === "deleted") return theme.diff.text.removed;
                  return theme.text.muted;
                };
                const name = () => {
                  const width = contentWidth() - stringWidth(indent()) - stringWidth(marker());
                  if (row.kind === "directory") return truncateDirectoryChain(row.name, width);
                  return truncateFilePath(row.name, width);
                };
                const parent = () => {
                  const file = row.fileIndex === void 0 ? "" : props.files[row.fileIndex]?.file ?? "";
                  const directory = file.slice(0, Math.max(0, file.lastIndexOf("/")));
                  return directory ? truncateDirectoryChain(directory, contentWidth() - stringWidth(marker())) : "";
                };
                return (() => {
                  var _el$14 = createElement("box"), _el$15 = createElement("box"), _el$16 = createElement("text"), _el$17 = createElement("span"), _el$18 = createElement("span"), _el$19 = createElement("box"), _el$20 = createElement("text"), _el$21 = createElement("text");
                  insertNode(_el$14, _el$15);
                  setProp(_el$14, "flexDirection", "column");
                  setProp(_el$14, "width", "100%");
                  setProp(_el$14, "flexShrink", 0);
                  setProp(_el$14, "onMouseOver", () => setHovered(true));
                  setProp(_el$14, "onMouseOut", () => setHovered(false));
                  setProp(_el$14, "onMouseDown", (event) => {
                    if (row.fileIndex !== void 0) props.onFileContextMenu?.(row.fileIndex, event);
                  });
                  setProp(_el$14, "onMouseUp", (event) => {
                    if (event.button !== MouseButton2.LEFT) return;
                    event.stopPropagation();
                    props.onRowClick?.(row);
                  });
                  insertNode(_el$15, _el$16);
                  insertNode(_el$15, _el$19);
                  insertNode(_el$15, _el$21);
                  setProp(_el$15, "flexDirection", "row");
                  setProp(_el$15, "height", 1);
                  insertNode(_el$16, _el$17);
                  insertNode(_el$16, _el$18);
                  setProp(_el$16, "wrapMode", "none");
                  setProp(_el$16, "flexShrink", 0);
                  insert(_el$17, indent);
                  insert(_el$18, marker);
                  insertNode(_el$19, _el$20);
                  setProp(_el$19, "flexGrow", 1);
                  setProp(_el$19, "minWidth", 0);
                  setProp(_el$19, "marginRight", 1);
                  setProp(_el$20, "wrapMode", "none");
                  setProp(_el$20, "truncate", true);
                  insert(_el$20, name);
                  setProp(_el$21, "wrapMode", "none");
                  setProp(_el$21, "width", 1);
                  setProp(_el$21, "flexShrink", 0);
                  insert(_el$21, status);
                  insert(_el$14, createComponent2(Show, {
                    get when() {
                      return list();
                    },
                    get children() {
                      var _el$22 = createElement("text");
                      setProp(_el$22, "wrapMode", "none");
                      setProp(_el$22, "truncate", true);
                      insert(_el$22, parent);
                      effect((_p$) => {
                        var _v$7 = foreground(), _v$8 = selected() || hovered() ? TextAttributes2.DIM : void 0, _v$9 = stringWidth(marker());
                        _v$7 !== _p$.e && (_p$.e = setProp(_el$22, "fg", _v$7, _p$.e));
                        _v$8 !== _p$.t && (_p$.t = setProp(_el$22, "attributes", _v$8, _p$.t));
                        _v$9 !== _p$.a && (_p$.a = setProp(_el$22, "marginLeft", _v$9, _p$.a));
                        return _p$;
                      }, {
                        e: void 0,
                        t: void 0,
                        a: void 0
                      });
                      return _el$22;
                    }
                  }), null);
                  effect((_p$) => {
                    var _v$0 = row.fileIndex === void 0 ? `diff-folder-row-${row.id}` : `diff-file-row-${row.fileIndex}`, _v$1 = list() ? 2 : 1, _v$10 = background(), _v$11 = {
                      fg: rail()
                    }, _v$12 = {
                      fg: faint()
                    }, _v$13 = foreground(), _v$14 = selected() ? TextAttributes2.BOLD : void 0, _v$15 = statusColor();
                    _v$0 !== _p$.e && (_p$.e = setProp(_el$14, "id", _v$0, _p$.e));
                    _v$1 !== _p$.t && (_p$.t = setProp(_el$14, "height", _v$1, _p$.t));
                    _v$10 !== _p$.a && (_p$.a = setProp(_el$14, "backgroundColor", _v$10, _p$.a));
                    _v$11 !== _p$.o && (_p$.o = setProp(_el$17, "style", _v$11, _p$.o));
                    _v$12 !== _p$.i && (_p$.i = setProp(_el$18, "style", _v$12, _p$.i));
                    _v$13 !== _p$.n && (_p$.n = setProp(_el$20, "fg", _v$13, _p$.n));
                    _v$14 !== _p$.s && (_p$.s = setProp(_el$20, "attributes", _v$14, _p$.s));
                    _v$15 !== _p$.h && (_p$.h = setProp(_el$21, "fg", _v$15, _p$.h));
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
                  return _el$14;
                })();
              }
            }));
            effect((_$p) => setProp(_el$12, "gap", list() ? 1 : 0, _$p));
            return _el$12;
          }
        })];
      }
    }));
    insert(_el$3, createComponent2(Show, {
      get when() {
        return props.footer;
      },
      get children() {
        var _el$13 = createElement("box");
        setProp(_el$13, "flexShrink", 0);
        setProp(_el$13, "paddingTop", 1);
        setProp(_el$13, "paddingBottom", 1);
        insert(_el$13, () => props.footer);
        return _el$13;
      }
    }), null);
    effect((_p$) => {
      var _v$ = props.width, _v$2 = theme.background.raised.base, _v$3 = theme.background.raised.base, _v$4 = props.onSwitchSource ? sourceHovered() ? theme.text.action.secondary.hovered : theme.text.action.secondary.base : theme.text.base, _v$5 = TextAttributes2.BOLD, _v$6 = theme.text.muted;
      _v$ !== _p$.e && (_p$.e = setProp(_el$, "width", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = setProp(_el$2, "backgroundColor", _v$2, _p$.t));
      _v$3 !== _p$.a && (_p$.a = setProp(_el$3, "backgroundColor", _v$3, _p$.a));
      _v$4 !== _p$.o && (_p$.o = setProp(_el$6, "fg", _v$4, _p$.o));
      _v$5 !== _p$.i && (_p$.i = setProp(_el$6, "attributes", _v$5, _p$.i));
      _v$6 !== _p$.n && (_p$.n = setProp(_el$8, "fg", _v$6, _p$.n));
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
}
function scrollFileTreeRowIntoView(scroll, top, height) {
  if (!scroll || scroll.isDestroyed) return;
  if (top < scroll.scrollTop) {
    scroll.scrollTo(top);
    return;
  }
  if (top + height > scroll.scrollTop + scroll.viewport.height) {
    scroll.scrollTo(top + height - scroll.viewport.height);
  }
}
function fileTreeRowStatus(row, files, reviewed) {
  if (row.fileIndex === void 0) return "";
  if (reviewed) return "✓";
  const status = files[row.fileIndex]?.status;
  return status === "modified" ? "M" : status === "added" ? "A" : status === "deleted" ? "D" : "?";
}
function truncateDirectoryChain(name, maxWidth) {
  if (stringWidth(name) <= maxWidth) return name;
  const kept = [];
  let width = stringWidth("…/");
  for (const segment of name.split("/").toReversed()) {
    const next = stringWidth(segment) + (kept.length ? 1 : 0);
    if (width + next > maxWidth) break;
    kept.unshift(segment);
    width += next;
  }
  if (kept.length === 0) return truncateFilePath(name, maxWidth);
  return `…/${kept.join("/")}`;
}

export { DiffViewerFileTree };
