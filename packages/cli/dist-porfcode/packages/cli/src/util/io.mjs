import { once } from 'node:events';
import { fstatSync } from 'node:fs';
import { text } from 'node:stream/consumers';

function readStdin() {
  return text(process.stdin);
}
async function readStdinIfReady(grace) {
  const stat = fstatSync(0);
  if (stat.isFIFO() || stat.isFile()) return readStdin();
  const ready = await once(process.stdin, "readable", { signal: AbortSignal.timeout(grace) }).then(
    () => true,
    () => false
  );
  if (ready) return readStdin();
  process.stdin.destroy();
  return void 0;
}

export { readStdin, readStdinIfReady };
