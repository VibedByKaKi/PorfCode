import * as Join from "./join.mjs";
import { InviteReach } from '../../../schema/src/machine.mjs';
import { encodeSync, fromJsonString, Struct, Array as ArraySchema, Record, Unknown, String, Literal, Int, isBetween, Uint8ArrayFromBase64Url, isBetweenLength, decodeUnknownOption } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { none, map, toArray } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const PREFIX = "ocjoin_";
const MAX_LENGTH = 4096;
const Key = Uint8ArrayFromBase64Url.check(isBetweenLength(32, 32));
const Expires = Int.check(isBetween({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER }));
const Wire = Struct({
  v: Literal(1),
  home: Key,
  secret: Key,
  expires: Expires,
  reach: ArraySchema(Record(String, Unknown))
});
const decodeReach = decodeUnknownOption(InviteReach);
const decodeWire = decodeUnknownOption(fromJsonString(Wire));
const encodeWire = encodeSync(fromJsonString(Wire));
const encode = (value) => `${PREFIX}${Buffer.from(encodeWire(value)).toString("base64url")}`;
const decode = (text) => {
  if (text.length > MAX_LENGTH || !text.startsWith(PREFIX)) return none();
  const encoded = text.slice(PREFIX.length);
  const bytes = Buffer.from(encoded, "base64url");
  if (bytes.toString("base64url") !== encoded) return none();
  return map(decodeWire(bytes.toString()), (wire) => ({
    v: wire.v,
    home: wire.home,
    secret: wire.secret,
    expires: wire.expires,
    reach: wire.reach.flatMap((entry) => toArray(decodeReach(entry)))
  }));
};

export { decode, encode };
