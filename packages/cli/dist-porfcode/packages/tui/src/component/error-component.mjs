import { useTerminalDimensions, useKeyboard, createElement, insertNode, setProp, createTextNode, insert, createComponent as createComponent2, effect, use, memo as memo2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { createSignal, Show, For } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { getScrollAcceleration } from '../util/scroll.mjs';
import { useClipboard } from '../context/clipboard.mjs';
import { useExit } from '../context/exit.mjs';
import { useTuiApp } from '../context/runtime.mjs';
import { describeOS, describeTerminal } from '../util/system.mjs';
import { TextAttributes2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function ErrorComponent(props) {
  const term = useTerminalDimensions();
  const exit = useExit();
  const clipboard = useClipboard();
  const app = useTuiApp();
  const [copyState, setCopyState] = createSignal("idle");
  const isLight = props.mode === "light";
  const colors = isLight ? {
    bg: "#ffffff",
    element: "#f5f5f5",
    borderSubtle: "#d4d4d4",
    text: "#1a1a1a",
    muted: "#8a8a8a",
    primary: "#3b7dd8",
    onPrimary: "#ffffff",
    error: "#d1383d",
    success: "#3d9a57"
  } : {
    bg: "#0a0a0a",
    element: "#1e1e1e",
    borderSubtle: "#3c3c3c",
    text: "#eeeeee",
    muted: "#808080",
    primary: "#fab283",
    onPrimary: "#0a0a0a",
    error: "#e06c75",
    success: "#7fd88f"
  };
  const message = props.error.message || "An unknown error occurred.";
  const stack = props.error.stack || "No stack trace available.";
  const issueURL = buildIssueURL(message, stack, app.version);
  const copyReport = () => {
    void clipboard.write(issueURL.toString()).then(() => setCopyState("copied")).catch(() => setCopyState("failed"));
  };
  const actions = [{
    key: "c",
    label: () => ({
      idle: "Copy report",
      copied: "✓ Copied",
      failed: "Copy failed"
    })[copyState()],
    copy: true,
    onUse: copyReport
  }, {
    key: "r",
    label: () => "Restart",
    onUse: props.reset
  }, {
    key: "q",
    label: () => "Quit",
    onUse: () => exit()
  }];
  const [selected, setSelected] = createSignal(0);
  const move = (delta) => setSelected((prev) => (prev + delta + actions.length) % actions.length);
  let scroll;
  useKeyboard((evt) => {
    if (evt.ctrl && evt.name === "c") return exit();
    if (evt.name === "return") {
      evt.preventDefault();
      evt.stopPropagation();
      return actions[selected()].onUse();
    }
    if (evt.name === "left") {
      evt.preventDefault();
      evt.stopPropagation();
      return move(-1);
    }
    if (evt.name === "right") {
      evt.preventDefault();
      evt.stopPropagation();
      return move(1);
    }
    if (evt.name === "tab") {
      evt.preventDefault();
      evt.stopPropagation();
      return move(evt.shift ? -1 : 1);
    }
    if (evt.name === "up") return scroll?.scrollBy(-1);
    if (evt.name === "down") return scroll?.scrollBy(1);
    if (evt.name === "pageup" && scroll) return scroll.scrollBy(-scroll.height);
    if (evt.name === "pagedown" && scroll) return scroll.scrollBy(scroll.height);
    if (evt.name === "home" && scroll) return scroll.scrollTo(0);
    if (evt.name === "end" && scroll) return scroll.scrollTo(scroll.scrollHeight);
    if (evt.name === "q") return exit();
    if (evt.name === "c") return copyReport();
    if (evt.name === "r") return props.reset();
  });
  const contentWidth = () => Math.min(84, Math.max(24, term().width - 4));
  const showSubtext = () => term().height >= 18;
  const showFooter = () => term().height >= 20;
  return (() => {
    var _el$ = createElement("box"), _el$2 = createElement("box"), _el$3 = createElement("box"), _el$4 = createElement("text"), _el$8 = createElement("box"), _el$9 = createElement("text"), _el$0 = createElement("box"), _el$1 = createElement("box"), _el$10 = createElement("scrollbox"), _el$11 = createElement("text");
    insertNode(_el$, _el$2);
    setProp(_el$, "flexDirection", "column");
    setProp(_el$, "alignItems", "center");
    insertNode(_el$2, _el$3);
    insertNode(_el$2, _el$8);
    insertNode(_el$2, _el$0);
    insertNode(_el$2, _el$1);
    setProp(_el$2, "flexGrow", 1);
    setProp(_el$2, "flexDirection", "column");
    setProp(_el$2, "paddingTop", 1);
    setProp(_el$2, "paddingBottom", 1);
    setProp(_el$2, "gap", 1);
    insertNode(_el$3, _el$4);
    setProp(_el$3, "flexDirection", "column");
    setProp(_el$3, "alignItems", "center");
    setProp(_el$3, "flexShrink", 0);
    insertNode(_el$4, createTextNode(`OpenCode crashed`));
    insert(_el$3, createComponent2(Show, {
      get when() {
        return showSubtext();
      },
      get children() {
        var _el$6 = createElement("text");
        insertNode(_el$6, createTextNode(`An unexpected error stopped the session.`));
        effect((_$p) => setProp(_el$6, "fg", colors.muted, _$p));
        return _el$6;
      }
    }), null);
    insertNode(_el$8, _el$9);
    setProp(_el$8, "flexShrink", 0);
    setProp(_el$8, "border", true);
    setProp(_el$8, "borderStyle", "rounded");
    setProp(_el$8, "title", " Error ");
    setProp(_el$8, "paddingLeft", 2);
    setProp(_el$8, "paddingRight", 2);
    insert(_el$9, message);
    setProp(_el$0, "flexDirection", "row");
    setProp(_el$0, "flexWrap", "wrap");
    setProp(_el$0, "justifyContent", "center");
    setProp(_el$0, "gap", 2);
    setProp(_el$0, "rowGap", 1);
    setProp(_el$0, "flexShrink", 0);
    insert(_el$0, createComponent2(For, {
      each: actions,
      children: (action, index) => {
        const isSelected = () => selected() === index();
        const copyColor = () => action.copy ? copyState() === "copied" ? colors.success : copyState() === "failed" ? colors.error : void 0 : void 0;
        return (() => {
          var _el$16 = createElement("box"), _el$17 = createElement("box"), _el$18 = createElement("text"), _el$19 = createElement("text");
          insertNode(_el$16, _el$17);
          insertNode(_el$16, _el$19);
          setProp(_el$16, "flexDirection", "column");
          setProp(_el$16, "alignItems", "center");
          setProp(_el$16, "flexShrink", 0);
          insertNode(_el$17, _el$18);
          setProp(_el$17, "onMouseDown", () => setSelected(index()));
          setProp(_el$17, "onMouseUp", () => action.onUse());
          setProp(_el$17, "minWidth", 15);
          setProp(_el$17, "alignItems", "center");
          setProp(_el$17, "paddingLeft", 2);
          setProp(_el$17, "paddingRight", 2);
          insert(_el$18, () => action.label());
          insert(_el$19, () => action.key);
          effect((_p$) => {
            var _v$14 = copyColor() ?? (isSelected() ? colors.primary : colors.element), _v$15 = TextAttributes2.BOLD, _v$16 = copyColor() || isSelected() ? colors.onPrimary : colors.text, _v$17 = isSelected() ? colors.primary : colors.muted;
            _v$14 !== _p$.e && (_p$.e = setProp(_el$17, "backgroundColor", _v$14, _p$.e));
            _v$15 !== _p$.t && (_p$.t = setProp(_el$18, "attributes", _v$15, _p$.t));
            _v$16 !== _p$.a && (_p$.a = setProp(_el$18, "fg", _v$16, _p$.a));
            _v$17 !== _p$.o && (_p$.o = setProp(_el$19, "fg", _v$17, _p$.o));
            return _p$;
          }, {
            e: void 0,
            t: void 0,
            a: void 0,
            o: void 0
          });
          return _el$16;
        })();
      }
    }));
    insertNode(_el$1, _el$10);
    setProp(_el$1, "flexGrow", 1);
    setProp(_el$1, "flexBasis", 0);
    setProp(_el$1, "minHeight", 3);
    setProp(_el$1, "border", true);
    setProp(_el$1, "borderStyle", "rounded");
    setProp(_el$1, "title", " Stack trace ");
    setProp(_el$1, "bottomTitle", " ↑↓ scroll ");
    setProp(_el$1, "bottomTitleAlignment", "right");
    setProp(_el$1, "paddingLeft", 1);
    setProp(_el$1, "paddingRight", 1);
    insertNode(_el$10, _el$11);
    use((element) => scroll = element, _el$10);
    setProp(_el$10, "flexGrow", 1);
    insert(_el$11, stack);
    insert(_el$2, createComponent2(Show, {
      get when() {
        return showFooter();
      },
      get children() {
        var _el$12 = createElement("box"), _el$13 = createElement("text"), _el$14 = createElement("text"), _el$15 = createTextNode(`OpenCode `);
        insertNode(_el$12, _el$13);
        insertNode(_el$12, _el$14);
        setProp(_el$12, "flexDirection", "column");
        setProp(_el$12, "alignItems", "center");
        setProp(_el$12, "flexShrink", 0);
        insert(_el$13, (() => {
          var _c$ = memo2(() => copyState() === "copied");
          return () => _c$() ? "Report copied — paste it into a new GitHub issue." : copyState() === "failed" ? "Clipboard write failed. Try again or report the crash manually." : "Copy the report and open a GitHub issue to help us fix this.";
        })());
        insertNode(_el$14, _el$15);
        insert(_el$14, () => app.version, null);
        effect((_p$) => {
          var _v$ = colors.muted, _v$2 = colors.muted;
          _v$ !== _p$.e && (_p$.e = setProp(_el$13, "fg", _v$, _p$.e));
          _v$2 !== _p$.t && (_p$.t = setProp(_el$14, "fg", _v$2, _p$.t));
          return _p$;
        }, {
          e: void 0,
          t: void 0
        });
        return _el$12;
      }
    }), null);
    effect((_p$) => {
      var _v$3 = term().width, _v$4 = term().height, _v$5 = colors.bg, _v$6 = contentWidth(), _v$7 = TextAttributes2.BOLD, _v$8 = colors.text, _v$9 = colors.error, _v$0 = colors.error, _v$1 = colors.text, _v$10 = colors.borderSubtle, _v$11 = colors.muted, _v$12 = getScrollAcceleration(), _v$13 = colors.muted;
      _v$3 !== _p$.e && (_p$.e = setProp(_el$, "width", _v$3, _p$.e));
      _v$4 !== _p$.t && (_p$.t = setProp(_el$, "height", _v$4, _p$.t));
      _v$5 !== _p$.a && (_p$.a = setProp(_el$, "backgroundColor", _v$5, _p$.a));
      _v$6 !== _p$.o && (_p$.o = setProp(_el$2, "width", _v$6, _p$.o));
      _v$7 !== _p$.i && (_p$.i = setProp(_el$4, "attributes", _v$7, _p$.i));
      _v$8 !== _p$.n && (_p$.n = setProp(_el$4, "fg", _v$8, _p$.n));
      _v$9 !== _p$.s && (_p$.s = setProp(_el$8, "borderColor", _v$9, _p$.s));
      _v$0 !== _p$.h && (_p$.h = setProp(_el$8, "titleColor", _v$0, _p$.h));
      _v$1 !== _p$.r && (_p$.r = setProp(_el$9, "fg", _v$1, _p$.r));
      _v$10 !== _p$.d && (_p$.d = setProp(_el$1, "borderColor", _v$10, _p$.d));
      _v$11 !== _p$.l && (_p$.l = setProp(_el$1, "titleColor", _v$11, _p$.l));
      _v$12 !== _p$.u && (_p$.u = setProp(_el$10, "scrollAcceleration", _v$12, _p$.u));
      _v$13 !== _p$.c && (_p$.c = setProp(_el$11, "fg", _v$13, _p$.c));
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
      c: void 0
    });
    return _el$;
  })();
}
function buildIssueURL(message, stack, version) {
  const url = new URL("https://github.com/anomalyco/opencode/issues/new?template=bug-report.yml");
  url.searchParams.set("title", `TUI crash: ${message}`);
  url.searchParams.set("opencode-version", version);
  url.searchParams.set("os", describeOS());
  url.searchParams.set("terminal", describeTerminal());
  url.searchParams.set("reproduce", "Reported automatically from the OpenCode crash screen. If you can, describe what you were doing when it crashed.");
  const MAX_URL_LENGTH = 6e3;
  const marker = "\n… (truncated)";
  const head = `The OpenCode TUI crashed with an unexpected error.

**Error:** ${message}

**Stack trace:**
`;
  const setBody = (body) => url.searchParams.set("description", head + "```\n" + body + "\n```");
  setBody(stack);
  if (url.toString().length <= MAX_URL_LENGTH) return url;
  let lo = 0;
  let hi = stack.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    setBody(stack.slice(0, mid) + marker);
    if (url.toString().length <= MAX_URL_LENGTH) lo = mid;
    else hi = mid - 1;
  }
  setBody(stack.slice(0, lo) + marker);
  return url;
}

export { ErrorComponent };
