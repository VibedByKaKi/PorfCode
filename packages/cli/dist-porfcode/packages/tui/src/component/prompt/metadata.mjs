import { useTerminalDimensions, createElement, setProp, insert, createComponent as createComponent2, effect, insertNode, createTextNode, memo as memo2 } from '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { createSignal, createMemo, Show } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useTheme } from '../../context/theme.mjs';
import { truncateWidth } from '../../util/locale.mjs';
import { stringWidth } from '../../util/string-width.node.mjs';
import { TextAttributes2, RGBA2 } from '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function PromptMetadataRow(props) {
  const theme = useTheme();
  const dimensions = useTerminalDimensions();
  const [measured, setMeasured] = createSignal();
  const layout = createMemo(() => {
    if (props.mode === "shell") return {
      agent: props.agent ?? "Shell",
      model: ""
    };
    return promptMetadataLayout({
      width: measured() ?? Math.max(0, dimensions().width - (dimensions().width < 44 ? 9 : 13)),
      terminalWidth: dimensions().width,
      agent: props.agent ?? "",
      auto: props.auto,
      model: props.model,
      provider: props.provider,
      variant: props.variant,
      speed: props.speed,
      limit: props.limit?.text
    });
  });
  return (() => {
    var _el$ = createElement("box");
    setProp(_el$, "flexDirection", "row");
    setProp(_el$, "gap", 1);
    setProp(_el$, "flexGrow", 1);
    setProp(_el$, "flexShrink", 1);
    setProp(_el$, "minWidth", 0);
    setProp(_el$, "onSizeChange", function() {
      setMeasured(this.width);
    });
    insert(_el$, createComponent2(Show, {
      get when() {
        return memo2(() => !!(props.mode === "shell" || props.agent))() && (layout().agent || layout().model);
      },
      get fallback() {
        return (() => {
          var _el$8 = createElement("box");
          setProp(_el$8, "height", 1);
          return _el$8;
        })();
      },
      get children() {
        return [createComponent2(Show, {
          get when() {
            return layout().agent;
          },
          children: (agent) => (() => {
            var _el$9 = createElement("text");
            insert(_el$9, agent);
            effect((_$p) => setProp(_el$9, "fg", fade(props.highlight, props.agentAlpha), _$p));
            return _el$9;
          })()
        }), createComponent2(Show, {
          get when() {
            return memo2(() => props.mode === "normal")() && layout().auto;
          },
          get children() {
            var _el$2 = createElement("text");
            insertNode(_el$2, createTextNode(`auto`));
            effect((_$p) => setProp(_el$2, "fg", fade(theme.text.muted, props.agentAlpha), _$p));
            return _el$2;
          }
        }), createComponent2(Show, {
          get when() {
            return memo2(() => props.mode === "normal")() && layout().model;
          },
          get children() {
            var _el$4 = createElement("box"), _el$7 = createElement("text");
            insertNode(_el$4, _el$7);
            setProp(_el$4, "flexDirection", "row");
            setProp(_el$4, "gap", 1);
            setProp(_el$4, "flexGrow", 1);
            setProp(_el$4, "flexShrink", 1);
            setProp(_el$4, "minWidth", 0);
            insert(_el$4, createComponent2(Show, {
              get when() {
                return layout().agent;
              },
              get children() {
                var _el$5 = createElement("text");
                insertNode(_el$5, createTextNode(`·`));
                effect((_$p) => setProp(_el$5, "fg", fade(theme.text.muted, props.modelAlpha), _$p));
                return _el$5;
              }
            }), _el$7);
            setProp(_el$7, "flexShrink", 1);
            setProp(_el$7, "minWidth", 0);
            setProp(_el$7, "wrapMode", "none");
            setProp(_el$7, "truncate", true);
            insert(_el$7, () => layout().model);
            insert(_el$4, createComponent2(Show, {
              get when() {
                return layout().provider;
              },
              children: (provider) => (() => {
                var _el$0 = createElement("text");
                setProp(_el$0, "flexShrink", 0);
                insert(_el$0, provider);
                effect((_$p) => setProp(_el$0, "fg", fade(theme.text.muted, props.modelAlpha), _$p));
                return _el$0;
              })()
            }), null);
            insert(_el$4, createComponent2(Show, {
              get when() {
                return layout().variant;
              },
              children: (variant) => [(() => {
                var _el$1 = createElement("text");
                insertNode(_el$1, createTextNode(`·`));
                setProp(_el$1, "flexShrink", 0);
                effect((_$p) => setProp(_el$1, "fg", fade(theme.text.muted, props.variantAlpha), _$p));
                return _el$1;
              })(), (() => {
                var _el$11 = createElement("text");
                setProp(_el$11, "flexShrink", 0);
                insert(_el$11, variant);
                effect((_p$) => {
                  var _v$ = fade(theme.text.feedback.warning.base, props.variantAlpha), _v$2 = TextAttributes2.BOLD;
                  _v$ !== _p$.e && (_p$.e = setProp(_el$11, "fg", _v$, _p$.e));
                  _v$2 !== _p$.t && (_p$.t = setProp(_el$11, "attributes", _v$2, _p$.t));
                  return _p$;
                }, {
                  e: void 0,
                  t: void 0
                });
                return _el$11;
              })()]
            }), null);
            insert(_el$4, createComponent2(Show, {
              get when() {
                return layout().speed;
              },
              children: (speed) => [(() => {
                var _el$12 = createElement("text");
                insertNode(_el$12, createTextNode(`·`));
                setProp(_el$12, "flexShrink", 0);
                effect((_$p) => setProp(_el$12, "fg", fade(theme.text.muted, props.modelAlpha), _$p));
                return _el$12;
              })(), (() => {
                var _el$14 = createElement("text");
                setProp(_el$14, "flexShrink", 0);
                insert(_el$14, speed);
                effect((_$p) => setProp(_el$14, "fg", fade(props.muted ? theme.text.muted : theme.text.base, props.modelAlpha), _$p));
                return _el$14;
              })()]
            }), null);
            insert(_el$4, createComponent2(Show, {
              get when() {
                return memo2(() => !!layout().limit)() ? props.limit : void 0;
              },
              children: (limit) => (() => {
                var _el$15 = createElement("text");
                setProp(_el$15, "flexShrink", 0);
                setProp(_el$15, "marginLeft", 1);
                setProp(_el$15, "wrapMode", "none");
                insert(_el$15, () => limit().text);
                effect((_$p) => setProp(_el$15, "fg", fade(limit().danger ? theme.text.feedback.error.base : theme.text.muted, props.modelAlpha), _$p));
                return _el$15;
              })()
            }), null);
            effect((_$p) => setProp(_el$7, "fg", fade(props.muted ? theme.text.muted : theme.text.base, props.modelAlpha), _$p));
            return _el$4;
          }
        })];
      }
    }));
    return _el$;
  })();
}
function fade(color, alpha) {
  return RGBA2.fromValues(color.r, color.g, color.b, color.a * alpha);
}
function promptMetadataLayout(input) {
  const agent = input.terminalWidth < 44 ? void 0 : input.agent;
  const provider = input.terminalWidth < 44 ? "" : input.provider;
  const limit = input.limit;
  const selection = {
    variant: input.variant,
    speed: input.speed,
    limit
  };
  const candidates = [{
    agent,
    auto: input.auto,
    model: input.model,
    provider,
    ...selection
  }, {
    agent,
    model: input.model,
    provider,
    ...selection
  }, {
    agent,
    model: input.model,
    provider: provider.split(" / ").at(-1) ?? provider,
    ...selection
  }, {
    agent,
    model: input.model,
    ...selection
  }];
  const fit = candidates.find((candidate) => stringWidth(text(candidate)) <= input.width);
  if (fit) return fit;
  const prefix = agent ? `${agent} · ` : "";
  const suffix = `${input.variant ? ` · ${input.variant}` : ""}${input.speed ? ` · ${input.speed}` : ""}${limit ? `  ${limit}` : ""}`;
  return {
    agent,
    model: truncateWidth(input.model, Math.max(9, input.width - stringWidth(prefix) - stringWidth(suffix))).replace(/\s+…$/, "…"),
    ...selection
  };
}
function text(input) {
  return [...input.agent ? [input.agent] : [], ...input.auto ? ["auto"] : [], ...input.model ? [...input.agent ? ["·"] : [], input.model] : [], ...input.provider ? [input.provider] : [], ...input.variant ? ["·", input.variant] : [], ...input.speed ? ["·", input.speed] : [], ...input.limit ? [` ${input.limit}`] : []].join(" ");
}

export { PromptMetadataRow };
