import * as PluginInternal from "./internal.mjs";
import { group } from '../../../util/src/effect/layer-node.mjs';
import { httpClient, httpFetch } from '../../../util/src/effect/app-node-platform.mjs';
import { node as node$3 } from '../../../util/src/process.mjs';
import { node } from '../agent.mjs';
import { node as node$1 } from '../app.mjs';
import { node as node$2 } from '../artifact.mjs';
import { node as node$5 } from '../blob-store.mjs';
import { node as node$8 } from '../model.mjs';
import { node as node$7 } from '../provider.mjs';
import { node as node$9 } from '../command.mjs';
import { node as node$a } from '../config.mjs';
import { node as node$b } from '../credential.mjs';
import { llmClient } from '../effect/app-node-platform.mjs';
import { Plugin as Plugin$3 } from '../config/plugin/agent.mjs';
import { Plugin as Plugin$4 } from '../config/plugin/command.mjs';
import { Plugin as Plugin$5 } from '../config/plugin/formatter.mjs';
import { Plugin as Plugin$1 } from '../config/plugin/instruction.mjs';
import { Plugin as Plugin$b } from '../config/plugin/mcp.mjs';
import { compaction, image, locationWatcher, shell, snapshot, toolOutput, websearch, worktree } from '../config/plugin/observers.mjs';
import { Plugin as Plugin$9 } from '../config/plugin/provider.mjs';
import { Plugin } from '../config/plugin/policy.mjs';
import { Plugin as Plugin$2 } from '../config/plugin/reference.mjs';
import { Plugin as Plugin$6 } from '../config/plugin/session-search.mjs';
import { CompatibilityPlugin, Plugin as Plugin$7 } from '../config/plugin/skill.mjs';
import { node as node$T } from '../video-generation.mjs';
import { node as node$U } from '../worktree.mjs';
import { node as node$V } from '../worktree/strategies.mjs';
import { node as node$c } from '../bus.mjs';
import '../environment/files.mjs';
import { node as node$d } from '../environment/environment.mjs';
import { node as node$e } from '../file-access.mjs';
import { node as node$f } from '../file-mutation.mjs';
import { node as node$g } from '../file-write.mjs';
import { node as node$h, Service as Service$1 } from '../flag.mjs';
import { node as node$i } from '../formatter.mjs';
import { node as node$j } from '../generate.mjs';
import { node as node$y } from '../form.mjs';
import { node as node$l } from '../filesystem.mjs';
import { node as node$k } from '../filesystem/location-watcher-policy.mjs';
import { FSUtil } from '../../../util/src/fs-util.mjs';
import { node as node$m } from '../../../util/src/global.mjs';
import { node as node$n } from '../image.mjs';
import { node as node$o } from '../instruction-discovery.mjs';
import { node as node$p } from '../integration.mjs';
import { node as node$q } from '../job.mjs';
import { node as node$r } from '../kv.mjs';
import { node as node$s } from '../location.mjs';
import { node as node$t } from '../machine/machines.mjs';
import { node as node$u } from '../models-dev.mjs';
import { node as node$v } from '../mcp/index.mjs';
import { node as node$w } from '../../../util/src/npm.mjs';
import { node as node$x } from '../permission.mjs';
import { node as node$z } from '../reference.mjs';
import { node as node$A } from '../websearch.mjs';
import { node as node$B } from '../ripgrep.mjs';
import { node as node$C } from '../automation.mjs';
import { node as node$D } from '../session.mjs';
import { node as node$E } from '../session/compaction.mjs';
import { node as node$F } from '../session/instructions.mjs';
import { node as node$G } from '../session/search.mjs';
import { node as node$H } from '../session/search-build.mjs';
import { node as node$I } from '../session/subagent-job.mjs';
import { node as node$J } from '../shared-cache.mjs';
import { node as node$K } from '../shell.mjs';
import { node as node$L } from '../shell/select.mjs';
import { node as node$M } from '../snapshot.mjs';
import { node as node$N } from '../skill.mjs';
import { node as node$O } from '../skill/discovery.mjs';
import { node as node$R } from '../filesystem/watcher.mjs';
import { Plugin as Plugin$n } from '../tool/plugin/patch.mjs';
import { Plugin as Plugin$q } from '../tool/plugin/edit.mjs';
import { Plugin as Plugin$r } from '../tool/plugin/glob.mjs';
import { Plugin as Plugin$s } from '../tool/plugin/grep.mjs';
import { Plugin as Plugin$t } from '../tool/plugin/image-generate.mjs';
import { Plugin as Plugin$u } from '../tool/plugin/video-generate.mjs';
import { Plugin as Plugin$C } from '../tool/plugin/cd.mjs';
import { Plugin as Plugin$D } from '../tool/plugin/machine.mjs';
import { Plugin as Plugin$w } from '../tool/plugin/mcp-events.mjs';
import { Plugin as Plugin$x } from '../tool/plugin/mcp-resource.mjs';
import { Plugin as Plugin$v } from '../tool/plugin/opencode.mjs';
import { Plugin as Plugin$y } from '../tool/plugin/question.mjs';
import { Plugin as Plugin$z } from '../tool/plugin/read.mjs';
import { Plugin as Plugin$A } from '../tool/plugin/artifact.mjs';
import { Plugin as Plugin$B } from '../tool/plugin/automation.mjs';
import { Plugin as Plugin$E } from '../tool/plugin/session-interrupt.mjs';
import { Plugin as Plugin$F } from '../tool/plugin/session-search.mjs';
import { Plugin as Plugin$G } from '../tool/plugin/shell.mjs';
import { Plugin as Plugin$H } from '../tool/plugin/skill.mjs';
import { Plugin as Plugin$I } from '../tool/plugin/subagent.mjs';
import { Plugin as Plugin$J } from '../tool/plugin/codemode-agents.mjs';
import { node as node$6 } from '../codemode/agents.mjs';
import { Plugin as Plugin$K } from '../tool/plugin/todo.mjs';
import { node as node$P } from '../tool.mjs';
import { node as node$Q } from '../tool-output.mjs';
import { Plugin as Plugin$L } from '../tool/plugin/webfetch.mjs';
import { Plugin as Plugin$M } from '../tool/plugin/websearch.mjs';
import { node as node$S } from '../wellknown.mjs';
import { Plugin as Plugin$N } from '../tool/plugin/write.mjs';
import { Plugin as Plugin$f } from './agent.mjs';
import BrowserPlugin from '../../../plugin-browser/src/index.mjs';
import { Reference } from '../../../plugin-browser/src/tunnel-host.mjs';
import { node as node$4, Service } from '../experimental/browser-tunnel.mjs';
import { Plugin as Plugin$j } from './command.mjs';
import { Plugin as Plugin$p } from './identity.mjs';
import { Plugin as Plugin$g } from './fork-notice.mjs';
import { Plugin as Plugin$h } from './home-memory.mjs';
import { Plugin as Plugin$i } from './plan.mjs';
import { Plugin as Plugin$k } from './goal.mjs';
import { ModelsDevPlugin } from './models-dev.mjs';
import { Plugin as Plugin$c } from './mcp-codemode-defaults.mjs';
import { ProviderPlugins } from './provider.mjs';
import { DynamicProviderPlugin } from './provider/dynamic.mjs';
import { OpencodePlugin } from './provider/opencode.mjs';
import { WebSearchPlugins } from './websearch/index.mjs';
import { Plugin as Plugin$l } from './skill.mjs';
import { Plugin as Plugin$8 } from './mcp-skill.mjs';
import { Plugin as Plugin$m } from './vcs/hg.mjs';
import { Plugin as Plugin$a } from './tool-input-repair.mjs';
import { Plugins } from './optimize.mjs';
import { Plugin as Plugin$e } from './vcs/git.mjs';
import { Plugin as Plugin$o } from './verbosity.mjs';
import { Plugin as Plugin$O } from './warming.mjs';
import { Plugin as Plugin$d } from '../wellknown/plugin.mjs';
import { fn, context, provide } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { pick, get, add } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

