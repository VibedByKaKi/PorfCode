import path__default from 'path';
import { AbsolutePath } from '../../../schema/src/schema.mjs';
import { customType } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sqlite-core/columns/custom.mjs';
import { decodeUnknownSync, fromJsonString, Array as ArraySchema, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

function storagePath(input) {
  if (process.platform !== "win32") return input;
  return input.replaceAll("\\", "/");
}
function isWindowsStoragePath(input) {
  return /^[A-Za-z]:\//.test(input) || input.startsWith("//");
}
function storedAbsolutePath(input) {
  const result = storagePath(input);
  if (path__default.posix.isAbsolute(result) || isWindowsStoragePath(result)) return result;
}
function absolute(input) {
  const result = storedAbsolutePath(input);
  if (result === void 0) throw new Error(`Path is not absolute: ${input}`);
  return result;
}
function toPlatform(input) {
  if (process.platform !== "win32" || !isWindowsStoragePath(input)) return input;
  return input.replaceAll("/", "\\");
}
const absoluteColumn = customType({
  dataType() {
    return "text";
  },
  toDriver(input) {
    return absolute(input);
  },
  fromDriver(input) {
    return AbsolutePath.make(toPlatform(absolute(input)));
  }
});
const directoryColumn = customType({
  dataType() {
    return "text";
  },
  toDriver(input) {
    return input ? absolute(input) : input;
  },
  fromDriver(input) {
    return input ? toPlatform(absolute(input)) : input;
  }
});
const pathColumn = customType({
  dataType() {
    return "text";
  },
  toDriver(input) {
    return storagePath(input);
  },
  fromDriver(input) {
    return storagePath(input);
  }
});
const decodeAbsoluteArray = decodeUnknownSync(fromJsonString(ArraySchema(String)));
const absoluteArrayColumn = customType({
  dataType() {
    return "text";
  },
  toDriver(input) {
    return JSON.stringify(input.map(absolute));
  },
  fromDriver(input) {
    return decodeAbsoluteArray(input).map((item) => AbsolutePath.make(toPlatform(absolute(item))));
  }
});

export { absoluteArrayColumn, absoluteColumn, directoryColumn, pathColumn, storedAbsolutePath };
