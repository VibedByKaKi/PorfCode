import * as AppArchive from "./app-archive.mjs";
import { decodeUnknownSync, fromJsonString, Record, Tuple, Number, String } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const decodeIndex = decodeUnknownSync(
  fromJsonString(Record(String, Tuple([Number, Number])))
);
function decode(archive) {
  const length = new DataView(archive.buffer, archive.byteOffset, archive.byteLength).getUint32(0, true);
  const body = 4 + length;
  return Object.fromEntries(
    Object.entries(decodeIndex(new TextDecoder().decode(archive.subarray(4, body)))).map(([key, [offset, size]]) => [
      key,
      archive.subarray(body + offset, body + offset + size)
    ])
  );
}

export { decode };
