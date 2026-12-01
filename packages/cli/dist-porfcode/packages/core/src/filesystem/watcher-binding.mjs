import { createRequire } from 'node:module';

function load() {
  const require = createRequire(import.meta.url);
  const libc = "glibc";
  return require(
    process.env.OPENCODE_PARCEL_WATCHER_PATH ?? `@parcel/watcher-${process.platform}-${process.arch}${process.platform === "linux" ? `-${libc}` : ""}`
  );
}

export { load as default };
