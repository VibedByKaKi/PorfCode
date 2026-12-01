import { WORK_SPINNERS, SEED_LAUNCH, SEED_WORK } from '../../../ui/one-cell-motion.mjs';
import { SUBCELL_SPINNERS } from './subcell-spinner.fixtures.mjs';

function heldFrames(glyphs, holds = []) {
  return Array.from(glyphs).flatMap((glyph, index) => Array.from({ length: holds[index] ?? 1 }, () => glyph));
}
function sequence(name, description, glyphs, interval, holds) {
  return { name, description, frames: heldFrames(glyphs, holds), interval };
}
function pulse(name, description, glyphs, duration, level, holds) {
  const shapes = heldFrames(glyphs, holds);
  const phases = Array.from({ length: duration / 40 }, (_, index) => index / (duration / 40));
  return {
    name,
    description,
    frames: phases.map((phase) => shapes[Math.floor(phase * shapes.length)]),
    interval: 40,
    // Keep a visible floor: a working indicator must never blink out entirely.
    levels: phases.map((phase) => 0.3 + 0.7 * level(phase))
  };
}
const breathe = (phase) => (1 - Math.cos(phase * 2 * Math.PI)) / 2;
const ember = (phase) => phase < 0.1 ? phase / 0.1 : ((1 - phase) / 0.9) ** 3;
const seedBreathe = pulse("Seed breathe", "A still seed carries a slow breath of light.", "▪", 1600, breathe);
const seedToggle = pulse(
  "Seed toggle",
  "An outline fills with light, then opens again.",
  "▫▪▪▫",
  1600,
  breathe
);
const ONE_CELL_SPINNERS = [
  {
    ...WORK_SPINNERS["small-toggle"],
    name: "Small toggle",
    description: "A small square opens and closes in an even rhythm."
  },
  {
    ...WORK_SPINNERS["square-toggle"],
    name: "Square toggle",
    description: "A larger square opens and closes at a slower pace."
  },
  {
    ...WORK_SPINNERS["grow-shrink"],
    name: "Grow / shrink",
    description: "An outline fills, grows, and returns to a seed."
  },
  sequence(
    "Inset bloom",
    "A square within a square opens into a full bloom.",
    "▫▪▣■▣▪",
    120,
    [3]
  ),
  sequence("Hollow bloom", "The outline grows before its center fills.", "▫□▣■▣□", 160, [
    3
  ]),
  sequence(
    "Corner orbit",
    "A small square traces four corners without leaving its cell.",
    "◰◳◲◱",
    160
  ),
  {
    ...WORK_SPINNERS["quadrant-orbit"],
    name: "Quadrant orbit",
    description: "Four corners take their turn, clockwise."
  },
  sequence("Half rotation", "Light and shade circle a still square.", "◧⬒◨⬓", 200),
  { ...WORK_SPINNERS.crosshatch, name: "Crosshatch", description: "Diagonal threads cross, then change direction." },
  {
    ...WORK_SPINNERS["density-wave"],
    name: "Density wave",
    description: "Grain gathers into a block, then thins. The color stays still."
  },
  sequence(
    "Fill / drain",
    "A narrow tide rises, then returns.",
    "▁▂▃▄▅▆▇█▇▆▅▄▃▂",
    80,
    [2, 2, 1, 1, 1, 1, 1, 2, 1, 1, 1, 1, 1, 2]
  ),
  sequence(
    "Double beat",
    "Two quick swells, then a quiet seed.",
    "▪■▪■▪",
    100,
    [1, 1, 2, 1, 11]
  ),
  sequence("Beacon", "One large flash settles into a seed that stays in sight.", "■▣▪", 120, [1, 1, 12]),
  sequence(
    "Held bloom",
    "A seed swells, holds its bloom, then rests.",
    "▪▣■▣▪",
    160,
    [4, 1, 2, 1, 2]
  ),
  seedBreathe,
  pulse("Square breathe", "A larger square takes a longer breath.", "■", 2400, breathe),
  pulse("Inset breathe", "A square within a square holds a soft breath of light.", "▣", 2e3, breathe),
  pulse(
    "Bloom + glow",
    "A small bloom grows with the light, then recedes.",
    "▪▣■▣▪",
    1600,
    breathe,
    [6, 3, 2, 3, 6]
  ),
  pulse(
    "Soft heartbeat",
    "Two soft beats of light, then a quiet glow.",
    "▪",
    1600,
    (phase) => Math.max(Math.exp(-(((phase - 0.2) / 0.08) ** 2)), 0.75 * Math.exp(-(((phase - 0.4) / 0.08) ** 2)))
  ),
  pulse("Ember", "A quick spark leaves a long glow in a still square.", "▣", 1600, ember),
  { ...seedToggle, launch: SEED_LAUNCH },
  pulse("Seed ember", "A small, still seed catches light and lets it linger.", "▪", 1600, ember),
  {
    ...SEED_WORK,
    name: "Seed handoff",
    description: "A spark lingers, then the breath grows quiet.",
    launch: SEED_LAUNCH
  },
  ...SUBCELL_SPINNERS
];

export { ONE_CELL_SPINNERS };
