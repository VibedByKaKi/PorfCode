import * as ConfigExperimental from "./experimental.mjs";
import { optional, NonNegativeInt } from '../schema.mjs';
import { registry, optInOnly, localOnly } from './flag.mjs';
import { Selection } from './model.mjs';
import { Info as Info$2 } from './policy.mjs';
import { Class, Array as ArraySchema, Union, DurationFromString, Literal, Boolean, Struct } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Record.mjs';

let Info$1 = class Info extends Class("ConfigExperimental.Info")({
  portable_shell_scanner: Boolean.pipe(optional).annotate({
    description: "Deprecated: the built-in shell permission scanner is now always enabled."
  }),
  codemode_vm: Boolean.pipe(optional).annotate({
    description: "Deprecated: ignored because Code Mode always runs on the VM."
  }),
  all_flags: Boolean.pipe(optional).annotate({
    description: "Enable all flags except opt-in-only flags on any build channel, like OPENCODE_FLAGS=all. Per-flag config settings take precedence over all_flags; false leaves the build defaults in effect."
  }),
  ...map(
    registry,
    (description, key) => Boolean.pipe(optional).annotate({
      description: optInOnly.has(key) || localOnly.has(key) ? description : `${description} Defaults to on in local and dev builds and off in releases.`
    })
  ),
  video_generate: Union([
    Boolean,
    Struct({
      model: Selection.pipe(optional).annotate({
        description: "Default model for the generate_video tool when the agent doesn't choose one, as providerID/modelID. Falls back to automatic selection when it isn't available."
      })
    })
  ]).pipe(optional).annotate({
    description: "Settings for the generate_video tool, which is offered while a connected provider has a video model."
  }),
  part_rows: Boolean.pipe(optional).annotate({
    description: "Write each assistant part as its own session_part row instead of rewriting the whole message on every event. Defaults to true; set false to fall back to whole-message writes."
  }),
  image_generate: Union([
    Boolean,
    Struct({
      model: Selection.pipe(optional).annotate({
        description: "Default model for the generate_image tool when the agent doesn't choose one, as providerID/modelID. Falls back to automatic selection when it isn't available."
      })
    })
  ]).pipe(optional).annotate({
    description: "Settings for the generate_image tool, which is offered while a connected provider has an image model."
  }),
  subagent_depth: NonNegativeInt.pipe(optional).annotate({
    description: "Maximum subagent nesting depth. Defaults to 1."
  }),
  location_idle_timeout: Union([DurationFromString, Literal(false)]).pipe(optional).annotate({
    description: 'How long a location can go without session activity before its services are unloaded. Running sessions and background jobs keep a location loaded. Set to false to never unload (default: "60 minutes")'
  }),
  policies: Info$2.pipe(ArraySchema, optional).annotate({
    description: "Deprecated: use top-level policies. Ordered policies controlling access to configured resources"
  })
}) {
};

export { Info$1 as Info };
