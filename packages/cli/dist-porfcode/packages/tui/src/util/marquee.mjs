import { graphemes, takeWidth } from './locale.mjs';
import { stringWidth } from './string-width.node.mjs';

const GAP = " · ";
function marqueeCycleWidth(value) {
  return stringWidth(value + GAP);
}
function marqueeOverflows(value, width) {
  return stringWidth(value) > width;
}
function marqueeTextParts(value, width, offset) {
  if (width <= 0) return [];
  if (stringWidth(value) <= width || offset <= 0)
    return graphemes(takeWidth(value, width)).map((value2) => ({ value: value2, separator: false }));
  const loop = [
    ...graphemes(value).map((value2) => ({ value: value2, separator: false })),
    ...graphemes(GAP).map((value2) => ({ value: value2, separator: value2 === "·" }))
  ];
  const cursor = offset % marqueeCycleWidth(value);
  const parts = [...loop, ...loop];
  const start = parts.reduce(
    (state, part, index) => state.width >= cursor ? state : { index: index + 1, width: state.width + stringWidth(part.value) },
    { index: 0, width: 0 }
  ).index;
  const visible = parts.slice(start).reduce(
    (state, part) => {
      if (state.done) return state;
      const next = stringWidth(part.value);
      if (state.width + next > width) return { ...state, done: true };
      return { count: state.count + 1, width: state.width + next, done: false };
    },
    { count: 0, width: 0, done: false }
  ).count;
  return parts.slice(start, start + visible);
}

export { marqueeCycleWidth, marqueeOverflows, marqueeTextParts };
