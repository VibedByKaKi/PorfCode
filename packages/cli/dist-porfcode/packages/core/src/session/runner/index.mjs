import * as SessionRunner from "./index.mjs";
import '../../../../schema/src/session.mjs';
import './model.mjs';
import { Service as Service$1 } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { taggedEnum } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Data.mjs';

const DrainResult = taggedEnum();
const reach = (at, entering, promotable) => {
  if (at._tag === "Continue") return entering ? "control" : "steer";
  return promotable === "steer" ? "control" : "input";
};
class Service extends Service$1()("@opencode/SessionRunner") {
}

export { DrainResult, Service, reach };
