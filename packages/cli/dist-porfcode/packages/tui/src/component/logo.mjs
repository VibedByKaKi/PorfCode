import { useTerminalDimensions, createElement, insert, memo as memo2, createComponent as createComponent2, setProp, insertNode, createTextNode } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { For } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useTheme } from '../context/theme.mjs';
import { tint } from '../theme/color.mjs';
import { go, logo } from '../logo.mjs';
import { TextAttributes2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function Logo() {
  const theme = useTheme();
  const dimensions = useTerminalDimensions();
  const renderLine = (line, fg, bold) => {
    const shadow = tint(theme.background.base, fg, 0.25);
    const attrs = bold ? TextAttributes2.BOLD : void 0;
    return Array.from(line).map((char) => {
      if (char === "_") {
        return (() => {
          var _el$ = createElement("text");
          insertNode(_el$, createTextNode(` `));
          setProp(_el$, "fg", fg);
          setProp(_el$, "bg", shadow);
          setProp(_el$, "attributes", attrs);
          setProp(_el$, "selectable", false);
          return _el$;
        })();
      }
      if (char === "^") {
        return (() => {
          var _el$3 = createElement("text");
          insertNode(_el$3, createTextNode(`▀`));
          setProp(_el$3, "fg", fg);
          setProp(_el$3, "bg", shadow);
          setProp(_el$3, "attributes", attrs);
          setProp(_el$3, "selectable", false);
          return _el$3;
        })();
      }
      if (char === "~") {
        return (() => {
          var _el$5 = createElement("text");
          insertNode(_el$5, createTextNode(`▀`));
          setProp(_el$5, "fg", shadow);
          setProp(_el$5, "attributes", attrs);
          setProp(_el$5, "selectable", false);
          return _el$5;
        })();
      }
      if (char === ",") {
        return (() => {
          var _el$7 = createElement("text");
          insertNode(_el$7, createTextNode(`▄`));
          setProp(_el$7, "fg", shadow);
          setProp(_el$7, "attributes", attrs);
          setProp(_el$7, "selectable", false);
          return _el$7;
        })();
      }
      return (() => {
        var _el$9 = createElement("text");
        setProp(_el$9, "fg", fg);
        setProp(_el$9, "attributes", attrs);
        setProp(_el$9, "selectable", false);
        insert(_el$9, char);
        return _el$9;
      })();
    });
  };
  return (() => {
    var _el$0 = createElement("box");
    insert(_el$0, (() => {
      var _c$ = memo2(() => dimensions().height < 12);
      return () => _c$() ? null : memo2(() => dimensions().width < 22)() ? createComponent2(For, {
        get each() {
          return go.right.slice(1);
        },
        children: (line) => (() => {
          var _el$1 = createElement("box");
          setProp(_el$1, "flexDirection", "row");
          insert(_el$1, () => renderLine(line, theme.text.base, true));
          return _el$1;
        })()
      }) : memo2(() => dimensions().width < 44)() ? [createComponent2(For, {
        get each() {
          return logo.left.slice(1);
        },
        children: (line) => (() => {
          var _el$10 = createElement("box");
          setProp(_el$10, "flexDirection", "row");
          insert(_el$10, () => renderLine(line, theme.text.muted, false));
          return _el$10;
        })()
      }), createComponent2(For, {
        get each() {
          return logo.right;
        },
        children: (line) => (() => {
          var _el$11 = createElement("box");
          setProp(_el$11, "flexDirection", "row");
          insert(_el$11, () => renderLine(line, theme.text.base, true));
          return _el$11;
        })()
      })] : createComponent2(For, {
        get each() {
          return logo.left;
        },
        children: (line, index) => (() => {
          var _el$12 = createElement("box"), _el$13 = createElement("box"), _el$14 = createElement("box");
          insertNode(_el$12, _el$13);
          insertNode(_el$12, _el$14);
          setProp(_el$12, "flexDirection", "row");
          setProp(_el$12, "gap", 1);
          setProp(_el$13, "flexDirection", "row");
          insert(_el$13, () => renderLine(line, theme.text.muted, false));
          setProp(_el$14, "flexDirection", "row");
          insert(_el$14, () => renderLine(logo.right[index()], theme.text.base, true));
          return _el$12;
        })()
      });
    })());
    return _el$0;
  })();
}

export { Logo };
