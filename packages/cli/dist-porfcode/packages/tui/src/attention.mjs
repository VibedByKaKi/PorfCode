import { AttentionSoundName } from './config/index.mjs';
import stripAnsi from '../../../node_modules/.bun/strip-ansi@7.1.2/node_modules/strip-ansi/index.mjs';
import * as audio from './audio.mjs';
import { subagentDoneSoundPath, defaultSoundPath, errorSoundPath, permissionSoundPath, questionSoundPath } from './attention-sounds.node.mjs';
import { is } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const DEFAULT_TITLE = "OpenCode";
const TITLE_LIMIT = 80;
const MESSAGE_LIMIT = 240;
const BUILTIN_SOUNDS = {
  default: defaultSoundPath,
  question: questionSoundPath,
  permission: permissionSoundPath,
  error: errorSoundPath,
  done: defaultSoundPath,
  subagent_done: subagentDoneSoundPath
};
function skipped(reason) {
  return {
    ok: false,
    notification: false,
    sound: false,
    skipped: reason
  };
}
function normalizeText(input, fallback, limit) {
  const text = stripAnsi(input ?? "").replace(/[ \t]*[\r\n]+[ \t]*/g, " ").replace(/[\u0000-\u0009\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, "").trim();
  const normalized = text.length ? text : fallback;
  return Array.from(normalized).slice(0, limit).join("");
}
function clampVolume(volume) {
  if (!Number.isFinite(volume)) return 0;
  return Math.min(1, Math.max(0, volume));
}
function soundVolume(input, config) {
  if (!config.attention.sound) return;
  if (input.sound === false) return;
  if (input.sound === void 0) return clampVolume(config.attention.volume);
  if (input.sound === true) return clampVolume(config.attention.volume);
  return clampVolume(input.sound.volume ?? config.attention.volume);
}
function focusSkip(when, focus) {
  if (when === "always") return;
  if (focus === "unknown") return "focus_unknown";
  if (when === "blurred" && focus === "focused") return "focused";
  if (when === "focused" && focus === "blurred") return "blurred";
}
function createTuiAttention(input) {
  let focus = "unknown";
  let disposed = false;
  const audio$1 = input.audio ?? audio;
  const onFocus = () => {
    focus = "focused";
  };
  const onBlur = () => {
    focus = "blurred";
  };
  input.renderer.on("focus", onFocus);
  input.renderer.on("blur", onBlur);
  function soundCandidates(name) {
    return [input.config.attention.sounds[name], BUILTIN_SOUNDS[name]].filter(
      (item, index, list) => typeof item === "string" && list.indexOf(item) === index
    );
  }
  async function playSound(name, volume) {
    try {
      for (const file of soundCandidates(name)) {
        const current = await audio$1.loadSoundFile(file).catch((error) => {
          console.debug("failed to load attention sound", { file, error });
          return null;
        });
        if (disposed) return false;
        if (current == null) continue;
        if (audio$1.play(current, { volume }) != null) return true;
      }
      return false;
    } catch (error) {
      console.debug("failed to play attention sound", { error });
      return false;
    }
  }
  return {
    async notify(request) {
      try {
        if (!input.config.attention.notifications && !input.config.attention.sound) return skipped("attention_disabled");
        if (disposed || input.renderer.isDestroyed) return skipped("renderer_destroyed");
        const message = normalizeText(request.message, "", MESSAGE_LIMIT);
        if (!message) return skipped("empty_message");
        const requestedNotification = typeof request.notification === "object" ? request.notification : void 0;
        const notificationSkip = focusSkip(requestedNotification?.when ?? "blurred", focus);
        const notificationRequested = input.config.attention.notifications && request.notification !== false;
        const shouldNotify = notificationRequested && !notificationSkip;
        const notification = shouldNotify ? (() => {
          try {
            return input.renderer.triggerNotification(
              message,
              normalizeText(request.title, DEFAULT_TITLE, TITLE_LIMIT)
            );
          } catch (error) {
            console.debug("failed to trigger attention notification", { error });
            return false;
          }
        })() : false;
        const volume = soundVolume(request, input.config);
        const requestedSound = typeof request.sound === "object" ? request.sound : void 0;
        const soundSkip = volume === void 0 ? void 0 : focusSkip(requestedSound?.when ?? "always", focus);
        const soundName = requestedSound?.name && is(AttentionSoundName)(requestedSound.name) ? requestedSound.name : "default";
        const sound = volume === void 0 || soundSkip ? false : await playSound(soundName, volume);
        if (!notification && !sound) {
          if (notificationRequested && notificationSkip) return skipped(notificationSkip);
          if (soundSkip) return skipped(soundSkip);
        }
        return {
          ok: notification || sound,
          notification,
          sound
        };
      } catch (error) {
        console.debug("failed to handle attention notification", { error });
        return {
          ok: false,
          notification: false,
          sound: false
        };
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      input.renderer.off("focus", onFocus);
      input.renderer.off("blur", onBlur);
    }
  };
}

export { createTuiAttention };
