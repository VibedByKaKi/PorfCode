import { createComponent as createComponent2, createElement, insertNode, setProp, insert, effect, createTextNode, memo as memo2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { Show, For } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useTheme } from '../context/theme.mjs';
import { modelPreferenceKey } from '../model-preference.mjs';

function prioritizeFavorites(options, favorites) {
  return options.toSorted((a, b) => Number(favorites.has(modelPreferenceKey(b.value))) - Number(favorites.has(modelPreferenceKey(a.value))));
}
function sortModelOptions(options, grouped = true) {
  return options.toSorted((a, b) => {
    const provider = grouped ? Number(b.providerID === "opencode-go") - Number(a.providerID === "opencode-go") || Number(b.providerID === "opencode") - Number(a.providerID === "opencode") : 0;
    if (provider !== 0) return provider;
    const name = grouped ? (a.providerName ?? "").localeCompare(b.providerName ?? "") : 0;
    if (name !== 0) return name;
    return Number(b.free === true) - Number(a.free === true);
  });
}
function isFreeModel(model) {
  return model.cost.length > 0 && model.cost.every((cost) => cost.input === 0);
}
function FavoriteMarker() {
  const theme = useTheme().surface("dialog");
  return (() => {
    var _el$ = createElement("span");
    insertNode(_el$, createTextNode(`*`));
    effect((_$p) => setProp(_el$, "style", {
      fg: theme.text.formfield.selected
    }, _$p));
    return _el$;
  })();
}
function ModelDetail(props) {
  const theme = useTheme().surface("dialog");
  const price = () => {
    if (isFreeModel(props.model)) return "Free";
    const cost = props.model.cost[0];
    if (!cost) return "";
    return `$${dollars(cost.input)}/$${dollars(cost.output)}`;
  };
  const facts = () => [props.model.capabilities.input.map(modality).join(", "), tokens(props.model.limit.context), ...props.model.variants.length > 0 ? ["Reasoning"] : []].filter(Boolean);
  const list = (items) => (() => {
    var _el$3 = createElement("text");
    setProp(_el$3, "wrapMode", "none");
    setProp(_el$3, "flexShrink", 0);
    insert(_el$3, createComponent2(For, {
      each: items,
      children: (fact, index) => [memo2(() => memo2(() => index() > 0)() && (() => {
        var _el$4 = createElement("span");
        insertNode(_el$4, createTextNode(` · `));
        effect((_$p) => setProp(_el$4, "style", {
          fg: theme.hue.neutral[400]
        }, _$p));
        return _el$4;
      })()), fact]
    }));
    effect((_$p) => setProp(_el$3, "fg", theme.text.muted, _$p));
    return _el$3;
  })();
  return createComponent2(Show, {
    get when() {
      return props.usage;
    },
    get fallback() {
      return (() => {
        var _el$6 = createElement("box");
        setProp(_el$6, "flexDirection", "row");
        setProp(_el$6, "gap", 2);
        insert(_el$6, createComponent2(Show, {
          get when() {
            return props.price !== false;
          },
          get children() {
            var _el$7 = createElement("text");
            setProp(_el$7, "wrapMode", "none");
            insert(_el$7, price);
            effect((_$p) => setProp(_el$7, "fg", theme.text.muted, _$p));
            return _el$7;
          }
        }), null);
        insert(_el$6, () => list(facts()), null);
        effect((_$p) => setProp(_el$6, "justifyContent", props.price === false ? "flex-start" : "space-between", _$p));
        return _el$6;
      })();
    },
    children: (usage) => (() => {
      var _el$8 = createElement("box"), _el$9 = createElement("text");
      insertNode(_el$8, _el$9);
      setProp(_el$8, "flexDirection", "row");
      setProp(_el$8, "justifyContent", "space-between");
      setProp(_el$8, "gap", 2);
      setProp(_el$9, "wrapMode", "none");
      insert(_el$9, () => usage().text);
      insert(_el$8, () => list([...price() && price() !== "Free" ? [`${price()} per 1M`] : [price()], ...facts()].filter(Boolean)), null);
      effect((_$p) => setProp(_el$9, "fg", usage().danger ? theme.text.feedback.error.base : theme.text.muted, _$p));
      return _el$8;
    })()
  });
}
function dollars(value) {
  return String(Number(value.toFixed(2)));
}
function modality(value) {
  if (value === "pdf") return "PDF";
  return value.charAt(0).toUpperCase() + value.slice(1);
}
function tokens(value) {
  if (value >= 1e6) return `${Number((value / 1e6).toFixed(1))}M`;
  if (value >= 1e3) return `${Math.round(value / 1e3)}K`;
  return String(value);
}

export { FavoriteMarker, ModelDetail, isFreeModel, prioritizeFavorites, sortModelOptions };
