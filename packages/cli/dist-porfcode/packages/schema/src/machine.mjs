import * as Machine from "./machine.mjs";
import { Struct, String, optional, Boolean, Array as ArraySchema, Int, Union, Literal, optionalKey, Number, Literals } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Refusal = Union([
  /** The worker speaks a different protocol version than this server. Update whichever is older. */
  Struct({ type: Literal("protocol-mismatch"), worker: Int, server: Int }),
  /** The worker's first message could not be read. */
  Struct({ type: Literal("protocol-error") })
]).annotate({ identifier: "Machine.Refusal" });
const Transport = Union([
  Struct({ type: Literal("websocket") }),
  Struct({
    type: Literal("iroh"),
    /** The path Iroh selected, once it has one. */
    route: optionalKey(
      Struct({
        path: Literals(["direct", "relayed"]),
        rtt: Number.annotate({ description: "Round-trip time in milliseconds" })
      })
    )
  })
]).annotate({ identifier: "Machine.Transport" });
const Status = Union([
  /** Added, and no worker has joined it yet. */
  Struct({ type: Literal("unpaired") }),
  /** Joined, and no worker is connected. */
  Struct({ type: Literal("offline") }),
  Struct({
    type: Literal("online"),
    os: String,
    arch: String,
    connection: optionalKey(Transport)
  }),
  /** The worker's last connection was refused, and none has been served since. */
  Struct({ type: Literal("incompatible"), reason: Refusal })
]).annotate({ identifier: "Machine.Status" });
const Info = Struct({
  id: String,
  status: Status
}).annotate({ identifier: "Machine.Info" });
const Reach = Struct({
  type: Literal("url"),
  url: String
}).annotate({ identifier: "Machine.Reach" });
const InviteReach = Union([Reach, Struct({ type: Literal("iroh") })]);
const AddPayload = Struct({
  name: String,
  reach: ArraySchema(Reach),
  replace: optional(Boolean)
}).annotate({ identifier: "Machine.AddPayload" });
const Invite = Struct({
  name: String,
  join: String,
  expires: Int,
  reach: ArraySchema(InviteReach)
}).annotate({ identifier: "Machine.Invite" });

export { AddPayload, Info, Invite, InviteReach, Reach, Refusal, Status, Transport };
