import { optionalValue } from '../framework/flag.mjs';
import { make } from '../framework/spec.mjs';
import { parseServerURL } from '../services/service-urls.mjs';
import { methods } from '../services/updater.mjs';
import { Setting } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/cli/GlobalFlag.mjs';
import { Boolean, withDescription, withDefault, String, optional, withHidden, atMost, Literals, withAlias, KeyValuePair, Int, withSchema, atLeast, mapTryCatch } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/cli/Flag.mjs';
import { String as String$1, withDescription as withDescription$1, optional as optional$1, variadic, Literals as Literals$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/cli/Argument.mjs';
import { Int as Int$1, isGreaterThanOrEqualTo, isBetween, NonEmptyString } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const PrintLogs = Setting("print-logs")({
  flag: Boolean("print-logs").pipe(
    withDescription("Print logs to stderr (server logs require --standalone)"),
    withDefault(false)
  )
});
const Standalone = Setting("standalone")({
  flag: Boolean("standalone").pipe(
    withDescription("Run with a private server instead of the background service"),
    withDefault(false)
  )
});
const Server = Setting("server")({
  flag: String("server").pipe(
    withDescription("Connect to a server URL instead of the background service"),
    optional
  )
});
const ServerFlags = [Standalone, Server];
const ServerParams = {
  standalone: Standalone.flag,
  server: Server.flag
};
const serverURLFlag = (description) => String("url").pipe(
  withDescription(description),
  mapTryCatch(
    parseServerURL,
    () => "Expected an HTTP(S) server URL without credentials, query parameters, or a fragment"
  ),
  optional
);
const PermissionParams = {
  auto: Boolean("auto").pipe(
    withDescription("Auto-approve permissions that are not explicitly denied"),
    withDefault(false)
  ),
  yolo: Boolean("yolo").pipe(withDefault(false), withHidden),
  dangerouslySkipPermissions: Boolean("dangerously-skip-permissions").pipe(
    withDefault(false),
    withHidden
  )
};
const LoginParams = {
  target: String$1("target").pipe(
    withDescription$1("Integration ID, name, or well-known provider URL"),
    optional$1
  ),
  method: String("method").pipe(withDescription("Authentication method ID"), optional),
  answer: String("answer").pipe(
    withDescription("Provider form answer (key=value; repeat for multiple fields)"),
    atMost(100)
  )
};
const Root = make("opencode2-node" , {
  description: "OpenCode command line interface",
  params: {
    ...ServerParams,
    ...PermissionParams,
    directory: String$1("directory").pipe(
      withDescription$1("Directory to start OpenCode in"),
      optional$1
    ),
    continue: Boolean("continue").pipe(
      withAlias("c"),
      withDescription("Continue the last session"),
      withDefault(false)
    ),
    session: String("session").pipe(
      withAlias("s"),
      withDescription("Session ID to continue, or to create if it does not exist"),
      optional
    ),
    prompt: String("prompt").pipe(withDescription("Prompt to use"), optional)
  },
  commands: [
    make("upgrade", {
      description: "Upgrade OpenCode to the latest or a specific version",
      aliases: ["update"],
      params: {
        target: String$1("target").pipe(
          withDescription$1("Version to upgrade to (with or without a leading v)"),
          optional$1
        ),
        method: Literals("method", methods).pipe(
          withAlias("m"),
          withDescription("Installation method to use"),
          optional
        )
      }
    }),
    make("uninstall", {
      description: "Uninstall OpenCode, keeping session data, configuration, and state",
      params: {
        dryRun: Boolean("dry-run").pipe(
          withDescription("Show what would be removed without removing"),
          withDefault(false)
        ),
        force: Boolean("force").pipe(
          withAlias("f"),
          withDescription("Skip confirmation prompts"),
          withDefault(false)
        )
      }
    }),
    make("acp", {
      description: "Start an Agent Client Protocol server",
      params: {
        login: Boolean("login").pipe(
          withDescription("Run auth login instead of starting the server"),
          withDefault(false)
        )
      }
    }),
    make("api", {
      description: "Make a request to the running server",
      globalFlags: ServerFlags,
      params: {
        request: String$1("operation | method path").pipe(
          withDescription$1("OpenAPI operation ID, or an HTTP method followed by a path"),
          variadic({ min: 1, max: 2 })
        ),
        data: String("data").pipe(withAlias("d"), withDescription("Request body"), optional),
        header: String("header").pipe(
          withAlias("H"),
          withDescription("Request header in name:value form"),
          atMost(100)
        ),
        param: KeyValuePair("param").pipe(withDescription("OpenAPI path or query parameter"), optional)
      }
    }),
    make("debug", {
      description: "Debugging and troubleshooting tools",
      commands: [
        make("agents", { description: "List all agents", globalFlags: ServerFlags }),
        make("config", { description: "List configuration sources", globalFlags: ServerFlags }),
        make("heap-dump", {
          description: "Write a heap snapshot of the running server and print its path",
          globalFlags: [Server],
          params: {
            directory: String("directory").pipe(
              withDescription("Directory to write the snapshot into instead of the server's log directory"),
              optional
            )
          }
        }),
        make("paths", {
          description: "Show global paths (data, config, cache, state)",
          params: {
            name: Literals$1("name", [
              "db",
              "home",
              "data",
              "config",
              "cache",
              "state",
              "tmp",
              "bin",
              "log",
              "repos"
            ]).pipe(
              withDescription$1(
                "Print only one path: db, home, data, config, cache, state, tmp, bin, log, repos"
              ),
              optional$1
            )
          }
        })
      ]
    }),
    make("auth", {
      description: "manage integrations and credentials",
      globalFlags: ServerFlags,
      commands: [
        make("list", {
          description: "list integrations and credentials",
          params: {
            format: Literals("format", ["default", "json"]).pipe(
              withDescription("Output format"),
              withDefault("default")
            )
          }
        }),
        make("login", {
          description: "connect an integration",
          params: LoginParams
        }),
        make("logout", {
          description: "log out of a saved account",
          params: {
            target: String$1("target").pipe(
              withDescription$1("Integration ID or name"),
              optional$1
            ),
            credential: String$1("credential").pipe(
              withDescription$1("Credential ID or label (opens an account picker when omitted)"),
              optional$1
            )
          }
        }),
        make("export", {
          description: "print stored credentials, including secrets, as JSON",
          params: {
            target: String$1("target").pipe(
              withDescription$1("Integration ID or name (exports every integration when omitted)"),
              optional$1
            )
          }
        }),
        make("import", {
          description: "import credentials exported by auth export",
          params: {
            file: String$1("file").pipe(
              withDescription$1("JSON file to import (reads stdin when omitted)"),
              optional$1
            )
          }
        }),
        make("switch", {
          description: "switch the active account for an integration",
          params: {
            target: String$1("target").pipe(
              withDescription$1("Integration ID or name"),
              optional$1
            ),
            credential: String$1("credential").pipe(
              withDescription$1("Credential ID or label (opens an account picker when omitted)"),
              optional$1
            )
          }
        })
      ]
    }),
    make("login", {
      description: "Connect an integration (alias for auth login)",
      hidden: true,
      globalFlags: ServerFlags,
      params: LoginParams
    }),
    make("mcp", {
      description: "Manage MCP (Model Context Protocol) servers",
      commands: [
        make("list", {
          description: "List configured MCP servers and their status",
          globalFlags: ServerFlags
        }),
        make("add", {
          description: "Add an MCP server to your configuration",
          params: {
            name: String$1("name").pipe(withDescription$1("Name of the MCP server")),
            command: String$1("command").pipe(
              withDescription$1("Command and arguments for a local server, passed after --"),
              variadic({ min: 0 })
            ),
            url: String("url").pipe(withDescription("URL for a remote MCP server"), optional),
            header: KeyValuePair("header").pipe(
              withDescription("HTTP header for a remote server, as name=value"),
              optional
            ),
            env: KeyValuePair("env").pipe(
              withDescription("Environment variable for a local server, as name=value"),
              optional
            ),
            global: Boolean("global").pipe(
              withDescription("Write to the global config instead of the project config"),
              withDefault(false)
            )
          }
        }),
        make("auth", {
          description: "Authenticate with an OAuth-capable remote MCP server",
          globalFlags: ServerFlags,
          params: {
            name: String$1("name").pipe(withDescription$1("Name of the MCP server"), optional$1)
          }
        }),
        make("logout", {
          description: "Remove stored OAuth credentials for an MCP server",
          globalFlags: ServerFlags,
          params: { name: String$1("name").pipe(withDescription$1("Name of the MCP server")) }
        })
      ]
    }),
    make("plugin", {
      description: "Manage plugins",
      commands: [
        make("list", {
          description: "List plugins",
          globalFlags: ServerFlags,
          params: {
            builtin: Boolean("builtin").pipe(
              withDescription("Include built-in server plugins"),
              withDefault(false)
            )
          }
        }),
        make("add", {
          description: "Install a plugin and add it to the global configuration",
          params: {
            package: String$1("package").pipe(withDescription$1("npm registry or Git package specifier"))
          }
        }),
        make("check", {
          description: "Check package plugins for updates",
          globalFlags: ServerFlags,
          params: {
            target: String$1("target").pipe(
              withDescription$1("Configured package target"),
              optional$1
            )
          }
        }),
        make("update", {
          description: "Update package plugins",
          globalFlags: ServerFlags,
          params: {
            target: String$1("target").pipe(
              withDescription$1("Configured package target; omit to update all outdated plugins"),
              optional$1
            )
          }
        }),
        make("remove", {
          description: "Remove a plugin from global configuration",
          params: {
            package: String$1("package").pipe(withDescription$1("configured package specifier"))
          }
        })
      ]
    }),
    make("models", {
      description: "List all available models",
      globalFlags: ServerFlags
    }),
    make("stats", {
      description: "Show shareable usage statistics",
      globalFlags: ServerFlags,
      params: {
        days: Int("days").pipe(
          withSchema(Int$1.check(isGreaterThanOrEqualTo(0))),
          withDescription("Show the last N days; 0 means today"),
          optional
        ),
        year: Int("year").pipe(
          withSchema(Int$1.check(isBetween({ minimum: 1970, maximum: 9999 }))),
          withDescription("Show a calendar year"),
          optional
        ),
        all: Boolean("all").pipe(withDescription("Show lifetime statistics"), withDefault(false)),
        project: String("project").pipe(
          withDescription('Filter by project ID, or use "." for the current project'),
          optional
        ),
        models: Boolean("models").pipe(withDescription("Show model usage"), withDefault(false)),
        tools: Boolean("tools").pipe(withDescription("Show tool reliability"), withDefault(false)),
        cost: Boolean("cost").pipe(withDescription("Show cost and token details"), withDefault(false)),
        full: Boolean("full").pipe(withDescription("Show every detailed section"), withDefault(false)),
        limit: Int("limit").pipe(
          withSchema(Int$1.check(isGreaterThanOrEqualTo(1))),
          withDescription("Number of rows in detailed sections"),
          withDefault(5)
        ),
        json: Boolean("json").pipe(withDescription("Output statistics as JSON"), withDefault(false))
      }
    }),
    make("mini", {
      description: "Start the minimal interactive interface",
      globalFlags: ServerFlags,
      params: {
        continue: Boolean("continue").pipe(
          withAlias("c"),
          withDescription("Continue the last session"),
          withDefault(false)
        ),
        session: String("session").pipe(
          withAlias("s"),
          withDescription("Session ID to continue, or to create if it does not exist"),
          optional
        ),
        fork: Boolean("fork").pipe(
          withDescription("Fork the session when continuing"),
          withDefault(false)
        ),
        replay: Boolean("replay").pipe(
          withDescription("Restore session history on resume and resize (disable with --no-replay)"),
          optional
        ),
        replayLimit: Int("replay-limit").pipe(
          withDescription("Limit replay to the newest N messages (default: 200)"),
          optional
        ),
        model: String("model").pipe(
          withAlias("m"),
          withDescription("Model to use in the format provider/model"),
          optional
        ),
        agent: String("agent").pipe(withDescription("Agent to use"), optional),
        prompt: String("prompt").pipe(withDescription("Prompt to use"), optional),
        demo: Boolean("demo").pipe(withDefault(false), withHidden)
      }
    }),
    make("run", {
      description: "Run OpenCode with a message",
      globalFlags: ServerFlags,
      params: {
        message: String$1("message").pipe(
          withDescription$1("Message to send"),
          variadic({ min: 0 })
        ),
        continue: Boolean("continue").pipe(
          withAlias("c"),
          withDescription("Continue the last session"),
          withDefault(false)
        ),
        session: String("session").pipe(
          withAlias("s"),
          withDescription("Session ID to continue, or to create if it does not exist"),
          optional
        ),
        fork: Boolean("fork").pipe(
          withDescription("Fork the session before continuing"),
          withDefault(false)
        ),
        worktree: optionalValue("worktree", "name").pipe(
          withAlias("w"),
          withDescription("Start a new session in a new git worktree, optionally with this name")
        ),
        model: String("model").pipe(
          withAlias("m"),
          withDescription("Model to use in the format provider/model#variant"),
          optional
        ),
        agent: String("agent").pipe(withDescription("Agent to use"), optional),
        format: Literals("format", ["default", "json"]).pipe(
          withDescription("Output format"),
          withDefault("default")
        ),
        file: String("file").pipe(
          withAlias("f"),
          withDescription("File to attach to the message"),
          atMost(100)
        ),
        title: String("title").pipe(withDescription("Session title"), optional),
        archived: Boolean("archived").pipe(
          withDescription(
            "Create the session archived so it stays out of session lists (useful for scripted or CI runs)"
          ),
          withDefault(false)
        ),
        thinking: Boolean("thinking").pipe(withDescription("Show thinking blocks"), withDefault(false)),
        ...PermissionParams
      }
    }),
    make("session", {
      description: "Manage sessions",
      globalFlags: ServerFlags,
      commands: [
        make("list", {
          description: "List top-level sessions in the current project, newest first",
          params: {
            maxCount: Int("max-count").pipe(
              withAlias("n"),
              withSchema(Int$1.check(isGreaterThanOrEqualTo(1))),
              withDescription("Limit to N most recent sessions (default: 100)"),
              optional
            ),
            format: Literals("format", ["table", "json"]).pipe(
              withDescription("Output format"),
              withDefault("table")
            )
          }
        }),
        make("delete", {
          description: "Delete a session and its child sessions",
          params: {
            sessionID: String$1("sessionID").pipe(withDescription$1("Session ID to delete"))
          }
        }),
        make("export", {
          description: "Export session data as JSON",
          params: {
            session: String$1("session").pipe(
              withDescription$1("Session ID to export"),
              optional$1
            ),
            sanitize: Boolean("sanitize").pipe(
              withDescription("Redact sensitive transcript and file data"),
              withDefault(false)
            )
          }
        }),
        make("import", {
          description: "Import session data from a JSON file or URL",
          params: {
            file: String$1("file").pipe(withDescription$1("JSON file or URL to import")),
            directory: String("directory").pipe(
              withDescription("Directory in which to import the session"),
              optional
            )
          }
        })
      ]
    }),
    make("service", {
      description: "Manage the background server",
      commands: [
        make("start", { description: "Start the background server" }),
        make("restart", { description: "Restart the background server" }),
        make("status", { description: "Show background server status" }),
        make("stop", { description: "Stop the background server" }),
        make("get", {
          description: "Get service configuration",
          params: {
            key: String$1("key").pipe(withDescription$1("Service setting or env"), optional$1),
            name: String$1("name").pipe(
              withDescription$1("Environment variable name"),
              optional$1
            )
          }
        }),
        make("set", {
          description: "Set service configuration",
          params: {
            key: String$1("key").pipe(withDescription$1("Service setting or env")),
            value: String$1("value").pipe(
              withDescription$1("Setting value or environment variable name")
            ),
            nestedValue: String$1("env-value").pipe(
              withDescription$1("Environment variable value"),
              optional$1
            )
          }
        }),
        make("unset", {
          description: "Unset service configuration",
          params: {
            key: String$1("key").pipe(withDescription$1("Service setting or env")),
            name: String$1("name").pipe(
              withDescription$1("Environment variable name"),
              optional$1
            )
          }
        })
      ]
    }),
    make("reload", {
      description: "Reload configuration",
      globalFlags: ServerFlags
    }),
    make("machine", {
      description: "Manage remote machines",
      globalFlags: ServerFlags,
      commands: [
        make("add", {
          description: "Add a machine and print a one-time join string",
          params: {
            name: String$1("name").pipe(withDescription$1("Name of the machine")),
            url: serverURLFlag("Use an external HTTP(S) server URL in the join string"),
            replace: Boolean("replace").pipe(
              withDescription("Replace the key of an already-paired machine"),
              withDefault(false)
            )
          }
        }),
        make("list", {
          description: "List machines"
        }),
        make("remove", {
          description: "Remove a machine",
          params: {
            name: String$1("name").pipe(withDescription$1("Name of the machine"))
          }
        })
      ]
    }),
    make("pair", {
      description: "Print one-time links to connect a browser or app",
      params: {
        url: serverURLFlag("Use an external HTTP(S) server URL in pairing links"),
        remote: Boolean("remote").pipe(
          withDescription(
            "Pair through the OpenTunnel remote address, enabling remote access if needed (exposes the server to the internet)"
          ),
          withDefault(false)
        ),
        yes: Boolean("yes").pipe(
          withAlias("y"),
          withDescription(
            "Accept exposing the server to the internet when --remote enables remote access for the first time (required without an interactive terminal)"
          ),
          withDefault(false)
        )
      }
    }),
    make("serve", {
      description: "Start the v2 API and web server",
      params: {
        hostname: String("hostname").pipe(optional),
        port: Int("port").pipe(optional),
        cors: String("cors").pipe(
          withSchema(NonEmptyString),
          withDescription("Additional allowed CORS origin (repeat for multiple origins)"),
          atLeast(0)
        ),
        service: Boolean("service").pipe(withDefault(false)),
        stdio: Boolean("stdio").pipe(withDefault(false))
      }
    })
  ]
});
const Commands = Root;

export { Commands, PrintLogs, Server, Standalone };
