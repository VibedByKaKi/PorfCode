import { createComponent as createComponent2, createElement, insertNode, setProp, createTextNode, effect, insert, memo as memo2, useTerminalDimensions, use } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { openUrl } from '../../../util/src/open.mjs';
import { createMemo, createEffect, createSignal, onMount, onCleanup, Show, For } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { createStore } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/store/dist/store.mjs';
import { useNewDesigns } from '../config/index.mjs';
import { useClipboard } from '../context/clipboard.mjs';
import { useData } from '../context/data.mjs';
import { useClient } from '../context/client.mjs';
import { Keymap } from '../context/keymap.mjs';
import { useLocation } from '../context/location.mjs';
import { useTheme } from '../context/theme.mjs';
import { useDialog, DIALOG_LIST_INSET, DialogLayout, DialogBleed, DIALOG_INSET, DialogHeader, DialogFooter } from '../ui/dialog.mjs';
import { DialogPrompt } from '../ui/dialog-prompt.mjs';
import { DialogSelect } from '../ui/dialog-select.mjs';
import { Link } from '../ui/link.mjs';
import { useToast } from '../ui/toast.mjs';
import { errorMessage } from '../util/error.mjs';
import { formLabel, formRows, formInitialValues, formSelected, formValidateValue, formToggleMultiselect } from '../util/form.mjs';

