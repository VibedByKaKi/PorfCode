import { connectClientMcp } from '../../../client/src/mcp.mjs';
import { createEffect, onCleanup, untrack } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useClientMcpExperiment } from '../config/index.mjs';
import { useClient } from './client.mjs';
import { useData } from './data.mjs';
import { useLocation } from './location.mjs';
import { useRoute } from './route.mjs';
import { useSessionTabs } from './session-tabs.mjs';
import { useSessionTerminals } from './session-terminals.mjs';

function ClientMcp() {
  const client = useClient();
  const enabled = useClientMcpExperiment();
  const data = useData();
  const location = useLocation();
  const route = useRoute();
  const tabs = useSessionTabs();
  const terminals = useSessionTerminals();
  const state = {};
  const openTerminal = async (calledBy) => {
    const result = await terminalFor(calledBy);
    if (typeof result !== "string") return result;
    return {
      content: [{
        type: "text",
        text: `Opened terminal ${result}`
      }]
    };
  };
  const writeTerminal = async (calledBy, text) => {
    if (typeof text !== "string") return failure("text must be a string");
    const result = await terminalFor(calledBy);
    if (typeof result !== "string") return result;
    terminals.write(result, new TextEncoder().encode(text));
    return {
      content: [{
        type: "text",
        text: `Wrote to terminal ${result}`
      }]
    };
  };
  const terminalFor = async (calledBy) => {
    if (!calledBy) return failure("Unknown session");
    if (!data.session.get(calledBy)) await data.session.sync(calledBy).catch(() => void 0);
    if (!data.session.get(calledBy)) return failure("Unknown session");
    await terminals.checked();
    if (!terminals.available()) return failure("This server does not support terminals");
    const root = data.session.root(calledBy);
    const routed = route.data.type === "session" ? route.data.sessionID : void 0;
    const target = routed && data.session.root(routed) === root ? routed : tabs.enabled() && tabs.tabs().some((tab) => tab.sessionID === root) ? root : void 0;
    if (!target) return failure("session not open in this TUI");
    if (!data.session.get(target)) await data.session.sync(target).catch(() => void 0);
    await terminals.refresh(target);
    const current = terminals.get(target);
    const existing = current.selectedTerminalID ?? current.terminals.at(-1)?.id;
    if (existing && existing !== current.selectedTerminalID) await terminals.selectTerminal(target, existing, {
      focus: false
    });
    return existing ?? (await terminals.newTerminal(target, {
      focus: false
    })).id;
  };
  const sync = () => {
    const url = client.url;
    const directory = location.ref?.directory ?? data.location.default().directory;
    const key = enabled() && url ? JSON.stringify([url, client.headers, directory]) : void 0;
    if (key === state.key) return;
    void state.connection?.close();
    state.key = key;
    state.connection = key && url ? untrack(() => connectClientMcp({
      url,
      name: "tui",
      directory,
      headers: client.headers,
      tools: [{
        name: "open_terminal",
        description: "Open a terminal for the current session in the user's TUI, without taking keyboard focus.",
        inputSchema: {
          type: "object"
        },
        handler: (_args, ctx) => openTerminal(ctx.sessionID)
      }, {
        name: "write_terminal",
        description: "Type text into the current session's terminal in the user's TUI, opening one first if needed. Text is sent as-is; include a trailing newline to run a command.",
        inputSchema: {
          type: "object",
          properties: {
            text: {
              type: "string",
              description: 'Text to send to the terminal, e.g. "ls\\n" to run ls.'
            }
          },
          required: ["text"]
        },
        handler: (args, ctx) => writeTerminal(ctx.sessionID, args.text)
      }]
    })) : void 0;
  };
  createEffect(sync);
  onCleanup(client.event.on("server.connected", sync));
  onCleanup(() => {
    state.key = void 0;
    void state.connection?.close();
  });
  return null;
}
function failure(text) {
  return {
    content: [{
      type: "text",
      text
    }],
    isError: true
  };
}

export { ClientMcp };
