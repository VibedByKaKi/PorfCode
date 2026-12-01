import { createComponent as createComponent2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { f as fuzzysortExports } from '../../../../_virtual/fuzzysort.mjs';
import { createSignal, createMemo } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useData } from '../context/data.mjs';
import { useLocal } from '../context/local.mjs';
import { useLocation } from '../context/location.mjs';
import { modelPreferenceKey } from '../model-preference.mjs';
import { DialogSelect } from '../ui/dialog-select.mjs';
import { isFreeModel, ModelDetail, FavoriteMarker, prioritizeFavorites } from './model-options.mjs';

function DialogFreeModels(props) {
  const local = useLocal();
  const data = useData();
  const location = useLocation();
  const [query, setQuery] = createSignal("");
  const favoritePriority = new Set(local.model.favorite().map(modelPreferenceKey));
  const recentRank = new Map(local.model.recent().map((item, index) => [modelPreferenceKey(item), index]));
  const isFavorite = (value) => value !== void 0 && local.model.favorite().some((item) => item.providerID === value.providerID && item.modelID === value.modelID);
  const options = createMemo(() => {
    const all = (data.location.model.list(location.ref) ?? []).filter((model) => model.status !== "deprecated" && isFreeModel(model)).filter((model) => !local.model.isSpeed({
      providerID: model.providerID,
      modelID: model.id
    })).map((model) => {
      const value = {
        providerID: model.providerID,
        modelID: model.id
      };
      return {
        value,
        title: model.name,
        footer: isFavorite(value) ? createComponent2(FavoriteMarker, {}) : void 0,
        detail: () => createComponent2(ModelDetail, {
          model,
          price: false
        }),
        onSelect: () => props.onSelect(model.providerID, model.id)
      };
    });
    const needle = query().trim();
    if (needle) return prioritizeFavorites(fuzzysortExports.go(needle, all, {
      key: "title"
    }).map((item) => item.obj), favoritePriority);
    const rank = (option) => recentRank.get(modelPreferenceKey(option.value)) ?? Infinity;
    return prioritizeFavorites(all.toSorted((a, b) => rank(a) - rank(b)), favoritePriority);
  });
  return createComponent2(DialogSelect, {
    title: "Free models",
    description: "Connect a provider for access to more models",
    get options() {
      return options();
    },
    get actions() {
      return [{
        command: "model.dialog.provider",
        title: "connect provider",
        selection: "none",
        onTrigger: props.onConnect
      }, {
        command: "model.dialog.favorite",
        title: (option) => isFavorite(option?.value) ? "unfavorite" : "favorite",
        onTrigger: (option) => local.model.toggleFavorite(option.value)
      }];
    },
    onFilter: setQuery,
    flat: true,
    skipFilter: true,
    get current() {
      return local.model.standard();
    }
  });
}

export { DialogFreeModels };
