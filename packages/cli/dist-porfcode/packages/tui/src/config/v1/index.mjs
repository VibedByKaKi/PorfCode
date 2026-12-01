import '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { KeybindOverrides } from './keybind.mjs';
import { Literals, Record, Unknown, String, Union, mutable, Tuple, Int, isGreaterThan, Number, isGreaterThanOrEqualTo, Struct, Boolean, optionalKey, optional, isLessThanOrEqualTo, Literal, Array as ArraySchema } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const AttentionSoundName = Literals(["default", "question", "permission", "error", "done", "subagent_done"]);
const PluginOptions = Record(String, Unknown);
const PluginSpec = Union([String, mutable(Tuple([String, PluginOptions]))]);
const LeaderTimeout = Int.check(isGreaterThan(0)).annotate({
  description: "Leader key timeout in milliseconds"
});
const ScrollSpeed = Number.check(isGreaterThanOrEqualTo(1e-3));
const ScrollAcceleration = Struct({
  enabled: Boolean.annotate({
    description: "Enable scroll acceleration"
  })
}).annotate({
  description: "Scroll acceleration settings"
});
const DiffStyle = Literals(["auto", "stacked"]).annotate({
  description: "Control diff rendering style: 'auto' adapts to terminal width, 'stacked' always shows single column"
});
const AttentionSounds = Record(AttentionSoundName, optionalKey(String));
const Attention = Struct({
  enabled: optional(Boolean),
  notifications: optional(Boolean),
  sound: optional(Boolean),
  volume: optional(Number.check(isGreaterThanOrEqualTo(0), isLessThanOrEqualTo(1))),
  sound_pack: optional(String),
  sounds: optional(AttentionSounds)
}).annotate({
  description: "Attention notification and sound settings"
});
const Cursor = Struct({
  style: optional(Literals(["block", "underline", "line", "default"])).annotate({
    description: "Cursor shape. Use 'default' to preserve the terminal setting"
  }),
  blinking: optional(Boolean).annotate({
    description: "Whether the cursor blinks. Has no effect when style is 'default'"
  })
}).annotate({
  description: "Terminal cursor settings"
});
const PromptSize = Int.check(isGreaterThan(0));
const Prompt = Struct({
  max_height: optional(PromptSize).annotate({
    description: "Prompt textarea max height"
  }),
  max_width: optional(Union([PromptSize, Literal("auto")])).annotate({
    description: "Home prompt max width: a positive integer for a fixed cap, or 'auto' to scale with terminal width"
  })
}).annotate({
  description: "Prompt size settings"
});
const Info = Struct({
  $schema: optional(String),
  theme: optional(String),
  keybinds: optional(KeybindOverrides),
  plugin: optional(ArraySchema(PluginSpec)),
  plugin_enabled: optional(Record(String, Boolean)),
  leader_timeout: optional(LeaderTimeout),
  attention: optional(Attention),
  prompt: optional(Prompt),
  scroll_speed: optional(ScrollSpeed).annotate({
    description: "TUI scroll speed"
  }),
  scroll_acceleration: optional(ScrollAcceleration),
  diff_style: optional(DiffStyle),
  mouse: optional(Boolean).annotate({
    description: "Enable or disable mouse capture (default: true)"
  }),
  cursor: optional(Cursor)
});
Struct({
  terminalSuspend: Boolean
});

export { Attention, AttentionSoundName, AttentionSounds, Cursor, DiffStyle, Info, LeaderTimeout, PluginOptions, PluginSpec, Prompt, ScrollAcceleration, ScrollSpeed };
