import { createRequire } from 'node:module';
import path__default from 'node:path';

const require$1 = createRequire(import.meta.url);
const resolve = (name) => {
  const key = `@opencode/ui/audio/${name}`;
  return process.env.OPENCODE_NODE_ASSETS_DIR ? path__default.join(process.env.OPENCODE_NODE_ASSETS_DIR, key) : require$1.resolve(key);
};
const defaultSoundPath = resolve("bip-bop-01.mp3");
const questionSoundPath = resolve("bip-bop-03.mp3");
const permissionSoundPath = resolve("staplebops-06.mp3");
const errorSoundPath = resolve("nope-03.mp3");
const subagentDoneSoundPath = resolve("yup-01.mp3");

export { defaultSoundPath, errorSoundPath, permissionSoundPath, questionSoundPath, subagentDoneSoundPath };
