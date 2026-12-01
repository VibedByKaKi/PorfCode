import * as Instance from "./service.mjs";
import { tags } from '../../../util/src/effect/app-node.mjs';
import { unbound } from '../../../util/src/effect/layer-node.mjs';
import { Service as Service$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

class Service extends Service$1()("@opencode/Instance") {
}
const node = unbound(Service, tags.values.global);

export { Service, node };
