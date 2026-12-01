import './plugin-runtime.promise.mjs';
import './plugin-runtime.effect.mjs';

process.stdout.on("error", (error) => {
  if ("code" in error && error.code === "EPIPE") return;
  throw error;
});
await import('../index.mjs');
