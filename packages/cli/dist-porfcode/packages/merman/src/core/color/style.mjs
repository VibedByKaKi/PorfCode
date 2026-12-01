import '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { RGBA2 } from '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

const DIAGRAM_FADE_STEPS = [1, 2, 3, 4, 5];
function numberedStyleKeys(prefix, steps) {
  return steps.map((step) => `${prefix}${step}`);
}
function rgba(rgb) {
  return RGBA2.fromInts(rgb[0], rgb[1], rgb[2], 255);
}
function blendColor(from, to, amount) {
  if (!from && !to) return void 0;
  if (!from) return to;
  if (!to) return from;
  const [fromR, fromG, fromB, fromA] = from.toInts();
  const [toR, toG, toB, toA] = to.toInts();
  const mix = (left, right) => left + (right - left) * amount;
  return RGBA2.fromInts(mix(fromR, toR), mix(fromG, toG), mix(fromB, toB), mix(fromA, toA));
}
function createColorRampTheme(styles, from, to) {
  return Object.fromEntries(
    styles.map((style, index) => [style, blendColor(from, to, (index + 1) / (styles.length + 1))])
  );
}

export { DIAGRAM_FADE_STEPS, blendColor, createColorRampTheme, numberedStyleKeys, rgba };
