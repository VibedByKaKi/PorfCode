import { useRenderer, createComponent as createComponent2, createElement, use, setProp, insert, createTextNode, insertNode, effect } from '../../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createMemo, createEffect, onMount, Show, For, onCleanup } from '../../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { createStore } from '../../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/store/dist/store.mjs';
import '../../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { useRouteData, useRoute } from '../../../context/route.mjs';
import { useData } from '../../../context/data.mjs';
import { useClient } from '../../../context/client.mjs';
import { useTheme } from '../../../context/theme.mjs';
import { useStorage } from '../../../context/storage.mjs';
import { titlecase } from '../../../util/locale.mjs';
import { Keymap } from '../../../context/keymap.mjs';
import { useComposerTab } from './context.mjs';
import { withTimestampedFallback } from '../../../../../util/src/session-title-fallback.mjs';
import { sessionFamily, ownedJobs } from '../../../util/session.mjs';
import { TextAttributes2 } from '../../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function SubagentsTab(props) {
  const renderer = useRenderer();
  const route = useRouteData();
  const data = useData();
  const client = useClient();
  const theme = useTheme();
  const navigate = useRoute().navigate;
  const composer = useComposerTab();
  const shortcuts = Keymap.useShortcuts();
  const session = createMemo(() => data.session.get(props.sessionID));
  const [store, setStore] = createStore({
    selected: 0
  });
  const [filter, updateFilter] = useStorage().memory("subagents-filter", {
    initial: {
      active: true
    }
  });
  const entries = createMemo(() => {
    if (!composer.active("subagents")) return [];
    const current = session();
    if (!current) return [];
    const jobs = data.job.list(data.session.root(current.id));
    const result = sessionFamily(data.session.list(), current.id).map(({
      session: session2,
      prefix
    }) => {
      const title = withTimestampedFallback(session2);
      const agentMatch = title.match(/@(\w+) subagent/);
      return {
        sessionID: session2.id,
        agent: session2.agent ? titlecase(session2.agent) : agentMatch ? titlecase(agentMatch[1]) : "Subagent",
        title: agentMatch ? title.replace(agentMatch[0], "").trim() || title : title,
        status: data.session.status(session2.id),
        jobs: ownedJobs(jobs, session2.id, (id) => data.session.get(id)?.parentID).map((job) => job.id),
        current: session2.id === route.sessionID,
        prefix
      };
    });
    return result.filter((entry) => filter.active === (entry.status === "running" || entry.jobs.length > 0));
  });
  let selectedSessionID = "";
  let wasActive = false;
  let scroll;
  const selectedEntry = createMemo(() => entries()[store.selected]);
  createEffect(() => {
    const active = composer.active("subagents");
    if (!active) {
      if (wasActive) {
        selectedSessionID = "";
        setStore("selected", 0);
      }
      wasActive = false;
      return;
    }
    const list = entries();
    if (selectedSessionID !== route.sessionID && list.length > 0) {
      const currentIdx = list.findIndex((e) => e.current);
      const next = currentIdx >= 0 ? currentIdx : 0;
      selectedSessionID = route.sessionID;
      setStore("selected", next);
      const scrollCurrentIntoView = () => scrollToIndex(next, true);
      scrollCurrentIntoView();
      renderer.requestAnimationFrame(() => renderer.requestAnimationFrame(scrollCurrentIntoView));
    }
    wasActive = true;
    if (store.selected >= list.length) moveTo(Math.max(0, list.length - 1));
  });
  function moveTo(next, center = false) {
    setStore("selected", next);
    scrollToIndex(next, center);
  }
  function scrollToIndex(index, center) {
    if (!scroll) return;
    if (center) {
      scroll.scrollTo(Math.max(0, index - Math.floor(scroll.viewport.height / 2)));
      return;
    }
    if (index >= scroll.scrollTop + scroll.viewport.height) {
      scroll.scrollTo(index - scroll.viewport.height + 1);
    }
    if (index < scroll.scrollTop) {
      scroll.scrollTo(index);
      if (index === 0) scroll.scrollTo(0);
    }
  }
  onMount(() => {
    const cleanup = composer.register({
      id: "subagents",
      label: "Subagents",
      hints: () => {
        const entry = selectedEntry();
        return [...entry && (entry.status === "running" || entry.jobs.length > 0) ? [{
          label: "interrupt",
          shortcut: shortcuts.get("composer.subagent.interrupt") ?? ""
        }] : [], {
          label: `show ${filter.active ? "inactive" : "active"}`,
          shortcut: shortcuts.get("composer.subagent.toggle-activity") ?? ""
        }];
      }
    });
    onCleanup(cleanup);
  });
  Keymap.createLayer(() => ({
    mode: "composer",
    enabled: () => composer.active("subagents"),
    priority: 1,
    commands: [{
      id: "composer.subagent.up",
      title: "Previous subagent",
      group: "Composer",
      run() {
        if (store.selected === 0) {
          composer.close();
          return;
        }
        moveTo(store.selected - 1, true);
      }
    }, {
      id: "composer.subagent.down",
      title: "Next subagent",
      group: "Composer",
      run() {
        const list = entries();
        if (list.length === 0) return;
        moveTo((store.selected + 1) % list.length, true);
      }
    }, {
      id: "composer.subagent.select",
      title: "Navigate to subagent",
      group: "Composer",
      run() {
        const entry = entries()[store.selected];
        if (entry) navigate({
          type: "session",
          sessionID: entry.sessionID
        });
      }
    }, {
      id: "composer.subagent.toggle-activity",
      title: "Toggle active subagents",
      group: "Composer",
      bind: "ctrl+a",
      run() {
        updateFilter((draft) => draft.active = !draft.active);
        setStore("selected", 0);
        scroll?.scrollTo(0);
      }
    }, {
      id: "composer.subagent.interrupt",
      title: "Interrupt subagent",
      group: "Composer",
      run() {
        const entry = selectedEntry();
        if (!entry) return;
        if (entry.status === "running") void client.api.session.interrupt({
          sessionID: entry.sessionID
        });
        entry.jobs.forEach((id) => void client.api.experimental.job.cancel({
          id
        }));
      }
    }]
  }));
  return createComponent2(Show, {
    get when() {
      return composer.active("subagents");
    },
    get children() {
      var _el$ = createElement("scrollbox");
      use((r) => scroll = r, _el$);
      setProp(_el$, "scrollbarOptions", {
        visible: false
      });
      setProp(_el$, "maxHeight", 5);
      insert(_el$, createComponent2(Show, {
        get when() {
          return entries().length > 0;
        },
        get fallback() {
          return (() => {
            var _el$2 = createElement("text"), _el$3 = createTextNode(` No `), _el$4 = createTextNode(` subagents`);
            insertNode(_el$2, _el$3);
            insertNode(_el$2, _el$4);
            insert(_el$2, () => filter.active ? "active" : "inactive", _el$4);
            effect((_$p) => setProp(_el$2, "fg", theme.text.muted, _$p));
            return _el$2;
          })();
        },
        get children() {
          return createComponent2(For, {
            get each() {
              return entries();
            },
            children: (entry, index) => {
              const active = createMemo(() => index() === store.selected);
              const status = createMemo(() => {
                if (entry.status === "running") return "Running";
                return "";
              });
              return (() => {
                var _el$5 = createElement("box"), _el$6 = createElement("box"), _el$7 = createElement("text"), _el$8 = createTextNode(`: `);
                insertNode(_el$5, _el$6);
                setProp(_el$5, "flexDirection", "row");
                setProp(_el$5, "paddingLeft", 1);
                setProp(_el$5, "paddingRight", 1);
                setProp(_el$5, "onMouseMove", () => setStore("selected", index()));
                setProp(_el$5, "onMouseUp", () => {
                  setStore("selected", index());
                  navigate({
                    type: "session",
                    sessionID: entry.sessionID
                  });
                });
                insertNode(_el$6, _el$7);
                setProp(_el$6, "flexGrow", 1);
                setProp(_el$6, "minWidth", 0);
                setProp(_el$6, "flexDirection", "row");
                insertNode(_el$7, _el$8);
                setProp(_el$7, "wrapMode", "none");
                insert(_el$7, () => entry.prefix, _el$8);
                insert(_el$7, () => entry.agent, _el$8);
                insert(_el$7, () => entry.title, null);
                insert(_el$5, createComponent2(Show, {
                  get when() {
                    return status();
                  },
                  get children() {
                    var _el$9 = createElement("text");
                    setProp(_el$9, "wrapMode", "none");
                    insert(_el$9, status);
                    effect((_$p) => setProp(_el$9, "fg", active() ? theme.text.action.primary.focused : theme.text.muted, _$p));
                    return _el$9;
                  }
                }), null);
                effect((_p$) => {
                  var _v$ = active() ? theme.background.action.primary.focused : entry.current ? theme.background.action.primary.selected : theme.background.action.primary.base, _v$2 = active() ? theme.text.action.primary.focused : entry.current ? theme.text.action.primary.selected : theme.text.action.primary.base, _v$3 = active() ? TextAttributes2.BOLD : void 0;
                  _v$ !== _p$.e && (_p$.e = setProp(_el$5, "backgroundColor", _v$, _p$.e));
                  _v$2 !== _p$.t && (_p$.t = setProp(_el$7, "fg", _v$2, _p$.t));
                  _v$3 !== _p$.a && (_p$.a = setProp(_el$7, "attributes", _v$3, _p$.a));
                  return _p$;
                }, {
                  e: void 0,
                  t: void 0,
                  a: void 0
                });
                return _el$5;
              })();
            }
          });
        }
      }));
      return _el$;
    }
  });
}

export { SubagentsTab };
