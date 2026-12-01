import * as Image from "./image.mjs";
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import { create } from './state.mjs';
import { Service as Service$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, cached, tryPromise, flatMap, fn } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { TaggedError, Number, String as String$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class ResizerUnavailableError extends TaggedError()(
  "Image.ResizerUnavailableError",
  {}
) {
}
class DecodeError extends TaggedError()("Image.DecodeError", {
  resource: String$1
}) {
  get message() {
    return `Image could not be decoded: ${this.resource}`;
  }
}
class SizeError extends TaggedError()("Image.SizeError", {
  resource: String$1,
  width: Number,
  height: Number,
  bytes: Number,
  maxWidth: Number,
  maxHeight: Number,
  maxBytes: Number
}) {
  get message() {
    if (this.width <= 0 || this.height <= 0)
      return `Image ${this.resource} has base64 size ${this.bytes}, exceeding configured limit ${this.maxBytes} bytes`;
    return `Image ${this.resource} is ${this.width}x${this.height} with base64 size ${this.bytes}, exceeding configured limits ${this.maxWidth}x${this.maxHeight}/${this.maxBytes} bytes`;
  }
}
class Service extends Service$1()("@opencode/Image") {
}
const makeState = () => create({
  name: "image",
  initial: () => ({
    autoResize: true,
    maxWidth: 2e3,
    maxHeight: 2e3,
    maxBase64Bytes: 5 * 1024 * 1024
  }),
  editor: (editor) => ({
    configure: (limits) => {
      if (limits.autoResize !== void 0) editor.autoResize = limits.autoResize;
      if (limits.maxWidth !== void 0) editor.maxWidth = limits.maxWidth;
      if (limits.maxHeight !== void 0) editor.maxHeight = limits.maxHeight;
      if (limits.maxBase64Bytes !== void 0) editor.maxBase64Bytes = limits.maxBase64Bytes;
    }
  })
});
const layer = (resizer) => effect(
  Service,
  gen(function* () {
    const state = makeState();
    const loadAdapter = yield* cached(
      tryPromise({
        try: () => import('./image/photon.mjs'),
        catch: () => new ResizerUnavailableError()
      }).pipe(flatMap((adapter) => adapter.make))
    );
    const normalize = fn("Image.normalize")(function* (resource, content) {
      const normalize2 = yield* loadAdapter;
      return yield* normalize2(resource, content, state.get());
    });
    return Service.of({ transform: state.transform, reload: state.reload, normalize });
  })
);
const configured = (resizer) => makeLocationNode({ service: Service, layer: layer(), deps: [] });
const node = configured();

export { DecodeError, ResizerUnavailableError, Service, SizeError, configured, node };
