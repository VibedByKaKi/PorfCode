import { createSignal, onCleanup } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { createSimpleContext } from './helper.mjs';
import { useClient } from './client.mjs';
import { useData } from './data.mjs';
import { useEvent } from './event.mjs';
import { useStorage } from './storage.mjs';

const {
  use: useSessionTerminals,
  provider: SessionTerminalsProvider
} = createSimpleContext({
  name: "SessionTerminals",
  init: () => {
    const client = useClient();
    const data = useData();
    const event = useEvent();
    const [available, setAvailable] = createSignal(false);
    const [focus, setFocus] = createSignal();
    const writers = /* @__PURE__ */ new Map();
    const pending = /* @__PURE__ */ new Map();
    const initial = Promise.withResolvers();
    let check = initial.promise;
    const storage = useStorage();
    const [store, update] = storage.store("session-terminal-selection", {
      initial: {
        sessions: {}
      }
    });
    const [terminals, updateTerminals] = storage.memory("session-terminals", {
      initial: {}
    });
    const refresh = async (sessionID) => {
      if (!terminals[sessionID]) updateTerminals((draft) => draft[sessionID] = []);
      const result = await client.api.experimental.persistentPty.list({
        sessionID
      });
      updateTerminals((draft) => draft[sessionID] = result);
      const selected = store.sessions[sessionID];
      if (!selected || result.some((terminal) => terminal.id === selected)) return;
      await update((draft) => {
        if (draft.sessions[sessionID] !== selected) return;
        draft.sessions[sessionID] = null;
      });
    };
    const selectTerminal = async (sessionID, ptyID, options) => {
      if (ptyID !== null && !terminals[sessionID]?.some((terminal) => terminal.id === ptyID)) return;
      setFocus(options?.focus === false ? void 0 : ptyID ?? void 0);
      await update((draft) => {
        draft.sessions[sessionID] = ptyID;
      });
    };
    for (const type of ["persistent-pty.added", "persistent-pty.removed", "persistent-pty.updated"]) {
      onCleanup(event.on(type, (evt) => {
        if (!available() || !terminals[evt.data.sessionID]) return;
        void refresh(evt.data.sessionID).catch((error) => console.error("Failed to refresh persistent terminal panes", error));
      }));
    }
    onCleanup(event.on("server.connected", () => {
      check = client.api.server.info().then((info) => {
        setAvailable(info.capabilities?.persistentPty !== false);
        if (!available()) return;
        Object.keys(terminals).forEach((sessionID) => {
          void refresh(sessionID).catch((error) => console.error("Failed to refresh persistent terminal panes", error));
        });
      }).catch((error) => {
        setAvailable(false);
        console.error("Failed to read server terminal support", error);
      }).finally(initial.resolve);
    }));
    return {
      available,
      async checked() {
        await check;
      },
      get(sessionID) {
        return {
          terminals: terminals[sessionID] ?? [],
          selectedTerminalID: store.sessions[sessionID] ?? null
        };
      },
      refresh,
      selectTerminal,
      async newTerminal(sessionID, options) {
        const session = data.session.get(sessionID);
        const terminal = await client.api.experimental.persistentPty.create({
          sessionID,
          args: [],
          cwd: session?.location.directory,
          title: "Terminal",
          env: {}
        });
        await refresh(sessionID);
        await selectTerminal(sessionID, terminal.id, options);
        return terminal;
      },
      write(ptyID, data2) {
        const writer = writers.get(ptyID);
        if (writer) return writer(data2);
        pending.set(ptyID, [...pending.get(ptyID) ?? [], data2]);
      },
      attachWriter(ptyID, writer) {
        writers.set(ptyID, writer);
        pending.get(ptyID)?.forEach(writer);
        pending.delete(ptyID);
        return () => {
          if (writers.get(ptyID) === writer) writers.delete(ptyID);
        };
      },
      shouldFocus(ptyID) {
        return focus() === ptyID;
      },
      clearFocus(ptyID) {
        setFocus((current) => current === ptyID ? void 0 : current);
      }
    };
  }
});

export { SessionTerminalsProvider, useSessionTerminals };
