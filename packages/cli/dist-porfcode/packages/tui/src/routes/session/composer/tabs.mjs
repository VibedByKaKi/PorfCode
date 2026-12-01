import { createMemo, createEffect, on, untrack } from '../../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { createStore } from '../../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/store/dist/store.mjs';
import { ownedJobs } from '../../../util/session.mjs';

const order = ["subagents", "shell", "scripts", "terminals"];
const rank = (id) => {
  const index = order.indexOf(id);
  return index < 0 ? order.length : index;
};
function busyCounts(input) {
  const jobs = input.data.job.list(input.sessionID);
  return {
    scripts: jobs.filter((job) => job.kind === "codemode" && job.sessionID === input.sessionID).length,
    subagents: input.data.session.family(input.sessionID).filter(
      (id) => id !== input.sessionID && (input.data.session.status(id) === "running" || ownedJobs(jobs, id, (sessionID) => input.data.session.get(sessionID)?.parentID).length > 0)
    ).length,
    shells: input.data.shell.list(input.location).filter((shell) => shell.metadata.sessionID === input.sessionID).length
  };
}
function busyTab(input) {
  if (input.scripts) return "scripts";
  if (input.subagents) return "subagents";
  if (input.shells) return "shell";
  return "subagents";
}
function createComposerTabs(input) {
  const [store, setStore] = createStore({
    tabs: {},
    active: "",
    // Set once the user picks a tab, so a requested tab that registers late no longer takes over.
    chosen: false
  });
  const list = createMemo(() => Object.values(store.tabs).toSorted((a, b) => rank(a.id) - rank(b.id)));
  const pick = (tabs) => {
    const defaultTab = input.defaultTab();
    const match = defaultTab && tabs.find((tab) => tab.id === defaultTab);
    setStore("active", match ? match.id : tabs[0].id);
  };
  createEffect(
    on(
      () => [input.open(), input.defaultTab()],
      ([open]) => {
        setStore("chosen", false);
        const tabs = untrack(list);
        if (open && tabs.length > 0) pick(tabs);
      }
    )
  );
  createEffect(() => {
    const tabs = list();
    if (!input.open() || tabs.length === 0) return;
    const requested = input.defaultTab();
    const late = !store.chosen && requested && requested !== store.active && tabs.some((tab) => tab.id === requested);
    if (late || !tabs.some((tab) => tab.id === store.active)) pick(tabs);
  });
  return {
    list,
    active: () => store.active,
    setActive: (id) => setStore({ active: id, chosen: true }),
    register(tab) {
      setStore("tabs", tab.id, tab);
      if (!store.active) setStore("active", tab.id);
      return () => setStore("tabs", tab.id, void 0);
    }
  };
}

export { busyCounts, busyTab, createComposerTabs };
