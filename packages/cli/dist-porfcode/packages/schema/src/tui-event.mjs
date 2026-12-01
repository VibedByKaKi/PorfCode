import * as TuiEvent from "./tui-event.mjs";
import { PositiveInt, optional } from './schema.mjs';
import { ephemeral, inventory } from './event.mjs';
import { SessionID } from './session-id.mjs';
import { String, Union, Literals, withDecodingDefault } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { succeed } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const DEFAULT_TOAST_DURATION = 5e3;
const PromptAppend = ephemeral({ type: "tui.prompt.append", schema: { text: String } });
const CommandExecute = ephemeral({
  type: "tui.command.execute",
  schema: {
    command: Union([
      Literals([
        "session.list",
        "session.new",
        "session.interrupt",
        "session.background",
        "session.compact",
        "session.page.up",
        "session.page.down",
        "session.line.up",
        "session.line.down",
        "session.half.page.up",
        "session.half.page.down",
        "session.first",
        "session.last",
        "prompt.clear",
        "prompt.submit",
        "agent.cycle"
      ]),
      String
    ])
  }
});
const ToastShow = ephemeral({
  type: "tui.toast.show",
  schema: {
    title: optional(String),
    message: String,
    variant: Literals(["info", "success", "warning", "error"]),
    duration: PositiveInt.pipe(withDecodingDefault(succeed(DEFAULT_TOAST_DURATION))).annotate({
      description: "Duration in milliseconds"
    })
  }
});
const SessionSelect = ephemeral({
  type: "tui.session.select",
  schema: {
    sessionID: SessionID.annotateKey({ description: "Session ID to navigate to" })
  }
});
const Definitions = inventory(PromptAppend, CommandExecute, ToastShow, SessionSelect);

export { CommandExecute, Definitions, PromptAppend, SessionSelect, ToastShow };
