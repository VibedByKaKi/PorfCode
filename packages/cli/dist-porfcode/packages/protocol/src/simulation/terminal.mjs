import * as Terminal from "./terminal.mjs";
import { JsonRpc, request } from '../simulation.mjs';
import { Tuple, Number, Struct, String, isBase64, optionalKey, Array as ArraySchema, Literals } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/rpc/RpcGroup.mjs';

const Surface = "terminal";
const Capabilities = [
  "ui.capture",
  /** The frontend records its terminal output; `ui.recording.finish` returns the timeline. */
  "ui.recording.finish",
  /** The recording timeline includes pointer events, in cells. */
  "ui.recording.pointer"
];
const Color = Tuple([Number, Number, Number, Number]);
const CapturedImage = Struct({
  x: Number,
  y: Number,
  width: Number,
  height: Number,
  pixelWidth: Number,
  pixelHeight: Number,
  rgba: String.check(isBase64())
});
const CapturedFrame = Struct({
  cols: Number,
  rows: Number,
  cursor: Tuple([Number, Number]),
  lines: ArraySchema(
    Struct({
      spans: ArraySchema(
        Struct({
          text: String,
          fg: Color,
          bg: Color,
          attributes: Number,
          width: Number
        })
      )
    })
  ),
  images: optionalKey(ArraySchema(CapturedImage))
});
const RecordingFinish = String;
const Request = Struct({
  ...JsonRpc.RequestFields,
  method: Literals(["ui.capture", "ui.recording.finish"])
});
make(
  request("ui.capture", { success: CapturedFrame }),
  request("ui.recording.finish", { success: RecordingFinish })
);

export { Capabilities, CapturedFrame, CapturedImage, Color, RecordingFinish, Request, Surface };
