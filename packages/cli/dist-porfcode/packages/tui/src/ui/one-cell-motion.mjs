import { octantGlyph } from './subcell.mjs';

function oneCellFrame(animation, elapsed) {
  const introDuration = animation.intro ? animation.intro.frames.length * animation.intro.interval : 0;
  const intro = elapsed < introDuration;
  const clip = intro ? animation.intro : animation;
  const pace = animation.pace;
  const progress = pace ? Math.max(0, Math.min(1, (elapsed - pace.after) / pace.duration)) : 0;
  const time = intro ? elapsed : !pace ? elapsed - introDuration : (elapsed - introDuration) * pace.initial + (pace.final - pace.initial) * (pace.duration * (progress ** 3 - progress ** 4 / 2) + Math.max(0, elapsed - pace.after - pace.duration));
  const frame = Math.floor(time * clip.frames.length / (clip.interval * clip.frames.length));
  const index = !intro && animation.once ? Math.min(frame, clip.frames.length - 1) : frame % clip.frames.length;
  return {
    glyph: clip.frames[index],
    level: clip.levels?.[index] ?? 1,
    complete: !intro && !!animation.once && frame >= clip.frames.length - 1
  };
}
const SEED_WORK = {
  frames: Array.from({ length: 40 }, () => "▪"),
  interval: 40,
  levels: Array.from({ length: 40 }, (_, index) => 0.3 + 0.7 * (1 - Math.cos(index / 40 * 2 * Math.PI)) / 2),
  intro: {
    frames: Array.from({ length: 80 }, () => "▪"),
    interval: 40,
    levels: Array.from({ length: 80 }, (_, index) => {
      const phase = index / 80;
      return 0.3 + 0.7 * (phase < 0.125 ? phase / 0.125 : phase < 0.375 ? 1 : ((1 - phase) / 0.625) ** 3);
    })
  },
  pace: { initial: 1.25, final: 0.5, after: 3e4, duration: 3e4 }
};
const WORK_PACE = { initial: 1.2, final: 0.96, after: 3e4, duration: 3e4 };
const lower = [2, 3, 5, 7, 6, 4];
const BLOCK_LOW_COMET = {
  frames: lower.flatMap((point, index, path) => {
    const leading = 1 << point | 1 << path[(index + 5) % 6];
    const full = leading | 1 << path[(index + 4) % 6];
    return [full, full, full, leading, leading].map(octantGlyph);
  }),
  interval: 40,
  pace: WORK_PACE
};
const BLOCK_SOFT_SWEEP = {
  frames: [20, 20, 20, 28, 60, 56, 40, 40, 40, 56, 60, 28].map(octantGlyph),
  interval: 100,
  pace: WORK_PACE
};
const BLOCK_SOFT_SLIDE = {
  frames: [20, 20, 20, 20, 20, 40, 40, 40, 40, 40].map(octantGlyph),
  interval: 100,
  levels: [0.55, 0.85, 1, 0.85, 0.55, 0.55, 0.85, 1, 0.85, 0.55]
};
const WORK_SPINNERS = {
  "block-soft-slide": BLOCK_SOFT_SLIDE,
  "block-soft-sweep": BLOCK_SOFT_SWEEP,
  "block-low-comet": BLOCK_LOW_COMET,
  "block-low-duet": {
    frames: lower.slice(0, 3).flatMap((point, index) => {
      const heads = 1 << point | 1 << lower[(index + 3) % 6];
      const full = heads | 1 << lower[(index + 2) % 6] | 1 << lower[(index + 5) % 6];
      return [full, full, full, heads].map(octantGlyph);
    }),
    interval: 60
  },
  "block-shuttle": { frames: [20, 40].map(octantGlyph), interval: 500 },
  "block-bridge": { frames: [20, 20, 20, 60, 40, 40, 40, 60].map(octantGlyph), interval: 120 },
  "block-squeeze": {
    frames: [20, 20, 20, 16, 32, 40, 40, 40, 32, 16].map(octantGlyph),
    interval: 100
  },
  "small-toggle": { frames: Array.from("▫▪"), interval: 320 },
  "square-toggle": { frames: Array.from("□■"), interval: 500 },
  "grow-shrink": { frames: Array.from("▫▫▪■▪"), interval: 180 },
  "quadrant-orbit": { frames: Array.from("▘▝▗▖"), interval: 160 },
  crosshatch: { frames: Array.from("▧▩▨▩"), interval: 240 },
  "density-wave": { frames: Array.from("░░░▒▓█▓▒"), interval: 160 },
  seed: SEED_WORK
};
const SEED_LAUNCH = {
  frames: Array.from({ length: 21 }, (_, index) => index < 10 ? "▫" : "▪"),
  interval: 40,
  levels: SEED_WORK.levels.slice(0, 21),
  once: true
};
const SEED_MONO = { frames: ["-", "\\", "|", "/"], interval: 120 };

export { BLOCK_LOW_COMET, BLOCK_SOFT_SLIDE, BLOCK_SOFT_SWEEP, SEED_LAUNCH, SEED_MONO, SEED_WORK, WORK_SPINNERS, oneCellFrame };
