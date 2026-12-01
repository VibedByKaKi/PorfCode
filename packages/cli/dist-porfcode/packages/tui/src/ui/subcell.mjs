const OCTANTS = /* @__PURE__ */ new Map([
  [0, " "],
  [1, "𜺨"],
  [2, "𜺫"],
  [3, "🮂"],
  [5, "▘"],
  [10, "▝"],
  [15, "▀"],
  [20, "🯦"],
  [40, "🯧"],
  [63, "🮅"],
  [64, "𜺣"],
  [80, "▖"],
  [85, "▌"],
  [90, "▞"],
  [95, "▛"],
  [128, "𜺠"],
  [160, "▗"],
  [165, "▚"],
  [170, "▐"],
  [175, "▜"],
  [192, "▂"],
  [240, "▄"],
  [245, "▙"],
  [250, "▟"],
  [252, "▆"],
  [255, "█"]
]);
function octantGlyph(mask) {
  return OCTANTS.get(mask) ?? String.fromCodePoint(118016 + mask - [...OCTANTS.keys()].filter((value) => value < mask).length);
}

export { octantGlyph };
