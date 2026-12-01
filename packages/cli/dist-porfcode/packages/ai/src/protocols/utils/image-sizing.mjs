import * as ImageSizing from "./image-sizing.mjs";
import { succeed, fail } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const isRequested = (shape) => shape.aspect !== void 0 || shape.resolution !== void 0;
const tier = (resolution) => {
  const match = /^(\d+(?:\.\d+)?)k$/i.exec(resolution);
  return match === null ? void 0 : Number(match[1]);
};
const fit = (shape, limits) => {
  const maxRatio = limits.maxRatio ?? Infinity;
  const ratio = Math.min(maxRatio, Math.max(1 / maxRatio, aspectRatio(shape)));
  const area = targetPixels(shape);
  const width = Math.sqrt(area * ratio);
  const height = Math.sqrt(area / ratio);
  const up = Math.max((limits.minEdge ?? 0) / Math.min(width, height), Math.sqrt((limits.minPixels ?? 0) / area));
  const scaled = Math.max(1, up);
  const down = Math.min(
    (limits.maxEdge ?? Infinity) / (Math.max(width, height) * scaled),
    Math.sqrt((limits.maxPixels ?? Infinity) / area) / scaled
  );
  const round = down <= 1 ? Math.floor : up >= 1 ? Math.ceil : Math.round;
  const snap = (edge) => Math.max(
    limits.multiple,
    round(Number((edge * scaled * Math.min(1, down) / limits.multiple).toFixed(6))) * limits.multiple
  );
  return { width: snap(width), height: snap(height) };
};
const nearest = (shape, sizes) => {
  const ratio = Math.log(aspectRatio(shape));
  const area = Math.log(targetPixels(shape));
  const distance = (size) => [
    Math.abs(Math.log(size.width / size.height) - ratio),
    Math.abs(Math.log(size.width * size.height) - area)
  ];
  return sizes.reduce((best, size) => {
    const [sizeRatio, sizeArea] = distance(size);
    const [bestRatio, bestArea] = distance(best);
    if (Math.abs(sizeRatio - bestRatio) > 1e-9) return sizeRatio < bestRatio ? size : best;
    return sizeArea < bestArea ? size : best;
  });
};
const exact = (route, shape, limits) => {
  if (!isRequested(shape)) return succeed(void 0);
  const size = fit(shape, limits);
  const requested = missed(shape, size);
  if (requested === void 0) return succeed(size);
  return fail(
    route.unsupported(
      shape.resolution === void 0 ? "media.aspect" : "media.resolution",
      `${route.name} can't render ${requested}; the closest size it takes is ${describe(size)}. Change aspect or resolution, or set the size in providerOptions`
    )
  );
};
const missed = (shape, size) => {
  const aspectMissed = shape.aspect !== void 0 && Math.abs(Math.log(size.width / size.height / aspectRatio(shape))) > 0.02;
  const requestedTier = shape.resolution === void 0 ? void 0 : tier(shape.resolution);
  const resolutionMissed = shape.resolution !== void 0 && (requestedTier === void 0 || Math.abs(Math.log2(Math.sqrt(size.width * size.height) / (requestedTier * 1024))) > 0.5);
  if (!aspectMissed && !resolutionMissed) return void 0;
  return [shape.aspect, shape.resolution].filter((value) => value !== void 0).join(" at ");
};
const aspectRatio = (shape) => {
  const [width, height] = (shape.aspect ?? "1:1").split(":").map(Number);
  return width / height;
};
const targetPixels = (shape) => ((tier(shape.resolution ?? "1K") ?? 1) * 1024) ** 2;
const describe = (size) => {
  const divisor = gcd(size.width, size.height);
  const width = size.width / divisor;
  const height = size.height / divisor;
  const ratio = width <= 32 && height <= 32 ? `${width}:${height}` : `${(size.width / size.height).toFixed(2)}:1`;
  return `${size.width}x${size.height} (${ratio})`;
};
const gcd = (a, b) => b === 0 ? a : gcd(b, a % b);

export { exact, fit, isRequested, nearest, tier };
