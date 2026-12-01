import * as Image from "./image.mjs";
import { JsonRpc, request } from '../simulation.mjs';
import { Struct, String, isBase64, Number, isGreaterThan, Int, Literal } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/rpc/RpcGroup.mjs';

const CapturedFrame = Struct({
  format: Literal("png"),
  width: Int.check(isGreaterThan(0)),
  height: Int.check(isGreaterThan(0)),
  /** Device pixels per logical point. */
  scale: Number.check(isGreaterThan(0)),
  data: String.check(isBase64())
});
Struct({ ...JsonRpc.RequestFields, method: Literal("ui.captureImage") });
make(request("ui.captureImage", { success: CapturedFrame }));

export { CapturedFrame };
