import { createComponent as createComponent2, createElement, insert, insertNode, createTextNode, effect, setProp } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createMemo, createSignal, createEffect, Show } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useData } from '../context/data.mjs';
import { useClient } from '../context/client.mjs';
import { a } from '../../../../node_modules/.bun/remeda@2.26.0/node_modules/remeda/dist/chunk-FDH4IRIM.mjs';
import { a as C } from '../../../../node_modules/.bun/remeda@2.26.0/node_modules/remeda/dist/chunk-3GOCSNFN.mjs';
import { DialogSelect } from '../ui/dialog-select.mjs';
import { useDialog } from '../ui/dialog.mjs';
import { useTheme } from '../context/theme.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { useToast } from '../ui/toast.mjs';
import { DialogErrorDetails } from './dialog-error-details.mjs';
import { DialogIntegration } from './dialog-integration.mjs';
import { useLocation } from '../context/location.mjs';
import { TextAttributes2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function statusError(status) {
  if (status.status === "failed" || status.status === "needs_auth") return status.error;
  return void 0;
}
function Status(props) {
  if (props.loading || props.status.status === "pending") {
    return "Connecting …";
  }
  if (props.status.status === "connected") {
    return (() => {
      var _el$ = createElement("span");
      insertNode(_el$, createTextNode(`Connected ✓`));
      effect((_$p) => setProp(_el$, "style", {
        attributes: TextAttributes2.BOLD
      }, _$p));
      return _el$;
    })();
  }
  if (props.status.status === "failed") {
    return "Failed !";
  }
  if (props.status.status === "needs_auth") {
    return "Sign in required →";
  }
  return "Disabled ○";
}
function DialogMcp(props = {}) {
  const data = useData();
  const dialog = useDialog();
  const client = useClient();
  const location = useLocation();
  const toast = useToast();
  const theme = useTheme().surface("dialog");
  const current = () => location.ref ?? data.location.default();
  const servers = createMemo(() => C(data.location.mcp.server.list(current()) ?? [], a((server) => server.name)));
  const initial = props.initialServer ? servers().find((server) => server.name === props.initialServer) : void 0;
  const [focused, setFocused] = createSignal(props.initialServer);
  const [detail, setDetail] = createSignal(props.details && initial?.status.status === "failed" ? initial : void 0);
  const [loading, setLoading] = createSignal(/* @__PURE__ */ new Set());
  const statusColor = (status) => {
    if (status.status === "connected") return theme.text.feedback.success.base;
    if (status.status === "failed") return theme.text.feedback.error.base;
    if (status.status === "needs_auth") return theme.text.feedback.warning.base;
    return theme.text.muted;
  };
  createEffect(() => {
    if (focused()) return;
    const first = servers()[0];
    if (first) setFocused(first.name);
  });
  const options = createMemo(() => {
    const loadingMcp = loading();
    return servers().map((server) => {
      const pending = loadingMcp.has(server.name) || server.status.status === "pending";
      return {
        value: server.name,
        title: server.name,
        footer: createComponent2(Status, {
          get status() {
            return server.status;
          },
          loading: pending
        }),
        footerColor: pending ? theme.text.muted : statusColor(server.status)
      };
    });
  });
  const focusedServer = createMemo(() => servers().find((server) => server.name === focused()));
  const toggleTitle = createMemo(() => {
    const status = focusedServer()?.status.status;
    if (status === "connected") return "disconnect";
    if (status === "failed") return "retry";
    if (status === "needs_auth") return "sign in";
    return "connect";
  });
  const focusedError = createMemo(() => {
    const server = focusedServer();
    if (server?.status.status === "needs_auth" && server.integrationID) return void 0;
    return server ? statusError(server.status) : void 0;
  });
  const select = (name) => {
    const server = servers().find((entry) => entry.name === name);
    if (!server) return;
    if (server.status.status === "needs_auth" && server.integrationID) {
      dialog.replace(() => createComponent2(DialogIntegration, {
        get integrationID() {
          return server.integrationID;
        },
        autoConnect: true,
        onConnected: () => dialog.replace(() => createComponent2(DialogMcp, {
          get initialServer() {
            return server.name;
          }
        }))
      }));
      return;
    }
    if (!statusError(server.status)) return;
    setDetail(server);
  };
  const toggle = (name) => {
    if (loading().has(name)) return;
    const server = servers().find((entry) => entry.name === name);
    if (!server || server.status.status === "pending") return;
    if (server.status.status === "needs_auth" && server.integrationID) {
      select(name);
      return;
    }
    setLoading((prev) => new Set(prev).add(name));
    const target = current();
    const input = {
      server: name,
      location: {
        directory: target.directory
      }
    };
    const call = server.status.status === "connected" ? client.api.experimental.mcp.disconnect(input) : client.api.experimental.mcp.connect(input);
    void call.catch(toast.error).finally(() => setLoading((prev) => {
      const next = new Set(prev);
      next.delete(name);
      return next;
    }));
  };
  return (() => {
    var _el$3 = createElement("box");
    insert(_el$3, createComponent2(Show, {
      get when() {
        return detail();
      },
      get fallback() {
        return createComponent2(DialogSelect, {
          title: "MCP servers",
          searchInTitle: true,
          titlePlaceholder: "Search MCP servers",
          get options() {
            return options();
          },
          preserveSelection: true,
          get focusTarget() {
            return props.initialServer;
          },
          onMove: (option) => setFocused(option.value),
          onSelect: (option) => select(option.value),
          get actions() {
            return [{
              title: toggleTitle(),
              command: "dialog.mcp.toggle",
              onTrigger: (option) => {
                setFocused(option.value);
                toggle(option.value);
              }
            }];
          },
          get footerHints() {
            return focusedError() ? [{
              title: "view error",
              label: "enter",
              group: "primary"
            }] : [];
          }
        });
      },
      children: (server) => createComponent2(DialogErrorDetails, {
        get title() {
          return `MCP server: ${server().name}`;
        },
        get error() {
          return statusError(server().status) ?? "Unknown MCP connection error";
        },
        get context() {
          return `Status: ${server().status.status}
Configuration: mcp.servers.${server().name}${server().integrationID ? `
Integration: ${server().integrationID}` : ""}`;
        },
        onBack: () => {
          setDetail(void 0);
          dialog.setSize("medium");
        }
      })
    }));
    return _el$3;
  })();
}

export { DialogMcp };
