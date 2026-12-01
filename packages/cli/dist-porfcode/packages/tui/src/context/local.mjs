import { createStore } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/store/dist/store.mjs';
import { dedupeWith } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Array.mjs';
import { createSimpleContext } from './helper.mjs';
import { createMemo, onCleanup, batch } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useEvent } from './event.mjs';
import path__default from 'path';
import { useTuiPaths } from './runtime.mjs';
import { useArgs } from './args.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { readJson, writeJsonAtomic } from '../util/persistence.mjs';
import { createModelPreferenceRepository, cycleModelSpeed, modelPreferenceKey, cycleModelVariant, recentModels, normalizeModelVariant, favoriteModels } from '../model-preference.mjs';
import { useTheme } from './theme.mjs';
import { useNewDesigns } from '../config/index.mjs';
import { useToast } from '../ui/toast.mjs';
import { useRoute } from './route.mjs';
import { useData } from './data.mjs';
import { usePermission } from './permission.mjs';
import { useLocation } from './location.mjs';
import { parse } from '../util/model.mjs';
import { RGBA2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

const {
  use: useLocal,
  provider: LocalProvider
} = createSimpleContext({
  name: "Local",
  init: () => {
    const data = useData();
    const toast = useToast();
    const theme = useTheme();
    const newDesigns = useNewDesigns();
    const route = useRoute();
    const paths = useTuiPaths();
    const args = useArgs();
    const event = useEvent();
    const permission = usePermission();
    const location = useLocation();
    const models = () => data.location.model.list(location.ref);
    const providers = () => data.location.provider.list(location.ref);
    const modelIndex = createMemo(() => new Map((models() ?? []).map((item) => [modelPreferenceKey({
      providerID: item.providerID,
      modelID: item.id
    }), item])));
    function findModel(model2) {
      return modelIndex().get(modelPreferenceKey(model2));
    }
    function isModelValid(model2) {
      return !!findModel(model2);
    }
    function standardModel(model2) {
      const base = findModel(model2)?.experimental?.speed?.base;
      const standard = base && {
        providerID: model2.providerID,
        modelID: base
      };
      return standard && isModelValid(standard) ? standard : model2;
    }
    function getFirstValidModel(...modelFns) {
      for (const modelFn of modelFns) {
        const model2 = modelFn();
        if (model2 && isModelValid(model2)) return model2;
      }
    }
    function createAgent() {
      const primaryAgents = createMemo(() => (data.location.agent.list(location.ref) ?? []).filter((agent2) => agent2.mode !== "subagent"));
      const agents = createMemo(() => primaryAgents().filter((agent2) => !agent2.hidden));
      const visibleAgents = createMemo(() => (data.location.agent.list(location.ref) ?? []).filter((agent2) => !agent2.hidden));
      const [agentStore, setAgentStore] = createStore({
        current: void 0,
        draftBySession: {}
      });
      onCleanup(event.on("session.deleted", (evt) => setAgentStore("draftBySession", evt.data.sessionID, void 0)));
      onCleanup(event.on("session.agent.selected", (evt) => {
        if (agentStore.draftBySession[evt.data.sessionID]?.agent === evt.data.agent) setAgentStore("draftBySession", evt.data.sessionID, {
          agent: void 0
        });
      }));
      const colors = createMemo(() => {
        const step = newDesigns() ? 400 : 200;
        return dedupeWith(theme.categorical.map((scale) => scale[step]), (first, second) => first.equals(second));
      });
      return {
        list() {
          return agents();
        },
        current() {
          const draft = route.data.type === "session" ? agentStore.draftBySession[route.data.sessionID] : void 0;
          const selected = route.data.type === "session" ? draft?.agent ?? (draft ? void 0 : args.agent) ?? data.session.get(route.data.sessionID)?.agent ?? agentStore.current : agentStore.current;
          return primaryAgents().find((agent2) => agent2.id === selected) ?? agents().at(0);
        },
        set(id) {
          if (!agents().some((agent2) => agent2.id === id)) return toast.show({
            variant: "warning",
            message: `Agent not found: ${id}`,
            duration: 3e3
          });
          batch(() => {
            const changed = this.current()?.id !== id;
            if (changed) model.remember();
            setAgentStore("current", id);
            if (route.data.type === "session") setAgentStore("draftBySession", route.data.sessionID, {
              agent: id
            });
            const selected = changed && route.data.type === "session" ? model.current() : void 0;
            if (selected) model.set(selected);
          });
        },
        move(direction) {
          batch(() => {
            const current = this.current();
            if (!current) return;
            let next = agents().findIndex((agent2) => agent2.id === current.id) + direction;
            if (next < 0) next = agents().length - 1;
            if (next >= agents().length) next = 0;
            const value = agents()[next];
            this.set(value.id);
          });
        },
        color(id) {
          const index = visibleAgents().findIndex((agent3) => agent3.id === id);
          if (index === -1) return colors()[0];
          const agent2 = visibleAgents()[index];
          if (agent2?.color) return RGBA2.fromHex(agent2.color);
          return colors()[index % colors().length];
        }
      };
    }
    const agent = createAgent();
    function createModel() {
      const [preferences, setPreferences] = createStore({
        ready: false,
        recent: [],
        favorite: [],
        variant: {},
        speed: {}
      });
      const [selectionState, setSelectionState] = createStore({
        newSessionModelByLocationAgent: {},
        selectionBySessionAgent: {}
      });
      const unique = (list) => dedupeWith(list.map(standardModel), (a, b) => modelPreferenceKey(a) === modelPreferenceKey(b));
      const recent = createMemo(() => unique(preferences.recent));
      const favorite = createMemo(() => unique(preferences.favorite));
      const speeds = (model2) => (models() ?? []).filter((item) => item.providerID === model2.providerID && item.experimental?.speed?.base === model2.modelID);
      const repository = createModelPreferenceRepository(path__default.join(paths.state, "model.json"));
      const pendingSelectionCommits = /* @__PURE__ */ new Map();
      const selectionKey = (value) => `${modelPreferenceKey(value)}:${normalizeModelVariant(value.variant) ?? "default"}`;
      function applyPreferences(value) {
        batch(() => {
          setPreferences("recent", value.recent);
          setPreferences("favorite", value.favorite);
          setPreferences("variant", value.variant);
          setPreferences("speed", value.speed);
          setPreferences("ready", true);
        });
      }
      onCleanup(repository.subscribe(applyPreferences));
      const configuredModel = createMemo(() => {
        const entry = data.location.config.list(location.ref)?.findLast((entry2) => entry2.type === "document" && entry2.info.model !== void 0);
        const configured = entry?.type === "document" ? entry.info.model : void 0;
        if (!configured) return;
        return typeof configured === "string" ? {
          ...parse(configured),
          variant: void 0
        } : {
          providerID: configured.providerID,
          modelID: configured.model,
          variant: configured.variant
        };
      });
      const fallbackModel = createMemo(() => {
        if (args.model) {
          const {
            providerID,
            modelID
          } = parse(args.model);
          if (isModelValid({
            providerID,
            modelID
          })) {
            return {
              providerID,
              modelID
            };
          }
        }
        const configured = configuredModel();
        if (configured && isModelValid(configured)) return configured;
        for (const item of preferences.recent) {
          if (isModelValid(item)) {
            return item;
          }
        }
        const model2 = models()?.[0];
        if (!model2) return void 0;
        return {
          providerID: model2.providerID,
          modelID: model2.id
        };
      });
      const newSessionModel = createMemo(() => {
        const a = agent.current();
        return getFirstValidModel(() => a && selectionState.newSessionModelByLocationAgent[locationAgentKey(a.id)], () => a?.model && {
          providerID: a.model.providerID,
          modelID: a.model.id
        }, fallbackModel);
      });
      const currentSelection = createMemo(() => {
        if (route.data.type === "session") return sessionSelection(route.data.sessionID);
        const model2 = newSessionModel();
        if (!model2) return;
        return preferredSelection(model2);
      });
      const currentModel = createMemo(() => {
        const selection = currentSelection();
        if (!selection) return;
        return {
          providerID: selection.providerID,
          modelID: selection.modelID
        };
      });
      function locationAgentKey(agentID) {
        const ref = location.ref ?? data.location.default();
        return `${JSON.stringify([ref.directory, ref.workspaceID])}:${agentID}`;
      }
      function preferredSelection(model2) {
        const speed = preferences.speed[modelPreferenceKey(model2)];
        const remembered = speed && speeds(model2).find((item) => item.experimental?.speed?.id === speed);
        const target = remembered ? {
          providerID: model2.providerID,
          modelID: remembered.id
        } : model2;
        const configured = agent.current()?.model;
        const fallback = configuredModel();
        const standard = standardModel(model2);
        const preferred = [standard, target, ...speeds(standard).map((item) => ({
          providerID: item.providerID,
          modelID: item.id
        }))].map((item) => preferences.variant[modelPreferenceKey(item)]).find((value) => value !== void 0);
        const variant = normalizeModelVariant(preferred ?? (configured?.providerID === model2.providerID && configured.id === model2.modelID ? configured.variant : void 0) ?? (fallback?.providerID === model2.providerID && fallback.modelID === model2.modelID ? fallback.variant : void 0));
        const info = findModel(target);
        return {
          providerID: target.providerID,
          modelID: target.modelID,
          variant: info?.variants.some((item) => item.id === variant) ? variant : void 0
        };
      }
      function durableSelection(sessionID) {
        const model2 = data.session.get(sessionID)?.model;
        if (!model2) return;
        return {
          providerID: model2.providerID,
          modelID: model2.id,
          variant: normalizeModelVariant(model2.variant)
        };
      }
      function sessionSelection(sessionID) {
        const current = agent.current();
        if (!current) return;
        const session2 = data.session.get(sessionID);
        const selected = selectionState.selectionBySessionAgent[sessionID]?.[current.id] ?? (!session2?.agent || session2.agent === current.id ? durableSelection(sessionID) : void 0);
        if (selected) {
          const info = models()?.find((item) => item.providerID === selected.providerID && item.id === selected.modelID);
          return {
            ...selected,
            variant: !info || info.variants.some((variant) => variant.id === selected.variant) ? selected.variant : void 0
          };
        }
        const model2 = newSessionModel();
        return model2 && preferredSelection(model2);
      }
      function setSessionSelection(sessionID, agentID, selection) {
        setSelectionState("selectionBySessionAgent", sessionID, {
          ...selectionState.selectionBySessionAgent[sessionID],
          [agentID]: selection
        });
      }
      function setSessionDraft(sessionID, selection) {
        const current = agent.current();
        if (!current) return;
        const durable = durableSelection(sessionID);
        const session2 = data.session.get(sessionID);
        setSessionSelection(sessionID, current.id, (!session2?.agent || session2.agent === current.id) && durable && selectionKey(durable) === selectionKey(selection) ? void 0 : selection);
      }
      function selectModel(model2) {
        if (route.data.type === "session") {
          const sessionID = route.data.sessionID;
          const current2 = sessionSelection(sessionID);
          setSessionDraft(sessionID, current2?.providerID === model2.providerID && current2.modelID === model2.modelID ? current2 : preferredSelection(model2));
          return true;
        }
        const current = agent.current();
        if (!current) return false;
        setSelectionState("newSessionModelByLocationAgent", locationAgentKey(current.id), model2);
        return true;
      }
      function reconcileSessionSelection(sessionID) {
        const expected = pendingSelectionCommits.get(sessionID);
        const durable = durableSelection(sessionID);
        if (!expected || !durable || data.session.get(sessionID)?.agent !== expected.agentID) return;
        if (selectionKey(durable) !== expected.selection) return;
        pendingSelectionCommits.delete(sessionID);
        if (route.data.type !== "session" || route.data.sessionID !== sessionID || agent.current()?.id !== expected.agentID) return;
        const draft = selectionState.selectionBySessionAgent[sessionID]?.[expected.agentID];
        if (draft && selectionKey(draft) === expected.selection) setSessionSelection(sessionID, expected.agentID, void 0);
      }
      onCleanup(event.on("session.model.selected", (evt) => reconcileSessionSelection(evt.data.sessionID)));
      onCleanup(event.on("session.agent.selected", (evt) => reconcileSessionSelection(evt.data.sessionID)));
      onCleanup(event.on("session.deleted", (evt) => {
        pendingSelectionCommits.delete(evt.data.sessionID);
        setSelectionState("selectionBySessionAgent", evt.data.sessionID, void 0);
      }));
      return {
        current: currentModel,
        selection: currentSelection,
        remember() {
          const current = agent.current();
          const selection = currentSelection();
          if (route.data.type !== "session" || !current || !selection) return;
          setSessionSelection(route.data.sessionID, current.id, {
            ...selection
          });
        },
        available(model2 = currentModel()) {
          return model2 ? isModelValid(model2) : false;
        },
        trackSessionCommit(sessionID, value, agentID) {
          const committed = {
            agentID,
            selection: selectionKey({
              providerID: value.providerID,
              modelID: value.id,
              variant: value.variant
            })
          };
          pendingSelectionCommits.set(sessionID, committed);
          reconcileSessionSelection(sessionID);
          return () => {
            if (pendingSelectionCommits.get(sessionID) === committed) pendingSelectionCommits.delete(sessionID);
          };
        },
        get ready() {
          return preferences.ready;
        },
        get catalogReady() {
          return models() !== void 0;
        },
        /** The current model at its standard speed: the entry that stands for it in a list of models. */
        standard: createMemo(() => {
          const model2 = currentModel();
          return model2 && standardModel(model2);
        }),
        /** Whether the model is offered as a speed of another model instead of as an entry of its own. */
        isSpeed(model2) {
          return modelPreferenceKey(standardModel(model2)) !== modelPreferenceKey(model2);
        },
        recent,
        favorite,
        parsed: createMemo(() => {
          const value = currentSelection();
          if (!value) {
            return {
              provider: "Connect a provider",
              model: "No provider selected",
              reasoning: false
            };
          }
          const provider = providers()?.find((item) => item.id === value.providerID);
          const info = findModel(value);
          return {
            provider: provider?.name ?? value.providerID,
            // The speed shows beside the name, so the name is the model's own.
            model: findModel(standardModel(value))?.name ?? `${value.modelID} (unavailable)`,
            reasoning: (info?.variants?.length ?? 0) !== 0
          };
        }),
        cycle(direction) {
          const current = currentSelection();
          if (!current) return;
          const list = recent().filter(isModelValid);
          const key = modelPreferenceKey(standardModel(current));
          const index = list.findIndex((item) => modelPreferenceKey(item) === key);
          let next = index === -1 ? direction === 1 ? 0 : list.length - 1 : index + direction;
          if (next < 0) next = list.length - 1;
          if (next >= list.length) next = 0;
          const val = list[next];
          if (!val) return;
          selectModel({
            ...val
          });
        },
        cycleFavorite(direction) {
          const favorites = favorite().filter((item) => isModelValid(item));
          if (!favorites.length) {
            toast.show({
              variant: "info",
              message: "Add a favorite model to use this shortcut",
              duration: 3e3
            });
            return;
          }
          const current = currentSelection();
          let index = -1;
          if (current) {
            const key = modelPreferenceKey(standardModel(current));
            index = favorites.findIndex((item) => modelPreferenceKey(item) === key);
          }
          if (index === -1) {
            index = direction === 1 ? 0 : favorites.length - 1;
          } else {
            index += direction;
            if (index < 0) index = favorites.length - 1;
            if (index >= favorites.length) index = 0;
          }
          const next = favorites[index];
          if (!next) return;
          if (!selectModel({
            ...next
          })) return;
          setPreferences("recent", recentModels(next, preferences.recent));
          void repository.addRecent(next).catch(() => void 0);
        },
        set(model2, options) {
          batch(() => {
            if (!isModelValid(model2)) return;
            if (!selectModel(model2)) return;
            if (options?.recent) {
              setPreferences("recent", recentModels(model2, preferences.recent));
              void repository.addRecent(model2).catch(() => void 0);
            }
          });
        },
        toggleFavorite(model2) {
          batch(() => {
            if (!isModelValid(model2)) return;
            const key = modelPreferenceKey(standardModel(model2));
            const same = (item) => modelPreferenceKey(standardModel(item)) === key;
            const exists = preferences.favorite.some(same);
            setPreferences("favorite", favoriteModels(model2, preferences.favorite, !exists, same));
            void repository.setFavorite(model2, !exists, same).catch(() => void 0);
          });
        },
        variant: {
          selected() {
            return currentSelection()?.variant;
          },
          current() {
            return this.selected();
          },
          list() {
            const m = currentSelection();
            if (!m) return [];
            return findModel(m)?.variants?.map((variant) => variant.id) ?? [];
          },
          set(value) {
            const m = currentSelection();
            if (!m) return;
            if (route.data.type === "session") {
              setSessionDraft(route.data.sessionID, {
                ...m,
                variant: normalizeModelVariant(value)
              });
            }
            const standard = standardModel(m);
            setPreferences("variant", modelPreferenceKey(standard), value ?? "default");
            void repository.saveVariant(standard, value).catch(() => void 0);
          },
          cycle() {
            const variants = this.list();
            if (variants.length === 0) return;
            this.set(cycleModelVariant(this.current(), variants));
          }
        },
        speed: {
          /** Undefined is the model's standard speed. */
          current() {
            const m = currentModel();
            if (!m || modelPreferenceKey(standardModel(m)) === modelPreferenceKey(m)) return;
            return findModel(m)?.experimental?.speed?.id;
          },
          /** The current model's other speeds, slowest first. */
          list() {
            const m = currentModel();
            if (!m) return [];
            const standard = standardModel(m);
            const price = findModel(standard)?.cost?.[0]?.input;
            return speeds(standard).flatMap((item) => {
              const speed = item.experimental?.speed;
              if (!speed) return [];
              return {
                id: speed.id,
                faster: speed.faster,
                /** Its input price against the standard speed's, when the model has prices. */
                price: price && item.cost?.[0] ? item.cost[0].input / price : void 0
              };
            });
          },
          set(value) {
            const m = currentSelection();
            if (!m) return;
            const standard = standardModel(m);
            const target = value ? speeds(standard).find((item) => item.experimental?.speed?.id === value)?.id : standard.modelID;
            if (!target) return;
            batch(() => {
              setPreferences("speed", modelPreferenceKey(standard), value);
              void repository.saveSpeed(standard, value).catch(() => void 0);
              if (route.data.type === "session") return setSessionDraft(route.data.sessionID, {
                ...m,
                modelID: target
              });
              const current = agent.current();
              if (current) setSelectionState("newSessionModelByLocationAgent", locationAgentKey(current.id), standard);
            });
          },
          cycle() {
            const list = this.list();
            if (list.length === 0) return;
            this.set(cycleModelSpeed(this.current(), list));
          }
        }
      };
    }
    const model = createModel();
    function createSession() {
      const [sessionStore, setSessionStore] = createStore({
        ready: false,
        pinned: []
      });
      const filePath = path__default.join(paths.state, "session.json");
      const state = {
        pending: false
      };
      function save() {
        if (!sessionStore.ready) {
          state.pending = true;
          return;
        }
        state.pending = false;
        void writeJsonAtomic(filePath, {
          pinned: sessionStore.pinned
        });
      }
      readJson(filePath).then((x) => {
        if (!x || typeof x !== "object") return;
        const pinned = x.pinned;
        if (Array.isArray(pinned)) setSessionStore("pinned", pinned.filter((item) => typeof item === "string"));
      }).catch(() => {
      }).finally(() => {
        setSessionStore("ready", true);
        if (state.pending) save();
      });
      const slots = createMemo(() => {
        const existing = new Set(data.session.list().filter((x) => x.parentID === void 0).map((x) => x.id));
        return sessionStore.pinned.filter((id) => existing.has(id)).slice(0, 9);
      });
      function prune(sessionID) {
        batch(() => {
          if (sessionStore.pinned.includes(sessionID)) {
            setSessionStore("pinned", sessionStore.pinned.filter((x) => x !== sessionID));
          }
          save();
        });
      }
      event.on("session.deleted", (evt) => {
        prune(evt.data.sessionID);
      });
      return {
        get ready() {
          return sessionStore.ready;
        },
        pinned() {
          return sessionStore.pinned;
        },
        slots,
        isPinned(sessionID) {
          return sessionStore.pinned.includes(sessionID);
        },
        togglePin(sessionID) {
          batch(() => {
            const exists = sessionStore.pinned.includes(sessionID);
            const next = exists ? sessionStore.pinned.filter((x) => x !== sessionID) : [...sessionStore.pinned, sessionID];
            setSessionStore("pinned", next);
            save();
          });
        },
        quickSwitch(slot) {
          const target = slots()[slot - 1];
          if (!target) return;
          if (route.data.type === "session" && route.data.sessionID === target) return;
          route.navigate({
            type: "session",
            sessionID: target
          });
        }
      };
    }
    const session = createSession();
    const result = {
      model,
      agent,
      session,
      permission
    };
    return result;
  }
});

export { LocalProvider, useLocal };
