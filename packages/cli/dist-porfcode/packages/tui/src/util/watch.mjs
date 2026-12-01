import { watch } from 'node:fs';

function safeWatch(target, listener) {
  const disabled = process.env.OPENCODE_FILEWATCHER_DISABLE ?? process.env.OPENCODE_DISABLE_FILEWATCHER;
  if (disabled === "1" || disabled?.toLowerCase() === "true") return;
  try {
    const watcher = watch(target, listener);
    watcher.on("error", (error) => {
      watcher.close();
      console.error("Watch failed, live-reload disabled", { target, error });
    });
    return watcher;
  } catch (error) {
    console.error("Failed to watch path, live-reload disabled", { target, error });
    return;
  }
}

export { safeWatch };
