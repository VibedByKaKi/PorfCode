import * as Instance from "./instance.mjs";
import { node as node$8 } from './agent.mjs';
import { node as node$2 } from './app.mjs';
import { node as node$9 } from './artifact.mjs';
import { node as node$i } from './aisdk.mjs';
import { node as node$g } from './model.mjs';
import { node as node$f } from './provider.mjs';
import { node as node$a } from './command.mjs';
import { node as node$6, configured } from './config.mjs';
import { node as node$7 } from './flag.mjs';
import { group, tagged, compileChild, compile } from '../../util/src/effect/layer-node.mjs';
import { tags } from '../../util/src/effect/app-node.mjs';
import { node as node$w } from './file-mutation.mjs';
import { node as node$x } from './file-write.mjs';
import { node as node$5 } from './environment/environments.mjs';
import '../../util/src/process.mjs';
import './environment/files.mjs';
import { node as node$4 } from './environment/environment.mjs';
import { node as node$y } from './formatter.mjs';
import { DirectoryNotFoundError, node as node$o } from './filesystem.mjs';
import { node as node$n } from './filesystem/search.mjs';
import { node as node$H } from './generate.mjs';
import { node as node$I } from './voice.mjs';
import { node as node$J } from './usage-limits.mjs';
import { node as node$G } from './form.mjs';
import { node as node$D } from './image.mjs';
import { node as node$T } from './filesystem/location-watcher.mjs';
import { node as node$e } from './integration.mjs';
import { dependencies, node, boundNode } from './location.mjs';
import { Service, node as node$3 } from './location-lifecycle.mjs';
import { node as node$v } from './file-access.mjs';
import { node as node$h } from './model-resolver.mjs';
import { node as node$z } from './mcp/index.mjs';
import { node as node$A } from './permission.mjs';
import { node as node$j } from './plugin.mjs';
import { node as node$k } from './plugin/hooks.mjs';
import { node as node$1, bound } from './plugin/instance.mjs';
import { node as node$l } from './plugin/supervisor.mjs';
import { node as node$m } from './worktree/strategies.mjs';
import { node as node$q } from './pty.mjs';
import { node as node$r } from './shell.mjs';
import { node as node$p } from './shell/select.mjs';
import { node as node$b } from './reference.mjs';
import { node as node$c } from './rpc.mjs';
import { node as node$d } from './websearch.mjs';
import { node as node$F } from './reference/instructions.mjs';
import { node as node$R } from './session/runner/llm.mjs';
import { node as node$M } from './session/runner/model.mjs';
import { node as node$N } from './session/compaction.mjs';
import { node as node$O } from './session/title.mjs';
import { node as node$P } from './session/context.mjs';
import { node as node$s } from './skill.mjs';
import { node as node$E } from './skill/instructions.mjs';
import { node as node$Q } from './snapshot.mjs';
import { node as node$u, configured as configured$1 } from './instruction-discovery.mjs';
import { node as node$t } from './instructions/builtins.mjs';
import { node as node$L } from './session/instructions.mjs';
import { node as node$K } from './tool/mcp.mjs';
import { node as node$B } from './tool.mjs';
import { node as node$C } from './tool-output.mjs';
import { node as node$S } from './vcs.mjs';
export { Service, node } from './instance/service.mjs';
import { catchCause, unwrap, tap } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { failCause, catch as catch_, fail, die, addFinalizer, logInfo } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { get } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

const nodes = [
  node$2,
  node,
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
  node$1,
  node$l,
  node$m,
  node$n,
  node$o,
  node$p,
  node$q,
  node$r,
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
  // Start repository watches only after boot-critical filesystem and Git work.
  node$T
];
const graph = group(nodes);
function globals(replacements = []) {
  return group(
    tagged(group([graph, ...dependencies]), tags.values.global, replacements)
  );
}
const vanillaReplacements = [
  node$6.replace(configured({ project: false, global: false })),
  node$u.replace(configured$1({ project: false, global: false }))
];
function layer(ref, options = {}) {
  const startedAt = performance.now();
  const replacements = [
    ...options.discovery === false ? vanillaReplacements : [],
    ...options.replacements ?? [],
    node.replace(boundNode(ref)),
    node$1.replace(bound(options.plugins ?? []))
  ];
  return (options.host ? compileChild(graph, { host: options.host, replacements }) : compile(graph, { replacements, shared: tags.values.global })).pipe(
    // A missing directory is expected; other instance boot failures remain defects.
    catchCause(
      (cause) => unwrap(
        failCause(cause).pipe(
          catch_(
            (error) => error instanceof DirectoryNotFoundError ? fail(error) : die(error)
          )
        )
      )
    ),
    tap((context) => addFinalizer(() => get(context, Service).shutdown)),
    tap(
      () => logInfo("location services booted", {
        directory: ref.directory,
        workspaceID: ref.workspaceID,
        durationMs: Math.round(performance.now() - startedAt)
      })
    )
  );
}

export { globals, graph, layer };
