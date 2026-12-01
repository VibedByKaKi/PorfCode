import * as EventManifest from "./event-manifest.mjs";
import { Event as Event$5 } from './agent.mjs';
import { Event as Event$m } from './artifact.mjs';
import { Event as Event$c } from './command.mjs';
import { Event as Event$d } from './config.mjs';
import { Event as Event$1 } from './credential.mjs';
export { Durable } from './durable-event-manifest.mjs';
import { latest, inventory } from './event.mjs';
import { Event as Event$6 } from './filesystem.mjs';
import { Event as Event$n } from './v1/filesystem.mjs';
import { Event as Event$j } from './form.mjs';
import { Definitions as Definitions$5 } from './installation-event.mjs';
import { Event as Event$i } from './job.mjs';
import { Event as Event$2 } from './integration.mjs';
import { Definitions as Definitions$9 } from './v1/legacy-event.mjs';
import { Definitions as Definitions$7 } from './lsp-event.mjs';
import { Definitions as Definitions$2 } from './location-event.mjs';
import { StatusChanged, ResourcesChanged, ExperimentalEvent, Definitions as Definitions$8 } from './mcp-event.mjs';
import { Event as Event$4 } from './model.mjs';
import { Event } from './models-dev.mjs';
import { Event as Event$8 } from './permission.mjs';
import { Event as Event$g } from './persistent-pty.mjs';
import { Event as Event$9 } from './plugin.mjs';
import { Event as Event$a } from './project.mjs';
import { Event as Event$3 } from './provider.mjs';
import { Event as Event$b } from './worktree.mjs';
import { Event as Event$f } from './pty.mjs';
import { Event as Event$7 } from './reference.mjs';
import { Definitions as Definitions$c } from './server-event.mjs';
import { Event as Event$h } from './shell.mjs';
import { Event as Event$e } from './skill.mjs';
import { Definitions as Definitions$1 } from './session-event.mjs';
import { Definitions as Definitions$3 } from './session-status-event.mjs';
import { Definitions as Definitions$4 } from './tui-event.mjs';
import { Definitions as Definitions$6 } from './vcs-event.mjs';
import { Definitions as Definitions$a } from './workspace-event.mjs';
import { Definitions as Definitions$b } from './worktree-event.mjs';
import { Event as Event$k } from './websearch.mjs';
import { Event as Event$l } from './push.mjs';

const coreDefinitions = inventory(...Definitions$1);
const foundationDefinitions = inventory(
  ...Definitions$2,
  ...Event.Definitions,
  ...Event$1.Definitions,
  ...Event$2.Definitions,
  ...Event$3.Definitions,
  ...Event$4.Definitions,
  ...Event$5.Definitions,
  ...coreDefinitions
);
const featureDefinitions = inventory(
  ...Event$6.Definitions,
  ...Event$7.Definitions,
  ...Event$8.Definitions,
  ...Event$9.Definitions,
  ...Event$a.Definitions,
  ...Event$b.Definitions,
  ...Event$c.Definitions,
  ...Event$d.Definitions,
  ...Event$e.Definitions,
  ...Event$f.Definitions,
  ...Event$g.Definitions,
  ...Event$h.Definitions,
  ...Event$i.Definitions,
  ...Event$j.Definitions,
  ...Event$k.Definitions,
  ...Event$l.Definitions,
  ...Event$m.Definitions
);
const ServerDefinitions = inventory(
  ...foundationDefinitions,
  ...featureDefinitions,
  ...Definitions$3,
  ...Definitions$4,
  ...Definitions$5,
  ...Definitions$6,
  StatusChanged,
  ResourcesChanged,
  ExperimentalEvent
);
const Server = latest(ServerDefinitions);
const isServer = (event) => Server.has(event.type);
const Definitions = inventory(
  ...foundationDefinitions,
  ...Definitions$5,
  ...featureDefinitions,
  ...Definitions$7,
  ...Definitions$4,
  ...Definitions$8,
  ...Definitions$9,
  ...Event$n.Definitions,
  ...Definitions$3,
  ...Definitions$6,
  ...Definitions$a,
  ...Definitions$b,
  ...Definitions$c
);
latest(Definitions);

export { Definitions, Server, ServerDefinitions, isServer };
