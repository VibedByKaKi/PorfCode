import { createComponent as createComponent2, memo as memo2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { Show, createSignal, createMemo } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useLocal } from '../context/local.mjs';
import { DialogSelect } from '../ui/dialog-select.mjs';
import { useDialog } from '../ui/dialog.mjs';
import { DialogIntegration } from './dialog-integration.mjs';
import { DialogVariant } from './dialog-variant.mjs';
import { f as fuzzysortExports } from '../../../../_virtual/fuzzysort.mjs';
import { useConnected } from './use-connected.mjs';
import { useData } from '../context/data.mjs';
import { modelPreferenceKey } from '../model-preference.mjs';
import { useLocation } from '../context/location.mjs';
import { useNewDesigns } from '../config/index.mjs';
import { DialogFreeModels } from './dialog-model-free.mjs';
import { sortModelOptions, isFreeModel, prioritizeFavorites, FavoriteMarker } from './model-options.mjs';

const signInDefaults = /* @__PURE__ */ new Map([["google-ai-plan", {
  modelID: "gemini-4-hydrogen",
  variant: "high"
}]]);
function openAfterSignIn(local, dialog, integrationID) {
  const preset = integrationID ? signInDefaults.get(integrationID) : void 0;
  const model = integrationID && preset ? {
    providerID: integrationID,
    modelID: preset.modelID
  } : void 0;
  if (!preset || !model || !local.model.available(model)) {
    dialog.replace(() => createComponent2(DialogModel, {
      integrationID
    }));
    return;
  }
  local.model.set(model, {
    recent: true
  });
  if (local.model.variant.list().includes(preset.variant)) local.model.variant.set(preset.variant);
  dialog.clear();
}
function DialogModel(props) {
  const local = useLocal();
  const dialog = useDialog();
  const newDesigns = useNewDesigns();
  const connected = useConnected();
  function select(providerID, modelID) {
    local.model.set({
      providerID,
      modelID
    }, {
      recent: true
    });
    const list = local.model.variant.list();
    const cur = local.model.variant.current();
    if (cur && list.includes(cur)) {
      dialog.clear();
      return;
    }
    if (list.length > 0) {
      dialog.replace(() => createComponent2(DialogVariant, {}));
      return;
    }
    dialog.clear();
  }
  function connect() {
    dialog.replace(() => createComponent2(DialogIntegration, {
      onConnected: (integrationID) => openAfterSignIn(local, dialog, integrationID)
    }));
  }
  return createComponent2(Show, {
    get when() {
      return memo2(() => !!(newDesigns() && !connected()))() && !props.integrationID;
    },
    get fallback() {
      return createComponent2(DialogConnectedModels, {
        get integrationID() {
          return props.integrationID;
        },
        onSelect: select,
        onConnect: connect
      });
    },
    get children() {
      return createComponent2(DialogFreeModels, {
        onSelect: select,
        onConnect: connect
      });
    }
  });
}
function DialogConnectedModels(props) {
  const local = useLocal();
  const newDesigns = useNewDesigns();
  const data = useData();
  const location = useLocation();
  const [query, setQuery] = createSignal("");
  const favoritesAtOpen = [...local.model.favorite()];
  const favoritePriority = new Set(favoritesAtOpen.map(modelPreferenceKey));
  const isFavorite = (value) => value !== void 0 && local.model.favorite().some((item) => item.providerID === value.providerID && item.modelID === value.modelID);
  const trailing = (model, favorite) => {
    if (newDesigns()) return favorite ? createComponent2(FavoriteMarker, {}) : void 0;
    return isFreeModel(model) ? "Free" : void 0;
  };
  const freeGroup = (model) => newDesigns() && !props.integrationID && model.providerID === "opencode" && isFreeModel(model);
  const connected = useConnected();
  const providers = createMemo(() => new Map((data.location.provider.list(location.ref) ?? []).map((item) => [item.id, item])));
  const models = createMemo(() => data.location.model.list(location.ref) ?? []);
  const showExtra = createMemo(() => connected() && !props.integrationID);
  const modelOptions = createMemo(() => sortModelOptions(models().filter((model) => model.status !== "deprecated").filter((model) => !props.integrationID || model.providerID === props.integrationID || providers().get(model.providerID)?.integrationID === props.integrationID).filter((model) => !local.model.isSpeed({
    providerID: model.providerID,
    modelID: model.id
  })).map((model) => {
    const provider = providers().get(model.providerID);
    const value = {
      providerID: model.providerID,
      modelID: model.id
    };
    const favorite = isFavorite(value);
    return {
      value,
      providerID: model.providerID,
      providerName: provider?.name ?? model.providerID,
      title: model.name,
      releaseDate: model.time.released,
      description: newDesigns() ? void 0 : favorite ? "(Favorite)" : void 0,
      category: connected() ? freeGroup(model) ? "Free" : provider?.name ?? model.providerID : void 0,
      footer: trailing(model, favorite),
      // Search results name the provider inline. The trailing slot keeps the favorite marker instead of
      // falling back to the provider name.
      searchDescription: newDesigns() ? provider?.name ?? model.providerID : void 0,
      searchFooter: newDesigns() ? trailing(model, favorite) ?? "" : void 0,
      free: isFreeModel(model),
      onSelect() {
        props.onSelect(model.providerID, model.id);
      }
    };
  }), connected()));
  const options = createMemo(() => {
    const needle = query().trim();
    if (needle) return prioritizeFavorites(sortModelOptions(fuzzysortExports.go(needle, modelOptions(), {
      keys: ["title", "category"]
    }).map((item) => item.obj), false), favoritePriority);
    const showSections = showExtra();
    const favorites = connected() ? newDesigns() ? favoritesAtOpen : local.model.favorite() : [];
    const recents = local.model.recent();
    function toOptions(items, category) {
      if (!showSections) return [];
      return items.flatMap((item) => {
        const model = models().find((model2) => model2.providerID === item.providerID && model2.id === item.modelID);
        if (!model) return [];
        const provider = providers().get(model.providerID);
        return [{
          key: item,
          value: {
            providerID: model.providerID,
            modelID: model.id
          },
          title: model.name,
          releaseDate: model.time.released,
          description: provider?.name ?? model.providerID,
          category,
          footer: trailing(model, isFavorite(item)),
          onSelect: () => {
            props.onSelect(model.providerID, model.id);
          }
        }];
      });
    }
    const favoriteOptions = toOptions(favorites, "Favorites");
    const recentOptions = toOptions(recents.filter((item) => !favorites.some((fav) => fav.providerID === item.providerID && fav.modelID === item.modelID)), "Recent");
    const listed = modelOptions().filter((option) => {
      if (!showSections) return true;
      if (favorites.some((item) => item.providerID === option.value.providerID && item.modelID === option.value.modelID)) return false;
      if (recents.some((item) => item.providerID === option.value.providerID && item.modelID === option.value.modelID)) return false;
      return true;
    });
    if (!connected()) return prioritizeFavorites(listed, favoritePriority);
    return [...favoriteOptions, ...recentOptions, ...listed.filter((option) => option.category !== "Free"), ...listed.filter((option) => option.category === "Free")];
  });
  const title = createMemo(() => props.integrationID && data.location.integration.list(location.ref)?.find((item) => item.id === props.integrationID)?.name || "Select model");
  return createComponent2(DialogSelect, {
    searchInTitle: true,
    titlePlaceholder: "Search models",
    get options() {
      return options();
    },
    get actions() {
      return [{
        command: "model.dialog.provider",
        title: newDesigns() ? connected() ? "connect integration" : "view all integrations" : connected() ? "Connect an integration" : "View all integrations",
        selection: "none",
        onTrigger: props.onConnect
      }, {
        command: "model.dialog.favorite",
        title: newDesigns() ? (option) => isFavorite(option?.value) ? "unfavorite" : "favorite" : "Favorite",
        onTrigger: (option) => {
          local.model.toggleFavorite(option.value);
        }
      }];
    },
    onFilter: setQuery,
    flat: true,
    skipFilter: true,
    get title() {
      return title();
    },
    get current() {
      return local.model.standard();
    }
  });
}

export { DialogModel, openAfterSignIn };