const nodes = [
  node,
  // Activation clears the ambient context, so built-ins see the configured build channel only through this.
  node$1,
  node$2,
  node$3,
  node$4,
  node$5,
  node$6,
  node$7,
  node$8,
  node$9,
  node$a,
  node$b,
  node$c,
  node$d,
  node$e,
  node$f,
  node$g,
  node$h,
  node$i,
  node$j,
  node$k,
  node$l,
  FSUtil.node,
  node$m,
  httpClient,
  httpFetch,
  node$n,
  node$o,
  node$p,
  node$q,
  node$r,
  llmClient,
  node$s,
  node$t,
  node$u,
  node$v,
  node$w,
  node$x,
  node$y,
  node$z,
  node$A,
  node$B,
  node$C,
  node$D,
  node$E,
  node$F,
  node$G,
  node$H,
  node$I,
  node$J,
  node$K,
  node$L,
  node$M,
  node$N,
  node$O,
  node$P,
  node$Q,
  node$R,
  node$S,
  node$T,
  node$U,
  node$V
];
const requirements = group(nodes);
const pre = [
  Plugin$a,
  worktree,
  Plugin$b,
  Plugin$c,
  Plugin$d,
  Plugin$e,
  Plugin$f,
  Plugin$g,
  Plugin$h,
  Plugin$i,
  Plugin$j,
  Plugin$k,
  Plugin$l,
  Plugin$m,
  ModelsDevPlugin,
  ...ProviderPlugins,
  ...WebSearchPlugins,
  Plugin$n,
  ...Plugins,
  Plugin$o,
  Plugin$p,
  Plugin$q,
  Plugin$r,
  Plugin$s,
  Plugin$t,
  Plugin$u,
  Plugin$v,
  Plugin$w,
  Plugin$x,
  Plugin$y,
  Plugin$z,
  Plugin$A,
  Plugin$B,
  Plugin$C,
  Plugin$D,
  Plugin$E,
  Plugin$F,
  Plugin$G,
  Plugin$H,
  Plugin$I,
  Plugin$J,
  Plugin$K,
  Plugin$L,
  Plugin$M,
  Plugin$N,
  Plugin$O
];
const post = [
  Plugin$1,
  Plugin$2,
  Plugin$3,
  BrowserPlugin,
  Plugin$4,
  compaction,
  Plugin$5,
  image,
  locationWatcher,
  shell,
  Plugin$6,
  snapshot,
  toolOutput,
  CompatibilityPlugin,
  Plugin$7,
  Plugin$8,
  Plugin$9,
  // Run the dynamic npm SDK loader after SDK, instance, and external plugins register their `sdk` hooks.
  DynamicProviderPlugin,
  websearch,
  Plugin
];
const guarded = /* @__PURE__ */ new Set([OpencodePlugin.id, Plugin.id]);
const list = fn("PluginInternal.list")(function* () {
  const context$1 = pick(...nodes.map((node) => node.service))(yield* context());
  const gateway = get(context$1, Service);
  const flags = get(context$1, Service$1);
  const browserContext = add(
    context$1,
    Reference,
    gateway.hostForLocation(flags.enabled("browser_stream_tunnel"))
  );
  const resolve = (plugins) => plugins.map(
    (plugin) => ({
      id: plugin.id,
      effect: (host) => plugin.effect(host).pipe(provide(plugin.id === BrowserPlugin.id ? browserContext : context$1)),
      revision: "internal",
      source: { type: "builtin" }
    })
  );
  return {
    pre: resolve(pre),
    post: resolve(post)
  };
});

export { guarded, list, requirements };
