import * as Push from "./push.mjs";
import { inventory, ephemeral } from './event.mjs';
import { optional, NonNegativeInt } from './schema.mjs';
import { Struct, Boolean, String, isPattern, brand, annotate, Literals, Record, Array as ArraySchema } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const DeviceID = String.check(
  isPattern(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
).pipe(
  brand("Push.DeviceID"),
  annotate({ identifier: "Push.DeviceID", description: "A lowercase canonical UUID chosen by the phone" })
);
const Time = NonNegativeInt.annotate({
  description: "Milliseconds since the Unix epoch"
});
const Level = Literals(["all", "attention", "none"]).annotate({ identifier: "Push.Level" });
const Bell = Struct({
  level: Level,
  until: Time.pipe(optional)
}).annotate({ identifier: "Push.Bell" });
const Settings = Struct({
  paused: Boolean,
  until: Time.pipe(optional)
}).annotate({ identifier: "Push.Settings" });
const DeviceSettings = Struct({
  default: Level
}).annotate({ identifier: "Push.DeviceSettings" });
const Platform = Literals(["android", "ios"]).annotate({ identifier: "Push.Platform" });
const Register = Struct({
  callbackURL: String,
  expiresAt: Time,
  publicKey: String,
  platform: Platform,
  name: String,
  settings: DeviceSettings.pipe(optional)
}).annotate({ identifier: "Push.Register" });
const Registered = Struct({
  publicKey: String
}).annotate({ identifier: "Push.Registered" });
const DevicePatch = Struct({
  paused: Boolean.pipe(optional),
  settings: DeviceSettings.pipe(optional)
}).annotate({ identifier: "Push.DevicePatch" });
const Device = Struct({
  id: DeviceID,
  name: String,
  platform: Platform,
  expiresAt: Time,
  settings: DeviceSettings,
  paused: Boolean,
  sessions: Record(String, Bell),
  time: Struct({
    created: Time,
    updated: Time
  })
}).annotate({ identifier: "Push.Device" });
const Info = Struct({
  settings: Settings,
  devices: ArraySchema(Device),
  sessions: Record(String, Bell)
}).annotate({ identifier: "Push.Info" });
const Updated = ephemeral({ type: "experimental.push.updated", schema: {} });
const Event = { Updated, Definitions: inventory(Updated) };

export { Bell, Device, DeviceID, DevicePatch, DeviceSettings, Event, Info, Level, Platform, Register, Registered, Settings, Time };