const INTEGRATION_PRIORITY = {
  opencode: 0,
  "opencode-go": 1,
  "google-ai-plan": 2,
  openai: 3,
  anthropic: 4,
  "claude-agent": 5,
  "github-copilot": 6,
  google: 7
};
const CANCELLED = Symbol("cancelled");
const CUSTOM = Symbol("custom");
const OPEN = Symbol("open");
const SUBMIT = Symbol("submit");
const OAUTH_CODE = /[A-Z0-9]{4}-[A-Z0-9]{4,5}/;
function integrationOptions(list) {
  return list.filter((integration) => integration.id !== "opencode-go" || credentialConnections(integration).length > 0).toSorted((a, b) => (INTEGRATION_PRIORITY[a.id] ?? 99) - (INTEGRATION_PRIORITY[b.id] ?? 99) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}
function connectMethods(integration) {
  return integration.methods.filter((method) => method.type !== "env").toSorted((a, b) => Number(a.type === "key") - Number(b.type === "key"));
}
function credentialConnections(integration) {
  return integration.connections.filter((connection) => connection.type === "credential");
}
function connectionSummary(integration) {
  const connections = integration.connections;
  if (connections.length > 1) return `${connections.length} connections`;
  const connection = connections[0];
  if (!connection) return "";
  return connection.type === "credential" ? connection.label : `$${connection.name}`;
}
function DialogIntegration(props = {}) {
  const data = useData();
  const currentLocation = useLocation();
  const dialog = useDialog();
  const theme = useTheme().surface("dialog");
  const location = currentLocation.ref ?? data.location.default();
  const integrations = createMemo(() => integrationOptions(data.location.integration.list(location) ?? []).filter((integration) => props.integrationID === void 0 ? integration.metadata?.source !== "mcp" : integration.id === props.integrationID));
  createEffect(() => {
    if (!props.autoConnect) return;
    const integration = integrations()[0];
    if (!integration) return;
    const methods = connectMethods(integration);
    if (credentialConnections(integration).length) {
      manageConnections(integration, methods, location, dialog, props.onConnected);
      return;
    }
    selectMethod(integration, methods, location, dialog, props.onConnected);
  });
  const options = createMemo(() => {
    return integrations().map((integration) => {
      const methods = connectMethods(integration);
      const credentials = credentialConnections(integration);
      let category = "Services";
      if (integration.id in INTEGRATION_PRIORITY) category = "Popular";
      const status = integration.connections[0]?.status;
      return {
        title: integration.name,
        value: integration.id,
        // Matches the ID too, so "google" finds the Google integration that shows as "Gemini API key".
        searchText: integration.id,
        description: methods.length === 0 ? "Environment only" : void 0,
        footer: status ? "Sign in required →" : connectionSummary(integration) || void 0,
        footerColor: status ? theme.text.feedback.warning.base : void 0,
        category,
        disabled: methods.length === 0 && credentials.length === 0,
        gutter: integration.connections.length > 0 && !status ? () => (() => {
          var _el$ = createElement("text");
          insertNode(_el$, createTextNode(`✓`));
          effect((_$p) => setProp(_el$, "fg", theme.text.feedback.success.base, _$p));
          return _el$;
        })() : void 0,
        onSelect: () => {
          if (credentials.length) return manageConnections(integration, methods, location, dialog, props.onConnected);
          return selectMethod(integration, methods, location, dialog, props.onConnected);
        }
      };
    });
  });
  return createComponent2(DialogSelect, {
    title: "Connect an integration",
    get options() {
      return options();
    },
    get emptyView() {
      return (() => {
        var _el$3 = createElement("box"), _el$4 = createElement("text");
        insertNode(_el$3, _el$4);
        setProp(_el$3, "paddingLeft", DIALOG_LIST_INSET);
        setProp(_el$3, "paddingRight", DIALOG_LIST_INSET);
        insertNode(_el$4, createTextNode(`No integrations available`));
        effect((_$p) => setProp(_el$4, "fg", theme.text.muted, _$p));
        return _el$3;
      })();
    },
    get noMatchView() {
      return (() => {
        var _el$6 = createElement("box"), _el$7 = createElement("text");
        insertNode(_el$6, _el$7);
        setProp(_el$6, "paddingLeft", DIALOG_LIST_INSET);
        setProp(_el$6, "paddingRight", DIALOG_LIST_INSET);
        insertNode(_el$7, createTextNode(`No integrations found`));
        effect((_$p) => setProp(_el$7, "fg", theme.text.muted, _$p));
        return _el$6;
      })();
    }
  });
}
function manageConnections(integration, methods, location, dialog, onConnected) {
  dialog.replace(() => {
    const data = useData();
    const client = useClient();
    const toast = useToast();
    const theme = useTheme().surface("dialog");
    const shortcuts = Keymap.useShortcuts();
    const newDesigns = useNewDesigns();
    const [deleting, setDeleting] = createSignal();
    const [selected, setSelected] = createSignal(methods.length ? "add" : credentialConnections(integration)[0]?.id);
    const current = createMemo(() => data.location.integration.list(location)?.find((item) => item.id === integration.id));
    return createComponent2(DialogSelect, {
      get title() {
        return integration.name;
      },
      get current() {
        return credentialConnections(current() ?? integration)[0]?.id;
      },
      focusCurrent: false,
      preserveSelection: true,
      onMove: (option) => {
        setSelected(option.value);
        setDeleting(void 0);
      },
      get options() {
        return [...methods.length ? [{
          title: "Add account",
          value: "add",
          onSelect: () => selectMethod(current() ?? integration, methods, location, dialog, onConnected)
        }] : [], ...credentialConnections(current() ?? integration).toSorted((a, b) => a.label.localeCompare(b.label) || a.id.localeCompare(b.id)).map((connection) => {
          const confirming = deleting() === connection.id;
          return {
            title: confirming ? `Press ${shortcuts.get("dialog.integration.delete")} again to confirm` : connection.label,
            value: connection.id,
            footer: connection.status ? "Sign in required →" : void 0,
            footerColor: connection.status ? theme.text.feedback.warning.base : void 0,
            category: "Connected accounts",
            bg: confirming ? theme.background.action.destructive.focused : void 0,
            fg: confirming ? theme.text.action.destructive.focused : void 0,
            onSelect: () => {
              if (connection.status?.url) return void openUrl(connection.status.url).catch(toast.error);
              if (connection.status) return selectMethod(current() ?? integration, methods, location, dialog, onConnected);
              if (credentialConnections(current() ?? integration)[0]?.id === connection.id) return;
              void client.api.credential.activate({
                credentialID: connection.id
              }).catch(toast.error);
            }
          };
        })];
      },
      get actions() {
        return [{
          command: "dialog.integration.rename",
          title: "rename",
          hidden: selected() === "add",
          disabled: (option) => !option || option.value === "add",
          onTrigger: (option) => {
            dialog.replace(() => createComponent2(DialogPrompt, {
              title: "Rename account",
              placeholder: "Account name",
              get value() {
                return credentialConnections(current() ?? integration).find((item) => item.id === option.value)?.label;
              },
              onConfirm: (value) => {
                const label = value.trim();
                if (!label) return;
                void client.api.credential.update({
                  credentialID: option.value,
                  label
                }).then(() => manageConnections(integration, methods, location, dialog, onConnected)).catch(toast.error);
              }
            }));
          }
        }, {
          command: "dialog.integration.delete",
          title: newDesigns() ? "remove account" : "delete",
          hidden: selected() === "add",
          disabled: (option) => !option || option.value === "add",
          onTrigger: (option) => {
            if (deleting() !== option.value) return setDeleting(option.value);
            const final = credentialConnections(current() ?? integration).length === 1;
            void client.api.credential.remove({
              credentialID: option.value
            }).then(() => {
              setDeleting(void 0);
              if (!final) return;
              toast.show({
                variant: "success",
                message: `Disconnected ${integration.name}`
              });
              dialog.clear();
            }).catch((error) => {
              setDeleting(void 0);
              toast.error(error);
            });
          }
        }];
      }
    });
  });
}
function selectMethod(integration, methods, location, dialog, onConnected) {
  if (methods.length === 1) return openMethod(integration, methods[0], location, dialog, onConnected);
  dialog.replace(() => {
    const newDesigns = useNewDesigns();
    return createComponent2(DialogSelect, {
      get title() {
        return `Connect ${integration.name}`;
      },
      get renderFilter() {
        return !newDesigns();
      },
      get options() {
        return methods.map((method) => ({
          title: method.type === "key" ? method.label ?? "API key" : method.label,
          value: method.type === "key" ? "key" : method.id,
          onSelect: () => openMethod(integration, method, location, dialog, onConnected)
        }));
      }
    });
  });
}
function openMethod(integration, method, location, dialog, onConnected) {
  if (method.type === "key") {
    void beginKey(integration, method, location, dialog, onConnected);
    return;
  }
  if (method.type === "command") {
    dialog.replace(() => createComponent2(CommandStarting, {
      integration,
      method,
      location,
      onConnected
    }));
    return;
  }
  if (method.type === "external") {
    void beginExternal(integration, method, location, dialog, onConnected);
    return;
  }
  void beginOAuth(integration, method, location, dialog, onConnected);
}
async function beginExternal(integration, method, location, dialog, onConnected) {
  const answer = method.form ? await formAnswer(dialog, method.label, method.form) : void 0;
  if (answer === null) return;
  dialog.replace(() => createComponent2(ExternalStarting, {
    integration,
    method,
    location,
    answer,
    onConnected
  }));
}
function ExternalStarting(props) {
  const data = useData();
  const dialog = useDialog();
  const client = useClient();
  const toast = useToast();
  onMount(() => {
    void client.api.integration.connect.external({
      integrationID: props.integration.id,
      location: locationQuery(props.location),
      methodID: props.method.id,
      ...props.answer ? {
        answer: props.answer
      } : {}
    }).then(() => connected(props.integration, props.location, data, dialog, toast, props.onConnected)).catch((cause) => {
      toast.show({
        variant: "error",
        message: errorMessage(cause)
      });
      dialog.clear();
    });
  });
  return createComponent2(OAuthView, {
    get title() {
      return props.method.label;
    },
    message: "Connecting…"
  });
}
async function beginKey(integration, method, location, dialog, onConnected) {
  const answer = method.form ? await formAnswer(dialog, method.label ?? `Connect ${integration.name}`, method.form) : void 0;
  if (answer === null) return;
  dialog.replace(() => createComponent2(KeyMethod, {
    integration,
    method,
    location,
    answer,
    onConnected
  }));
}
function CommandStarting(props) {
  const dialog = useDialog();
  const client = useClient();
  const toast = useToast();
  let closed = false;
  let handedOff = false;
  onMount(() => {
    void client.api.integration.command.connect({
      integrationID: props.integration.id,
      methodID: props.method.id,
      location: locationQuery(props.location)
    }).then((result) => {
      if (closed) {
        void client.api.integration.command.cancel({
          integrationID: props.integration.id,
          attemptID: result.data.attemptID,
          location: locationQuery(props.location)
        });
        return;
      }
      handedOff = true;
      dialog.replace(() => createComponent2(CommandPending, {
        get integration() {
          return props.integration;
        },
        get title() {
          return props.method.label;
        },
        get attempt() {
          return result.data;
        },
        get location() {
          return props.location;
        },
        get onConnected() {
          return props.onConnected;
        }
      }));
    }).catch((cause) => {
      if (closed) return;
      toast.show({
        variant: "error",
        message: errorMessage(cause)
      });
      dialog.clear();
    });
  });
  onCleanup(() => {
    if (!handedOff) closed = true;
  });
  return createComponent2(CommandView, {
    get title() {
      return props.method.label;
    },
    output: "",
    message: "Starting command…"
  });
}
function CommandPending(props) {
  const data = useData();
  const dialog = useDialog();
  const client = useClient();
  const toast = useToast();
  const [output, setOutput] = createSignal("");
  let timer;
  let settled = false;
  const poll = () => {
    void client.api.integration.command.status({
      integrationID: props.integration.id,
      attemptID: props.attempt.attemptID,
      location: locationQuery(props.location)
    }).then((result) => {
      const status = result.data;
      if (status.status === "pending") {
        setOutput(status.message ?? "");
        timer = setTimeout(poll, 500);
        return;
      }
      settled = true;
      if (status.status === "complete") {
        void connected(props.integration, props.location, data, dialog, toast, props.onConnected);
        return;
      }
      toast.show({
        variant: "error",
        message: status.status === "failed" ? status.message : "Authentication expired"
      });
      dialog.clear();
    }).catch((cause) => {
      settled = true;
      toast.show({
        variant: "error",
        message: errorMessage(cause)
      });
      dialog.clear();
    });
  };
  onMount(poll);
  onCleanup(() => {
    if (timer) clearTimeout(timer);
    if (settled) return;
    void client.api.integration.command.cancel({
      integrationID: props.integration.id,
      attemptID: props.attempt.attemptID,
      location: locationQuery(props.location)
    });
  });
  return createComponent2(CommandView, {
    get title() {
      return props.title;
    },
    get output() {
      return output();
    },
    message: "Waiting for command to finish…"
  });
}
function CommandView(props) {
  const dialog = useDialog();
  const theme = useTheme().surface("dialog");
  const overlayTheme = useTheme();
  onMount(() => dialog.setSize("large"));
  return createComponent2(DialogLayout, {
    get header() {
      return createComponent2(DialogHeader, {
        get title() {
          return props.title;
        },
        closeLabel: "esc close"
      });
    },
    get children() {
      var _el$9 = createElement("box"), _el$10 = createElement("text");
      insertNode(_el$9, _el$10);
      setProp(_el$9, "gap", 1);
      insert(_el$9, createComponent2(DialogBleed, {
        get children() {
          var _el$0 = createElement("box"), _el$1 = createElement("text");
          insertNode(_el$0, _el$1);
          setProp(_el$0, "paddingLeft", DIALOG_INSET);
          setProp(_el$0, "paddingRight", DIALOG_INSET);
          setProp(_el$0, "paddingTop", 1);
          setProp(_el$0, "paddingBottom", 1);
          insert(_el$1, () => props.output.trim());
          effect((_p$) => {
            var _v$ = overlayTheme.background.raised.high, _v$2 = overlayTheme.text.base;
            _v$ !== _p$.e && (_p$.e = setProp(_el$0, "backgroundColor", _v$, _p$.e));
            _v$2 !== _p$.t && (_p$.t = setProp(_el$1, "fg", _v$2, _p$.t));
            return _p$;
          }, {
            e: void 0,
            t: void 0
          });
          return _el$0;
        }
      }), _el$10);
      insert(_el$10, () => props.message);
      effect((_$p) => setProp(_el$10, "fg", theme.text.muted, _$p));
      return _el$9;
    }
  });
}
function KeyMethod(props) {
  const data = useData();
  const dialog = useDialog();
  const client = useClient();
  const toast = useToast();
  const theme = useTheme().surface("dialog");
  const [error, setError] = createSignal();
  return createComponent2(DialogPrompt, {
    get title() {
      return props.method.label ?? `Connect ${props.integration.name}`;
    },
    placeholder: "API key",
    onConfirm: (key) => {
      if (!key) return;
      void client.api.integration.connect.key({
        integrationID: props.integration.id,
        location: locationQuery(props.location),
        key,
        ...props.answer ? {
          answer: props.answer
        } : {}
      }).then(() => connected(props.integration, props.location, data, dialog, toast, props.onConnected)).catch((cause) => setError(errorMessage(cause)));
    },
    description: () => createComponent2(Show, {
      get when() {
        return error();
      },
      children: (value) => (() => {
        var _el$11 = createElement("text");
        insert(_el$11, value);
        effect((_$p) => setProp(_el$11, "fg", theme.text.feedback.error.base, _$p));
        return _el$11;
      })()
    })
  });
}
async function beginOAuth(integration, method, location, dialog, onConnected) {
  const answer = method.form ? await formAnswer(dialog, method.label, method.form) : void 0;
  if (answer === null) return;
  dialog.replace(() => createComponent2(OAuthStarting, {
    integration,
    method,
    location,
    answer,
    onConnected
  }));
}
function OAuthStarting(props) {
  const dialog = useDialog();
  const client = useClient();
  const toast = useToast();
  onMount(() => {
    void client.api.integration.oauth.connect({
      integrationID: props.integration.id,
      location: locationQuery(props.location),
      methodID: props.method.id,
      ...props.answer ? {
        answer: props.answer
      } : {}
    }).then((result) => {
      if (result.data.mode === "code") {
        dialog.replace(() => createComponent2(OAuthCode, {
          get integration() {
            return props.integration;
          },
          get title() {
            return props.method.label;
          },
          get attempt() {
            return result.data;
          },
          get location() {
            return props.location;
          },
          get onConnected() {
            return props.onConnected;
          }
        }));
        return;
      }
      dialog.replace(() => createComponent2(OAuthAuto, {
        get integration() {
          return props.integration;
        },
        get title() {
          return props.method.label;
        },
        get attempt() {
          return result.data;
        },
        get location() {
          return props.location;
        },
        get onConnected() {
          return props.onConnected;
        }
      }));
    }).catch((cause) => {
      toast.show({
        variant: "error",
        message: errorMessage(cause)
      });
      dialog.clear();
    });
  });
  return createComponent2(OAuthView, {
    get title() {
      return props.method.label;
    },
    message: "Starting authorization…"
  });
}
function OAuthAuto(props) {
  const data = useData();
  const dialog = useDialog();
  const client = useClient();
  const toast = useToast();
  const clipboard = useClipboard();
  const newDesigns = useNewDesigns();
  const theme = useTheme().surface("dialog");
  let timer;
  let settled = false;
  const open = () => {
    openUrl(props.attempt.url).catch(() => toast.show({
      message: "Could not open the browser. Copy the URL and continue manually.",
      variant: "error"
    }));
  };
  const copy = () => {
    const value = props.attempt.instructions.match(OAUTH_CODE)?.[0] ?? props.attempt.url;
    clipboard.write(value).then(() => toast.show({
      message: "Copied to clipboard",
      variant: "info"
    })).catch(toast.error);
  };
  const [error, setError] = createSignal();
  const paste = (value) => {
    if (!value.trim()) return open();
    setError(void 0);
    void client.api.integration.oauth.complete({
      integrationID: props.integration.id,
      attemptID: props.attempt.attemptID,
      location: locationQuery(props.location),
      code: value
    }).catch((cause) => setError(errorMessage(cause)));
  };
  Keymap.createLayer(() => ({
    mode: "modal",
    // The paste prompt owns typing and Enter.
    enabled: !props.attempt.paste,
    commands: [{
      bind: newDesigns() ? "return" : "o",
      title: "Open authorization URL",
      group: "Dialog",
      run: open
    }, {
      bind: "c",
      title: "Copy authorization details",
      group: "Dialog",
      run: copy
    }]
  }));
  const poll = () => {
    void client.api.integration.oauth.status({
      integrationID: props.integration.id,
      attemptID: props.attempt.attemptID,
      location: locationQuery(props.location)
    }).then((result) => {
      const status = result.data;
      if (status.status === "pending") {
        timer = setTimeout(poll, 500);
        return;
      }
      settled = true;
      if (status.status === "complete") {
        void connected(props.integration, props.location, data, dialog, toast, props.onConnected);
        return;
      }
      toast.show({
        variant: "error",
        message: status.status === "failed" ? status.message : "Authorization expired"
      });
      dialog.clear();
    }).catch((cause) => {
      settled = true;
      toast.show({
        variant: "error",
        message: errorMessage(cause)
      });
      dialog.clear();
    });
  };
  onMount(poll);
  onCleanup(() => {
    if (timer) clearTimeout(timer);
    if (settled) return;
    void client.api.integration.oauth.cancel({
      integrationID: props.integration.id,
      attemptID: props.attempt.attemptID,
      location: locationQuery(props.location)
    });
  });
  return createComponent2(Show, {
    get when() {
      return props.attempt.paste;
    },
    get fallback() {
      return createComponent2(OAuthView, {
        get title() {
          return props.title;
        },
        get url() {
          return props.attempt.url;
        },
        get instructions() {
          return props.attempt.instructions;
        },
        message: "Waiting for authorization…",
        onCopy: copy,
        onOpen: open
      });
    },
    get children() {
      return createComponent2(DialogPrompt, {
        get title() {
          return props.title;
        },
        placeholder: "Redirect URL",
        onConfirm: paste,
        actions: [{
          title: "copy link",
          command: "dialog.integration.copy",
          commandTitle: "Copy authorization link",
          onTrigger: copy
        }],
        description: () => (() => {
          var _el$12 = createElement("box"), _el$13 = createElement("text"), _el$14 = createElement("text");
          insertNode(_el$12, _el$13);
          insertNode(_el$12, _el$14);
          setProp(_el$12, "gap", 1);
          insert(_el$13, () => props.attempt.instructions);
          insert(_el$12, createComponent2(Link, {
            get href() {
              return props.attempt.url;
            },
            get fg() {
              return theme.markdown.link;
            }
          }), _el$14);
          insertNode(_el$14, createTextNode(`Waiting for authorization… Press enter to open the link. If the browser can't reach this machine, paste the URL it was redirected to.`));
          insert(_el$12, createComponent2(Show, {
            get when() {
              return error();
            },
            children: (value) => (() => {
              var _el$16 = createElement("text");
              insert(_el$16, value);
              effect((_$p) => setProp(_el$16, "fg", theme.text.feedback.error.base, _$p));
              return _el$16;
            })()
          }), null);
          effect((_p$) => {
            var _v$3 = theme.text.muted, _v$4 = theme.text.muted;
            _v$3 !== _p$.e && (_p$.e = setProp(_el$13, "fg", _v$3, _p$.e));
            _v$4 !== _p$.t && (_p$.t = setProp(_el$14, "fg", _v$4, _p$.t));
            return _p$;
          }, {
            e: void 0,
            t: void 0
          });
          return _el$12;
        })()
      });
    }
  });
}
function OAuthCode(props) {
  const data = useData();
  const dialog = useDialog();
  const client = useClient();
  const toast = useToast();
  const theme = useTheme().surface("dialog");
  const [error, setError] = createSignal();
  let settled = false;
  onCleanup(() => {
    if (settled) return;
    void client.api.integration.oauth.cancel({
      integrationID: props.integration.id,
      attemptID: props.attempt.attemptID,
      location: locationQuery(props.location)
    });
  });
  return createComponent2(DialogPrompt, {
    get title() {
      return props.title;
    },
    placeholder: "Authorization code",
    onConfirm: (code) => {
      if (!code) return;
      void client.api.integration.oauth.complete({
        integrationID: props.integration.id,
        attemptID: props.attempt.attemptID,
        location: locationQuery(props.location),
        code
      }).then(() => {
        settled = true;
        return connected(props.integration, props.location, data, dialog, toast, props.onConnected);
      }).catch((cause) => setError(errorMessage(cause)));
    },
    description: () => (() => {
      var _el$17 = createElement("box"), _el$18 = createElement("text");
      insertNode(_el$17, _el$18);
      setProp(_el$17, "gap", 1);
      insert(_el$18, () => props.attempt.instructions);
      insert(_el$17, createComponent2(Link, {
        get href() {
          return props.attempt.url;
        },
        get fg() {
          return theme.markdown.link;
        }
      }), null);
      insert(_el$17, createComponent2(Show, {
        get when() {
          return error();
        },
        children: (value) => (() => {
          var _el$19 = createElement("text");
          insert(_el$19, value);
          effect((_$p) => setProp(_el$19, "fg", theme.text.feedback.error.base, _$p));
          return _el$19;
        })()
      }), null);
      effect((_$p) => setProp(_el$18, "fg", theme.text.muted, _$p));
      return _el$17;
    })()
  });
}
function OAuthView(props) {
  const theme = useTheme().surface("dialog");
  return createComponent2(DialogLayout, {
    get header() {
      return createComponent2(DialogHeader, {
        get title() {
          return props.title;
        }
      });
    },
    get footer() {
      return {
        actions: {
          primary: [...props.onCopy ? [{
            title: props.instructions?.match(OAUTH_CODE) ? "copy code" : "copy link",
            key: "c",
            onTrigger: props.onCopy
          }] : [], ...props.onOpen ? [{
            title: "open link",
            key: "enter",
            onTrigger: props.onOpen
          }] : []]
        }
      };
    },
    get legacyFooter() {
      return createComponent2(DialogFooter, {
        get actions() {
          return {
            secondary: [...props.onOpen ? [{
              title: "open",
              key: "o"
            }] : [], ...props.onCopy ? [{
              title: "copy",
              key: "c"
            }] : []]
          };
        }
      });
    },
    get children() {
      var _el$20 = createElement("box"), _el$21 = createElement("text");
      insertNode(_el$20, _el$21);
      setProp(_el$20, "gap", 1);
      insert(_el$20, createComponent2(Show, {
        get when() {
          return props.url;
        },
        children: (url) => (() => {
          var _el$22 = createElement("box");
          setProp(_el$22, "gap", 1);
          insert(_el$22, createComponent2(Link, {
            get href() {
              return url();
            },
            get fg() {
              return theme.markdown.link;
            }
          }), null);
          insert(_el$22, createComponent2(Show, {
            get when() {
              return props.instructions;
            },
            children: (instructions) => (() => {
              var _el$23 = createElement("text");
              insert(_el$23, instructions);
              effect((_$p) => setProp(_el$23, "fg", theme.text.muted, _$p));
              return _el$23;
            })()
          }), null);
          return _el$22;
        })()
      }), _el$21);
      insert(_el$21, () => props.message);
      effect((_$p) => setProp(_el$21, "fg", theme.text.muted, _$p));
      return _el$20;
    }
  });
}
async function formAnswer(dialog, title, fields) {
  const answer = {};
  for (const field of fields) {
    if (!active(field, answer)) continue;
    const value = field.type !== "external" && field.hidden ? field.default : await fieldAnswer(dialog, title, field);
    if (value === CANCELLED) return null;
    if (value !== void 0) answer[field.key] = value;
  }
  return answer;
}
function active(field, answer) {
  if (field.type === "external" || !field.when) return true;
  return field.when.every((when) => {
    const value = answer[when.key];
    if (value === void 0) return false;
    const hit = Array.isArray(value) ? value.includes(String(when.value)) : value === when.value;
    return when.op === "eq" ? hit : !hit;
  });
}
function fieldAnswer(dialog, title, field) {
  if (field.type === "external") return externalAnswer(dialog, title, field);
  if (field.type === "multiselect") return multiselectAnswer(dialog, title, field);
  if (field.type === "boolean" || field.type === "string" && field.options) {
    return selectAnswer(dialog, title, field);
  }
  return textAnswer(dialog, title, field);
}
async function selectAnswer(dialog, title, field) {
  if (field.type === "string" && field.custom) return new Promise((resolve) => {
    dialog.replace(() => createComponent2(StringChoiceField, {
      field,
      onSubmit: resolve
    }), () => resolve(CANCELLED));
  });
  const options = field.type === "boolean" ? field.default === false ? [{
    title: "No",
    value: false
  }, {
    title: "Yes",
    value: true
  }] : [{
    title: "Yes",
    value: true
  }, {
    title: "No",
    value: false
  }] : (field.options ?? []).map((option) => ({
    title: option.label,
    value: option.value,
    description: option.description
  }));
  return new Promise((resolve) => {
    dialog.replace(() => createComponent2(DialogSelect, {
      get title() {
        return formLabel(field) || title;
      },
      get options() {
        return [...options, ...!field.required ? [{
          title: "Skip",
          value: void 0
        }] : []];
      },
      get current() {
        return memo2(() => field.type === "string")() ? field.default : void 0;
      },
      onSelect: (option) => resolve(option.value)
    }), () => resolve(CANCELLED));
  });
}
function StringChoiceField(props) {
  const dialog = useDialog();
  const theme = useTheme().surface("dialog");
  const dimensions = useTerminalDimensions();
  const rows = formRows(props.field);
  const count = rows.length + (props.field.required ? 1 : 2);
  const [store, setStore] = createStore({
    selected: formSelected(props.field, props.field.default),
    editing: false,
    text: formInitialValues([props.field]).custom[props.field.key] ?? "",
    error: ""
  });
  const [textarea, setTextarea] = createSignal();
  let scroll;
  createEffect(() => {
    const row = scroll?.getChildren()[store.selected];
    if (row) scroll?.scrollChildIntoView(row.id);
  });
  const fg = (index) => store.selected === index ? theme.text.formfield.focused : theme.text.formfield.base;
  const submit = (value) => {
    const invalid = formValidateValue(props.field, value);
    if (invalid) return setStore("error", invalid);
    props.onSubmit(value);
  };
  const select = (index) => {
    setStore({
      selected: index,
      error: ""
    });
    if (index === rows.length) return setStore("editing", true);
    submit(index < rows.length ? String(rows[index].value) : void 0);
  };
  const back = () => setStore({
    editing: false,
    text: textarea()?.plainText ?? store.text,
    error: ""
  });
  Keymap.createLayer(() => ({
    mode: "modal",
    enabled: !store.editing,
    commands: [{
      id: "dialog.select.prev",
      title: "Previous answer",
      group: "Form",
      run: () => setStore("selected", (store.selected + count - 1) % count)
    }, {
      id: "dialog.select.next",
      title: "Next answer",
      group: "Form",
      run: () => setStore("selected", (store.selected + 1) % count)
    }, {
      id: "dialog.select.submit",
      title: "Select answer",
      group: "Form",
      run: () => select(store.selected)
    }]
  }));
  Keymap.createLayer(() => ({
    mode: "modal",
    priority: 1,
    target: textarea,
    enabled: store.editing,
    commands: [{
      id: "dialog.prompt.submit",
      title: "Submit answer",
      group: "Form",
      run: () => submit(textarea()?.plainText.trim() || void 0)
    }, {
      bind: "escape",
      title: "Back to answers",
      group: "Form",
      run: back
    }]
  }));
  return createComponent2(DialogLayout, {
    get header() {
      return createComponent2(DialogHeader, {
        get title() {
          return formLabel(props.field);
        },
        onClose: () => store.editing ? back() : dialog.clear()
      });
    },
    get footer() {
      return {
        actions: {
          secondary: store.editing ? [{
            title: "submit",
            key: "enter",
            onTrigger: () => submit(textarea()?.plainText.trim() || void 0)
          }, {
            title: "back",
            key: "esc",
            onTrigger: back
          }] : [{
            title: "select",
            key: "↑/↓"
          }, {
            title: "confirm",
            key: "enter",
            onTrigger: () => select(store.selected)
          }, {
            title: "cancel",
            key: "esc",
            onTrigger: () => dialog.clear()
          }]
        }
      };
    },
    get children() {
      var _el$24 = createElement("box"), _el$25 = createElement("scrollbox"), _el$26 = createElement("box"), _el$27 = createElement("text"), _el$28 = createTextNode(`.`);
      insertNode(_el$24, _el$25);
      setProp(_el$24, "gap", 1);
      insert(_el$24, createComponent2(Show, {
        get when() {
          return props.field.description;
        },
        children: (description) => (() => {
          var _el$32 = createElement("text");
          insert(_el$32, description);
          effect((_$p) => setProp(_el$32, "fg", theme.text.muted, _$p));
          return _el$32;
        })()
      }), _el$25);
      insertNode(_el$25, _el$26);
      use((value) => {
        scroll = value;
      }, _el$25);
      setProp(_el$25, "gap", 1);
      setProp(_el$25, "scrollbarOptions", {
        visible: false
      });
      insert(_el$25, createComponent2(For, {
        each: rows,
        children: (row, index) => (() => {
          var _el$33 = createElement("box"), _el$34 = createElement("text"), _el$35 = createTextNode(`. `);
          insertNode(_el$33, _el$34);
          setProp(_el$33, "onMouseUp", () => select(index()));
          insertNode(_el$34, _el$35);
          insert(_el$34, () => index() + 1, _el$35);
          insert(_el$34, () => row.label, null);
          insert(_el$33, createComponent2(Show, {
            get when() {
              return row.description;
            },
            children: (description) => (() => {
              var _el$36 = createElement("box"), _el$37 = createElement("text");
              insertNode(_el$36, _el$37);
              setProp(_el$36, "paddingLeft", 3);
              insert(_el$37, description);
              effect((_$p) => setProp(_el$37, "fg", theme.text.muted, _$p));
              return _el$36;
            })()
          }), null);
          effect((_$p) => setProp(_el$34, "fg", fg(index()), _$p));
          return _el$33;
        })()
      }), _el$26);
      insertNode(_el$26, _el$27);
      setProp(_el$26, "flexDirection", "row");
      setProp(_el$26, "gap", 1);
      setProp(_el$26, "onMouseUp", () => select(rows.length));
      insertNode(_el$27, _el$28);
      insert(_el$27, () => rows.length + 1, _el$28);
      insert(_el$26, createComponent2(Show, {
        get when() {
          return store.editing;
        },
        get fallback() {
          return (() => {
            var _el$38 = createElement("text");
            insert(_el$38, () => store.text || "Type your own answer");
            effect((_$p) => setProp(_el$38, "fg", fg(rows.length), _$p));
            return _el$38;
          })();
        },
        get children() {
          var _el$29 = createElement("textarea");
          use((value) => {
            setTextarea(value);
            value.traits = {
              status: "ANSWER"
            };
            queueMicrotask(() => {
              if (value.isDestroyed) return;
              value.focus();
              value.gotoLineEnd();
            });
          }, _el$29);
          setProp(_el$29, "height", 1);
          setProp(_el$29, "flexGrow", 1);
          setProp(_el$29, "wrapMode", "none");
          setProp(_el$29, "onContentChange", () => {
            const text = textarea()?.plainText ?? "";
            setStore("text", text);
            if (store.error && !formValidateValue(props.field, text.trim() || void 0)) setStore("error", "");
          });
          effect((_p$) => {
            var _v$5 = store.text, _v$6 = props.field.placeholder ?? "Type your own answer", _v$7 = theme.text.muted, _v$8 = theme.text.formfield.focused, _v$9 = theme.text.formfield.focused, _v$0 = theme.text.formfield.focused;
            _v$5 !== _p$.e && (_p$.e = setProp(_el$29, "initialValue", _v$5, _p$.e));
            _v$6 !== _p$.t && (_p$.t = setProp(_el$29, "placeholder", _v$6, _p$.t));
            _v$7 !== _p$.a && (_p$.a = setProp(_el$29, "placeholderColor", _v$7, _p$.a));
            _v$8 !== _p$.o && (_p$.o = setProp(_el$29, "textColor", _v$8, _p$.o));
            _v$9 !== _p$.i && (_p$.i = setProp(_el$29, "focusedTextColor", _v$9, _p$.i));
            _v$0 !== _p$.n && (_p$.n = setProp(_el$29, "cursorColor", _v$0, _p$.n));
            return _p$;
          }, {
            e: void 0,
            t: void 0,
            a: void 0,
            o: void 0,
            i: void 0,
            n: void 0
          });
          return _el$29;
        }
      }), null);
      insert(_el$25, createComponent2(Show, {
        get when() {
          return !props.field.required;
        },
        get children() {
          var _el$30 = createElement("text"), _el$31 = createTextNode(`. Skip`);
          insertNode(_el$30, _el$31);
          setProp(_el$30, "onMouseUp", () => select(rows.length + 1));
          insert(_el$30, () => rows.length + 2, _el$31);
          effect((_$p) => setProp(_el$30, "fg", fg(rows.length + 1), _$p));
          return _el$30;
        }
      }), null);
      insert(_el$24, createComponent2(Show, {
        get when() {
          return store.error;
        },
        children: (error) => (() => {
          var _el$39 = createElement("text");
          insert(_el$39, error);
          effect((_$p) => setProp(_el$39, "fg", theme.text.feedback.error.base, _$p));
          return _el$39;
        })()
      }), null);
      effect((_p$) => {
        var _v$1 = Math.min(count + rows.filter((row) => row.description).length, Math.max(3, Math.floor(dimensions().height / 2) - 6)), _v$10 = fg(rows.length);
        _v$1 !== _p$.e && (_p$.e = setProp(_el$25, "height", _v$1, _p$.e));
        _v$10 !== _p$.t && (_p$.t = setProp(_el$27, "fg", _v$10, _p$.t));
        return _p$;
      }, {
        e: void 0,
        t: void 0
      });
      return _el$24;
    }
  });
}
function textAnswer(dialog, title, field, initial = field.default === void 0 ? void 0 : String(field.default)) {
  return new Promise((resolve) => {
    dialog.replace(() => {
      const theme = useTheme().surface("dialog");
      const [error, setError] = createSignal();
      return createComponent2(DialogPrompt, {
        get title() {
          return formLabel(field) || title;
        },
        get placeholder() {
          return memo2(() => field.type === "string")() ? field.placeholder : void 0;
        },
        value: initial,
        onConfirm: (input) => {
          const text = input.trim();
          const value = text === "" && !field.required ? void 0 : field.type === "string" ? text : Number(text);
          const invalid = formValidateValue(field, value);
          if (invalid) {
            setError(invalid);
            return;
          }
          resolve(value);
        },
        description: () => (
          // An empty box would still take a row in the prompt's gap, so render nothing without content.
          createComponent2(Show, {
            get when() {
              return field.description || error();
            },
            get children() {
              var _el$40 = createElement("box");
              setProp(_el$40, "gap", 1);
              insert(_el$40, createComponent2(Show, {
                get when() {
                  return field.description;
                },
                children: (description) => (() => {
                  var _el$41 = createElement("text");
                  insert(_el$41, description);
                  effect((_$p) => setProp(_el$41, "fg", theme.text.muted, _$p));
                  return _el$41;
                })()
              }), null);
              insert(_el$40, createComponent2(Show, {
                get when() {
                  return error();
                },
                children: (value) => (() => {
                  var _el$42 = createElement("text");
                  insert(_el$42, value);
                  effect((_$p) => setProp(_el$42, "fg", theme.text.feedback.error.base, _$p));
                  return _el$42;
                })()
              }), null);
              return _el$40;
            }
          })
        )
      });
    }, () => resolve(CANCELLED));
  });
}
async function multiselectAnswer(dialog, title, field) {
  const selected = field.default ? [...field.default] : [];
  while (true) {
    const invalid = formValidateValue(field, selected);
    const choice = await new Promise((resolve) => {
      dialog.replace(() => createComponent2(DialogSelect, {
        get title() {
          return formLabel(field) || title;
        },
        get options() {
          return [...field.options.map((option) => ({
            title: `[${selected.includes(option.value) ? "x" : " "}] ${option.label}`,
            value: option.value,
            description: option.description,
            disabled: !selected.includes(option.value) && field.maxItems !== void 0 && selected.length >= field.maxItems
          })), ...field.custom ? [{
            title: "Type your own answer",
            value: CUSTOM
          }] : [], {
            title: "Continue",
            value: SUBMIT,
            description: invalid,
            disabled: invalid !== void 0
          }];
        },
        onSelect: (option) => resolve(option.value)
      }), () => resolve(CANCELLED));
    });
    if (choice === CANCELLED) return CANCELLED;
    if (choice === SUBMIT) return selected;
    if (choice === CUSTOM) {
      const value = await customAnswer(dialog, title, field);
      if (value === CANCELLED) return CANCELLED;
      if (value && !selected.includes(value)) selected.push(value);
      continue;
    }
    selected.splice(0, selected.length, ...formToggleMultiselect(selected, choice));
  }
}
function customAnswer(dialog, title, field) {
  return new Promise((resolve) => {
    dialog.replace(() => createComponent2(DialogPrompt, {
      get title() {
        return formLabel(field) || title;
      },
      placeholder: "Type your own answer",
      onConfirm: (value) => {
        if (value) resolve(value);
      }
    }), () => resolve(CANCELLED));
  });
}
async function externalAnswer(dialog, title, field) {
  let opened = false;
  while (true) {
    const choice = await new Promise((resolve) => {
      dialog.replace(() => createComponent2(DialogSelect, {
        get title() {
          return formLabel(field) || title;
        },
        get options() {
          return [{
            title: opened ? "Open link again" : "Open link",
            value: OPEN,
            description: field.url
          }, {
            title: "I finished",
            value: true,
            description: field.description,
            disabled: !opened
          }];
        },
        onSelect: (option) => resolve(option.value)
      }), () => resolve(CANCELLED));
    });
    if (choice === CANCELLED) return CANCELLED;
    if (choice === true) return true;
    const result = await new Promise((resolve) => {
      dialog.replace(() => createComponent2(OAuthView, {
        get title() {
          return formLabel(field) || title;
        },
        message: "Opening link…"
      }), () => resolve(CANCELLED));
      void openUrl(field.url).then(() => resolve(true), () => resolve(false));
    });
    if (result === CANCELLED) return CANCELLED;
    opened ||= result;
  }
}
async function connected(integration, location, data, dialog, toast, onConnected) {
  data.location.integration.invalidate(location);
  data.location.model.invalidate(location);
  data.location.provider.invalidate(location);
  await Promise.all([data.location.integration.sync(location), data.location.model.sync(location), data.location.provider.sync(location)]);
  toast.show({
    variant: "success",
    message: `Connected ${integration.name}`
  });
  if (onConnected) {
    onConnected((data.location.provider.list(location) ?? []).some((provider) => provider.integrationID === integration.id || provider.id === integration.id) ? integration.id : void 0);
    return;
  }
  dialog.clear();
}
function locationQuery(location) {
  return {
    directory: location.directory
  };
}

export { DialogIntegration, connectMethods, connectionSummary, credentialConnections, integrationOptions };
