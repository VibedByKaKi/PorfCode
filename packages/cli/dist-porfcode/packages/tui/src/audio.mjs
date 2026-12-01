import { Audio } from '../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { readFile } from 'node:fs/promises';

let audio;
const sounds = /* @__PURE__ */ new Map();
function getAudio() {
  if (audio !== void 0) return audio;
  try {
    const next = Audio.create({ autoStart: false });
    next.on("error", (error, context) => {
      console.debug("tui audio error", { error, context });
    });
    audio = next;
    return next;
  } catch (error) {
    console.debug("failed to create tui audio", { error });
    audio = null;
    return null;
  }
}
function loadSoundFile(file) {
  const current = getAudio();
  if (!current) return Promise.resolve(null);
  const cached = sounds.get(file);
  if (cached) return cached;
  const task = readFile(file).then((bytes) => current.loadSound(bytes)).catch((error) => {
    console.debug("failed to load tui sound", { file, error });
    return null;
  });
  sounds.set(file, task);
  return task;
}
function play(sound, options) {
  const current = getAudio();
  if (!current) return null;
  if (!current.isStarted() && !current.start()) return null;
  return current.play(sound, options);
}
function dispose() {
  audio?.dispose();
  audio = void 0;
  sounds.clear();
}

export { dispose, loadSoundFile, play };
