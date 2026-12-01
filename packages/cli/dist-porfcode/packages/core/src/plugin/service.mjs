import * as Plugin from "./service.mjs";
import '../../../schema/src/plugin.mjs';
import { Service as Service$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

class Service extends Service$1()("@opencode/Plugin") {
}
const awaitActivation = Service.use((plugins) => plugins.awaitActivation);

export { Service, awaitActivation };
