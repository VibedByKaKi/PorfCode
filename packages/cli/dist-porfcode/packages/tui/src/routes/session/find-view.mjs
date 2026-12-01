import { useTerminalDimensions, createElement, createTextNode, insertNode, setProp, insert, createComponent as createComponent2, memo as memo2, effect, use as use$1 } from '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { TextTableRenderable } from '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { createMemo, onCleanup, createEffect, on, Show, For } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useCursorStyle } from '../../config/index.mjs';
import { Keymap } from '../../context/keymap.mjs';
import { useTheme } from '../../context/theme.mjs';
import { SplitBorder, EmptyBorder } from '../../ui/border.mjs';
import { useDialog } from '../../ui/dialog.mjs';
import { urlRanges } from '../../ui/link.mjs';
import { paintChunks, findRanges, offsetRow, displayRanges } from './find.mjs';
import { use } from './render-context.mjs';
import { TextRenderable2, CodeRenderable2 } from '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';
import { StyledText2 } from '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

const FIND_MODE = "find";
function FindBar(props) {
  const theme = useTheme();
  const cursorStyle = useCursorStyle();
  const dimensions = useTerminalDimensions();
  const dialog = useDialog();
  const keymap = Keymap.use();
  const active = () => dialog.stack.length === 0;
  const background = createMemo(() => theme.decrease(theme.background.raised.base));
  let input;
  onCleanup(keymap.mode.push(FIND_MODE, active));
  Keymap.createLayer(() => ({
    mode: FIND_MODE,
    commands: [{
      bind: "return,down",
      title: "Next match",
      group: "Find",
      run: () => props.onMove(1)
    }, {
      bind: "shift+return,up",
      title: "Previous match",
      group: "Find",
      run: () => props.onMove(-1)
    }, {
      bind: "escape",
      title: "Close find",
      group: "Find",
      run: props.onClose
    }]
  }));
  createEffect(on([() => props.focus, active], () => {
    if (!active()) return;
    setTimeout(() => {
      if (input && !input.isDestroyed) input.focus();
    }, 1);
  }));
  return (() => {
    var _el$ = createElement("box"), _el$2 = createElement("box"), _el$3 = createElement("box"), _el$4 = createElement("input"), _el$5 = createElement("box"), _el$6 = createElement("text"), _el$7 = createTextNode(`Find`), _el$0 = createElement("box"), _el$1 = createElement("box"), _el$10 = createElement("box"), _el$19 = createElement("text"), _el$20 = createTextNode(`esc `), _el$21 = createElement("span");
    insertNode(_el$, _el$2);
    insertNode(_el$, _el$0);
    insertNode(_el$, _el$10);
    setProp(_el$, "width", "100%");
    insertNode(_el$2, _el$3);
    setProp(_el$2, "width", "100%");
    setProp(_el$2, "border", ["left"]);
    insertNode(_el$3, _el$4);
    insertNode(_el$3, _el$5);
    setProp(_el$3, "paddingTop", 1);
    setProp(_el$3, "flexShrink", 0);
    setProp(_el$3, "flexGrow", 1);
    setProp(_el$3, "width", "100%");
    var _ref$ = input;
    typeof _ref$ === "function" ? use$1(_ref$, _el$4) : input = _el$4;
    setProp(_el$4, "width", "100%");
    setProp(_el$4, "placeholder", "Find in session...");
    setProp(_el$4, "backgroundColor", "transparent");
    setProp(_el$4, "focusedBackgroundColor", "transparent");
    insertNode(_el$5, _el$6);
    setProp(_el$5, "flexDirection", "row");
    setProp(_el$5, "flexShrink", 0);
    setProp(_el$5, "paddingTop", 1);
    insertNode(_el$6, _el$7);
    setProp(_el$6, "wrapMode", "none");
    insert(_el$6, createComponent2(Show, {
      get when() {
        return props.query;
      },
      get children() {
        var _el$8 = createElement("span"), _el$9 = createTextNode(` · `);
        insertNode(_el$8, _el$9);
        insert(_el$8, (() => {
          var _c$ = memo2(() => !!props.count);
          return () => _c$() ? `${props.index + 1} of ${props.count}` : "No matches";
        })(), null);
        effect((_$p) => setProp(_el$8, "style", {
          fg: theme.text.muted
        }, _$p));
        return _el$8;
      }
    }), null);
    insertNode(_el$0, _el$1);
    setProp(_el$0, "height", 1);
    setProp(_el$0, "border", ["left"]);
    setProp(_el$1, "height", 1);
    setProp(_el$1, "border", ["bottom"]);
    insertNode(_el$10, _el$19);
    setProp(_el$10, "width", "100%");
    setProp(_el$10, "height", 1);
    setProp(_el$10, "flexDirection", "row");
    setProp(_el$10, "justifyContent", "flex-end");
    setProp(_el$10, "gap", 2);
    insert(_el$10, createComponent2(Show, {
      get when() {
        return dimensions().width >= 50;
      },
      get children() {
        return [(() => {
          var _el$11 = createElement("text"), _el$12 = createTextNode(`enter `), _el$13 = createElement("span");
          insertNode(_el$11, _el$12);
          insertNode(_el$11, _el$13);
          setProp(_el$11, "wrapMode", "none");
          setProp(_el$11, "flexShrink", 0);
          insertNode(_el$13, createTextNode(`next`));
          effect((_p$) => {
            var _v$ = theme.text.base, _v$2 = {
              fg: theme.text.muted
            };
            _v$ !== _p$.e && (_p$.e = setProp(_el$11, "fg", _v$, _p$.e));
            _v$2 !== _p$.t && (_p$.t = setProp(_el$13, "style", _v$2, _p$.t));
            return _p$;
          }, {
            e: void 0,
            t: void 0
          });
          return _el$11;
        })(), (() => {
          var _el$15 = createElement("text"), _el$16 = createTextNode(`shift+enter `), _el$17 = createElement("span");
          insertNode(_el$15, _el$16);
          insertNode(_el$15, _el$17);
          setProp(_el$15, "wrapMode", "none");
          setProp(_el$15, "flexShrink", 0);
          insertNode(_el$17, createTextNode(`previous`));
          effect((_p$) => {
            var _v$3 = theme.text.base, _v$4 = {
              fg: theme.text.muted
            };
            _v$3 !== _p$.e && (_p$.e = setProp(_el$15, "fg", _v$3, _p$.e));
            _v$4 !== _p$.t && (_p$.t = setProp(_el$17, "style", _v$4, _p$.t));
            return _p$;
          }, {
            e: void 0,
            t: void 0
          });
          return _el$15;
        })()];
      }
    }), _el$19);
    insertNode(_el$19, _el$20);
    insertNode(_el$19, _el$21);
    setProp(_el$19, "wrapMode", "none");
    setProp(_el$19, "flexShrink", 0);
    insertNode(_el$21, createTextNode(`close`));
    effect((_p$) => {
      var _v$5 = theme.border.base, _v$6 = {
        ...SplitBorder.customBorderChars,
        bottomLeft: "╹"
      }, _v$7 = dimensions().width < 44 ? 1 : 2, _v$8 = dimensions().width < 44 ? 1 : 2, _v$9 = background(), _v$0 = props.onInput, _v$1 = theme.text.muted, _v$10 = theme.text.base, _v$11 = theme.text.base, _v$12 = theme.text.base, _v$13 = cursorStyle(), _v$14 = theme.text.base, _v$15 = theme.border.base, _v$16 = {
        ...EmptyBorder,
        vertical: background().a !== 0 ? "╹" : " "
      }, _v$17 = background(), _v$18 = {
        ...EmptyBorder,
        horizontal: background().a !== 0 ? "▀" : " "
      }, _v$19 = theme.text.base, _v$20 = {
        fg: theme.text.muted
      };
      _v$5 !== _p$.e && (_p$.e = setProp(_el$2, "borderColor", _v$5, _p$.e));
      _v$6 !== _p$.t && (_p$.t = setProp(_el$2, "customBorderChars", _v$6, _p$.t));
      _v$7 !== _p$.a && (_p$.a = setProp(_el$3, "paddingLeft", _v$7, _p$.a));
      _v$8 !== _p$.o && (_p$.o = setProp(_el$3, "paddingRight", _v$8, _p$.o));
      _v$9 !== _p$.i && (_p$.i = setProp(_el$3, "backgroundColor", _v$9, _p$.i));
      _v$0 !== _p$.n && (_p$.n = setProp(_el$4, "onInput", _v$0, _p$.n));
      _v$1 !== _p$.s && (_p$.s = setProp(_el$4, "placeholderColor", _v$1, _p$.s));
      _v$10 !== _p$.h && (_p$.h = setProp(_el$4, "textColor", _v$10, _p$.h));
      _v$11 !== _p$.r && (_p$.r = setProp(_el$4, "focusedTextColor", _v$11, _p$.r));
      _v$12 !== _p$.d && (_p$.d = setProp(_el$4, "cursorColor", _v$12, _p$.d));
      _v$13 !== _p$.l && (_p$.l = setProp(_el$4, "cursorStyle", _v$13, _p$.l));
      _v$14 !== _p$.u && (_p$.u = setProp(_el$6, "fg", _v$14, _p$.u));
      _v$15 !== _p$.c && (_p$.c = setProp(_el$0, "borderColor", _v$15, _p$.c));
      _v$16 !== _p$.w && (_p$.w = setProp(_el$0, "customBorderChars", _v$16, _p$.w));
      _v$17 !== _p$.m && (_p$.m = setProp(_el$1, "borderColor", _v$17, _p$.m));
      _v$18 !== _p$.f && (_p$.f = setProp(_el$1, "customBorderChars", _v$18, _p$.f));
      _v$19 !== _p$.y && (_p$.y = setProp(_el$19, "fg", _v$19, _p$.y));
      _v$20 !== _p$.g && (_p$.g = setProp(_el$21, "style", _v$20, _p$.g));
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
      y: void 0,
      g: void 0
    });
    return _el$;
  })();
}
function useFindHighlight(part) {
  const ctx = use();
  const theme = useTheme();
  let markdown;
  let links;
  let filter;
  let painting = false;
  let settling = false;
  let cache;
  const current = createMemo(() => {
    const match = ctx.find.current();
    return match?.messageID === part().messageID && match.partID === part().partID ? match.occurrence : -1;
  });
  const paintMatch = (chunk) => ({
    ...chunk,
    bg: theme.find.background.match
  });
  const paintCurrent = (chunk) => ({
    ...chunk,
    fg: theme.find.text.current,
    bg: theme.find.background.current
  });
  const prose = (spans, context) => {
    const linked = links ? links(spans, context) : spans;
    const pattern = ctx.find.pattern();
    if (!pattern) return linked;
    cache = void 0;
    if (!settling) {
      settling = true;
      queueMicrotask(settle);
    }
    return paintChunks(linked, findRanges(linked.map((span) => span.text).join(""), pattern), paintMatch);
  };
  function settle() {
    settling = false;
    const pattern = ctx.find.pattern();
    if (!pattern || !markdown || markdown.isDestroyed) return;
    const items = shown(pattern);
    ctx.find.counted(part(), pattern, count(items));
    const occurrence = current();
    const item = items.find((item2) => occurrence < item2.first + item2.ranges.length);
    const range = item?.ranges[occurrence - item.first];
    if (occurrence !== -1 && range) item?.mark?.(range, occurrence);
  }
  function shown(pattern) {
    if (cache?.pattern === pattern) return cache.items;
    const pieces = (markdown?.blocks ?? []).flatMap(({
      renderable: node
    }) => {
      if (node instanceof TextRenderable2) return [{
        node,
        ranges: findRanges(node.plainText, pattern),
        mark: (range, occurrence) => {
          node.content = new StyledText2(paintChunks(node.content.chunks, [range], paintCurrent));
          ctx.find.located({
            ...part(),
            occurrence
          }, textRow(node, range.start));
        }
      }];
      if (node instanceof CodeRenderable2) return [{
        node,
        ranges: findRanges(node.content, pattern)
      }];
      if (!(node instanceof TextTableRenderable)) return [];
      return node.content.flatMap((row, r) => row.flatMap((cell, c) => {
        if (!cell) return [];
        const mark = (range, occurrence) => {
          node.content = node.content.map((cells, i) => i === r ? cells.map((value, j) => j === c && value ? paintChunks(value, [range], paintCurrent) : value) : cells);
          ctx.find.located({
            ...part(),
            occurrence
          }, () => node.isDestroyed ? void 0 : node.y + Math.floor(node.height * r / node.content.length));
        };
        return [{
          node,
          ranges: findRanges(cell.map((chunk) => chunk.text).join(""), pattern),
          mark
        }];
      }));
    });
    let first = 0;
    const items = pieces.map((piece) => {
      const item = {
        ...piece,
        first
      };
      first += piece.ranges.length;
      return item;
    });
    cache = {
      pattern,
      items
    };
    return items;
  }
  function code(chunks, context) {
    const pattern = ctx.find.pattern();
    if (!pattern) return chunks;
    const item = shown(pattern).find((item2) => item2.node === this);
    if (!item?.ranges.length) return chunks;
    const occurrence = current();
    const ranges = findRanges(context.content, pattern).map((range, index) => ({
      ...range,
      current: item.first + index === occurrence
    }));
    const display = displayRanges(chunks, context.sourceRanges ?? [], ranges);
    const target = display.find((range) => range.current);
    if (target) ctx.find.located({
      ...part(),
      occurrence
    }, textRow(this, target.start));
    return paintChunks(chunks, display, (chunk, range) => range.current ? paintCurrent(chunk) : paintMatch(chunk));
  }
  function attach(node, rerun) {
    if (node instanceof CodeRenderable2) {
      const callback = node.onChunks;
      if (rerun && callback === code) {
        node.onChunks = void 0;
        node.onChunks = callback;
      }
      if (!callback) node.onChunks = code;
    }
    node.getChildren().forEach((child) => attach(child, rerun));
  }
  createEffect(on([ctx.find.pattern, current, () => part().text, ctx.markdownMode], ([pattern, occurrence], previous) => {
    if (!markdown) return;
    cache = void 0;
    const matches = pattern ? count(shown(pattern)) : 0;
    if (pattern) ctx.find.counted(part(), pattern, matches);
    const moved = !previous || previous[0] !== pattern || previous[1] !== occurrence;
    if (!moved && painting === matches > 0) {
      if (painting) attach(markdown, false);
      return;
    }
    if (!painting && matches === 0) return;
    painting = matches > 0;
    markdown.inlineHookFilter = painting ? void 0 : filter;
    markdown.rerunInlineHook(() => true);
    attach(markdown, true);
  }));
  return (renderable) => {
    markdown = renderable;
    links = renderable.inlineHook;
    filter = renderable.inlineHookFilter;
    renderable.inlineHook = prose;
  };
}
const count = (items) => items.reduce((total, item) => total + item.ranges.length, 0);
const textRow = (node, offset) => () => node.isDestroyed ? void 0 : node.y + offsetRow(node.lineInfo, node.plainText, offset);
function FindText(props) {
  const ctx = use();
  const theme = useTheme();
  let node;
  const current = createMemo(() => {
    const match = ctx.find.current();
    return match?.messageID === props.part.messageID && match.partID === props.part.partID ? match.occurrence : -1;
  });
  const ranges = createMemo(() => findRanges(props.part.text, ctx.find.pattern()));
  const links = createMemo(() => urlRanges(props.part.text));
  const pieces = createMemo(() => {
    const cuts = [.../* @__PURE__ */ new Set([0, ...[...ranges(), ...links()].flatMap((range) => [range.start, range.end]), props.part.text.length])].sort((a, b) => a - b);
    return cuts.slice(1).map((end, index) => {
      const start = cuts[index];
      const occurrence = ranges().findIndex((range) => range.start <= start && start < range.end);
      return {
        text: props.part.text.slice(start, end),
        occurrence: occurrence === -1 ? void 0 : occurrence,
        href: links().find((link) => link.start <= start && start < link.end)?.href
      };
    });
  });
  const found = (occurrence) => {
    if (occurrence === void 0) return {};
    if (occurrence === current()) return {
      fg: theme.find.text.current,
      bg: theme.find.background.current
    };
    return {
      bg: theme.find.background.match
    };
  };
  createEffect(() => {
    const occurrence = current();
    const range = ranges()[occurrence];
    if (node && range) ctx.find.located({
      ...props.part,
      occurrence
    }, textRow(node, range.start));
  });
  return (() => {
    var _el$23 = createElement("text");
    var _ref$2 = node;
    typeof _ref$2 === "function" ? use$1(_ref$2, _el$23) : node = _el$23;
    insert(_el$23, createComponent2(For, {
      get each() {
        return pieces();
      },
      children: (piece) => createComponent2(Show, {
        get when() {
          return piece.href;
        },
        get fallback() {
          return (() => {
            var _el$24 = createElement("span");
            insert(_el$24, () => piece.text);
            effect((_$p) => setProp(_el$24, "style", found(piece.occurrence), _$p));
            return _el$24;
          })();
        },
        children: (href) => (() => {
          var _el$25 = createElement("a");
          insert(_el$25, () => piece.text);
          effect((_p$) => {
            var _v$21 = href(), _v$22 = {
              fg: theme.markdown.link,
              underline: true,
              ...found(piece.occurrence)
            };
            _v$21 !== _p$.e && (_p$.e = setProp(_el$25, "href", _v$21, _p$.e));
            _v$22 !== _p$.t && (_p$.t = setProp(_el$25, "style", _v$22, _p$.t));
            return _p$;
          }, {
            e: void 0,
            t: void 0
          });
          return _el$25;
        })()
      })
    }));
    effect((_$p) => setProp(_el$23, "fg", props.fg, _$p));
    return _el$23;
  })();
}

export { FIND_MODE, FindBar, FindText, useFindHighlight };
