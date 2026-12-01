import { createComponent as createComponent2, useTerminalDimensions, createElement, setProp, insert, insertNode, effect } from '../../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createSignal } from '../../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useConfig } from '../../../config/index.mjs';
import { createTimelineAnchors } from '../../../routes/session/anchors.mjs';
import { TextPart } from '../../../routes/session/message-parts.mjs';
import { context } from '../../../routes/session/render-context.mjs';
import { StoryFooter } from './footer.mjs';

const text = `Click, double-click, drag, right-click, or Ctrl/Shift+click the links below.

**Long bare URL:** https://www.rockauto.com/en/catalog/dodge,2004,ram+1500,4.7l+v8,1432463,brake+&+wheel+hub,brake+pad,1684

**Named link:** read [the OpenTUI terminal capabilities guide](https://github.com/anomalyco/opentui/blob/main/packages/core/docs/terminal-capabilities.mdx) for details.

**URL in inline code (not linked):** \`https://github.com/anomalyco/opencode/issues/51727#issuecomment-wrapped-link\`

**Relative link (not http):** see [link.tsx](packages/tui/src/ui/link.tsx).

| Issue | Link |
| --- | --- |
| Wrapped links | https://github.com/anomalyco/opencode/issues/51727 |
| Ctrl+click | https://github.com/anomalyco/opencode/issues/44442 |

- A list item ending in https://example.com/a/very/long/path/that/keeps/going/until/it/wraps/around`;
const part = {
  type: "text",
  text
};
const message = {
  id: "link-clicks",
  type: "assistant",
  agent: "build",
  model: {
    providerID: "fixture",
    id: "fixture"
  },
  time: {
    created: 0,
    completed: 1
  },
  content: [part]
};
function LinkClicksStory(props) {
  const dimensions = useTerminalDimensions();
  const theme = props.context.theme;
  const config = useConfig();
  const [narrow, setNarrow] = createSignal(true);
  const [markdownMode, setMarkdownMode] = createSignal("rendered");
  const width = () => narrow() ? Math.min(48, dimensions().width) : dimensions().width;
  props.context.keymap.layer(() => ({
    commands: [{
      bind: "escape",
      title: "Back to storybook",
      group: "Storybook",
      run: () => props.context.ui.router.navigate({
        type: "plugin",
        name: "storybook"
      })
    }, {
      bind: "w",
      title: "Toggle narrow width",
      group: "Storybook",
      run: () => setNarrow((value) => !value)
    }, {
      bind: "m",
      title: "Toggle markdown mode",
      group: "Storybook",
      run: () => setMarkdownMode((mode) => mode === "rendered" ? "source" : "rendered")
    }]
  }));
  return (() => {
    var _el$ = createElement("box");
    setProp(_el$, "flexDirection", "column");
    insert(_el$, createComponent2(context.Provider, {
      get value() {
        return {
          get width() {
            return width();
          },
          get terminal() {
            return dimensions();
          },
          sessionID: "link-clicks",
          anchors: createTimelineAnchors(),
          groupExpanded: () => true,
          setGroupExpanded: () => {
          },
          thinkingMode: () => "show",
          markdownMode,
          groupExploration: () => false,
          diffWrapMode: () => "word",
          models: () => [],
          messageIndex: () => void 0,
          legacyTurns: () => false,
          config: config.data,
          mutatePending: async () => false,
          pendingDelivery: () => void 0,
          find: {
            pattern: () => void 0,
            current: () => void 0,
            counted: () => {
            },
            located: () => {
            }
          }
        };
      },
      get children() {
        var _el$2 = createElement("scrollbox"), _el$3 = createElement("box");
        insertNode(_el$2, _el$3);
        setProp(_el$2, "flexGrow", 1);
        setProp(_el$2, "minHeight", 0);
        setProp(_el$3, "paddingTop", 1);
        setProp(_el$3, "paddingRight", 2);
        insert(_el$3, createComponent2(TextPart, {
          part,
          partID: "text:0",
          message,
          last: true
        }));
        effect((_$p) => setProp(_el$3, "width", width(), _$p));
        return _el$2;
      }
    }), null);
    insert(_el$, createComponent2(StoryFooter, {
      get context() {
        return props.context;
      },
      title: "storybook / Link clicks",
      get details() {
        return [`${width()} cols`, markdownMode()];
      },
      controls: [{
        shortcut: "w",
        label: "narrow/full width"
      }, {
        shortcut: "m",
        label: "rendered/source"
      }, {
        shortcut: "esc",
        label: "back"
      }]
    }), null);
    effect((_p$) => {
      var _v$ = dimensions().width, _v$2 = dimensions().height, _v$3 = theme.background.base;
      _v$ !== _p$.e && (_p$.e = setProp(_el$, "width", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = setProp(_el$, "height", _v$2, _p$.t));
      _v$3 !== _p$.a && (_p$.a = setProp(_el$, "backgroundColor", _v$3, _p$.a));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0
    });
    return _el$;
  })();
}
const linkClicksStory = {
  id: "link-clicks",
  title: "Link clicks",
  render: (context2) => createComponent2(LinkClicksStory, {
    context: context2
  })
};

export { linkClicksStory };
