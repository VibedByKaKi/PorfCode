import * as ConfigMedia from "./media.mjs";
import { optional, PositiveInt } from '../schema.mjs';
import { Class, Boolean } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class Image extends Class("Config.Media.Image")({
  auto_resize: Boolean.pipe(optional),
  max_width: PositiveInt.pipe(optional),
  max_height: PositiveInt.pipe(optional),
  max_base64_bytes: PositiveInt.pipe(optional)
}) {
}
let Info$1 = class Info extends Class("Config.Media")({
  image: Image.pipe(optional)
}) {
};

export { Image, Info$1 as Info };
