import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { RGBA2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function getScannerState(frameIndex, totalChars, options) {
  const { direction = "forward", holdFrames = {} } = options;
  if (direction === "bidirectional") {
    const forwardFrames = totalChars;
    const holdEndFrames = holdFrames.end ?? 0;
    const backwardFrames = totalChars - 1;
    if (frameIndex < forwardFrames) {
      return {
        activePosition: frameIndex,
        isHolding: false,
        holdProgress: 0,
        holdTotal: 0,
        movementProgress: frameIndex,
        movementTotal: forwardFrames,
        isMovingForward: true
      };
    } else if (frameIndex < forwardFrames + holdEndFrames) {
      return {
        activePosition: totalChars - 1,
        isHolding: true,
        holdProgress: frameIndex - forwardFrames,
        holdTotal: holdEndFrames,
        movementProgress: 0,
        movementTotal: 0,
        isMovingForward: true
      };
    } else if (frameIndex < forwardFrames + holdEndFrames + backwardFrames) {
      const backwardIndex = frameIndex - forwardFrames - holdEndFrames;
      return {
        activePosition: totalChars - 2 - backwardIndex,
        isHolding: false,
        holdProgress: 0,
        holdTotal: 0,
        movementProgress: backwardIndex,
        movementTotal: backwardFrames,
        isMovingForward: false
      };
    } else {
      return {
        activePosition: 0,
        isHolding: true,
        holdProgress: frameIndex - forwardFrames - holdEndFrames - backwardFrames,
        holdTotal: holdFrames.start ?? 0,
        movementProgress: 0,
        movementTotal: 0,
        isMovingForward: false
      };
    }
  } else if (direction === "backward") {
    return {
      activePosition: totalChars - 1 - frameIndex % totalChars,
      isHolding: false,
      holdProgress: 0,
      holdTotal: 0,
      movementProgress: frameIndex % totalChars,
      movementTotal: totalChars,
      isMovingForward: false
    };
  } else {
    return {
      activePosition: frameIndex % totalChars,
      isHolding: false,
      holdProgress: 0,
      holdTotal: 0,
      movementProgress: frameIndex % totalChars,
      movementTotal: totalChars,
      isMovingForward: true
    };
  }
}
function calculateColorIndex(frameIndex, charIndex, totalChars, options, state) {
  const { trailLength } = options;
  const { activePosition, isHolding, holdProgress, isMovingForward } = state ?? getScannerState(frameIndex, totalChars, options);
  const directionalDistance = isMovingForward ? activePosition - charIndex : charIndex - activePosition;
  if (isHolding) {
    return directionalDistance + holdProgress;
  }
  if (directionalDistance > 0 && directionalDistance < trailLength) {
    return directionalDistance;
  }
  if (directionalDistance === 0) {
    return 0;
  }
  return -1;
}
function createKnightRiderTrail(options) {
  const { colors, defaultColor, enableFading = true, minAlpha = 0 } = options;
  const defaultRgba = defaultColor instanceof RGBA2 ? defaultColor : RGBA2.fromHex(defaultColor || "#000000");
  const baseInactiveAlpha = defaultRgba.a;
  let cachedFrameIndex = -1;
  let cachedState = null;
  return (frameIndex, charIndex, _totalFrames, totalChars) => {
    if (frameIndex !== cachedFrameIndex) {
      cachedFrameIndex = frameIndex;
      cachedState = getScannerState(frameIndex, totalChars, options);
    }
    const state = cachedState;
    const index = calculateColorIndex(frameIndex, charIndex, totalChars, options, state);
    const { isHolding, holdProgress, holdTotal, movementProgress, movementTotal } = state;
    let fadeFactor = 1;
    if (enableFading) {
      if (isHolding && holdTotal > 0) {
        const progress = Math.min(holdProgress / holdTotal, 1);
        fadeFactor = Math.max(minAlpha, 1 - progress * (1 - minAlpha));
      } else if (!isHolding && movementTotal > 0) {
        const progress = Math.min(movementProgress / Math.max(1, movementTotal - 1), 1);
        fadeFactor = minAlpha + progress * (1 - minAlpha);
      }
    }
    defaultRgba.a = baseInactiveAlpha * fadeFactor;
    if (index === -1) {
      return defaultRgba;
    }
    return colors[index] ?? defaultRgba;
  };
}
function deriveTrailColors(brightColor, steps = 6) {
  const baseRgba = brightColor instanceof RGBA2 ? brightColor : RGBA2.fromHex(brightColor);
  const colors = [];
  for (let i = 0; i < steps; i++) {
    let alpha;
    let brightnessFactor;
    if (i === 0) {
      alpha = 1;
      brightnessFactor = 1;
    } else if (i === 1) {
      alpha = 0.9;
      brightnessFactor = 1.15;
    } else {
      alpha = Math.pow(0.65, i - 1);
      brightnessFactor = 1;
    }
    const r = Math.min(1, baseRgba.r * brightnessFactor);
    const g = Math.min(1, baseRgba.g * brightnessFactor);
    const b = Math.min(1, baseRgba.b * brightnessFactor);
    colors.push(RGBA2.fromValues(r, g, b, alpha));
  }
  return colors;
}
function deriveInactiveColor(brightColor, factor = 0.2) {
  const baseRgba = brightColor instanceof RGBA2 ? brightColor : RGBA2.fromHex(brightColor);
  return RGBA2.fromValues(baseRgba.r, baseRgba.g, baseRgba.b, factor);
}
function createFrames(options = {}) {
  const width = options.width ?? 8;
  const style = options.style ?? "diamonds";
  const holdStart = options.holdStart ?? 30;
  const holdEnd = options.holdEnd ?? 9;
  const colors = options.colors ?? (options.color ? deriveTrailColors(options.color, options.trailSteps) : [
    RGBA2.fromHex("#ff0000"),
    // Brightest Red (Center)
    RGBA2.fromHex("#ff5555"),
    // Glare/Bloom
    RGBA2.fromHex("#dd0000"),
    // Trail 1
    RGBA2.fromHex("#aa0000"),
    // Trail 2
    RGBA2.fromHex("#770000"),
    // Trail 3
    RGBA2.fromHex("#440000")
    // Trail 4
  ]);
  options.defaultColor ?? (options.color ? deriveInactiveColor(options.color, options.inactiveFactor) : RGBA2.fromHex("#330000"));
  const trailOptions = {
    colors,
    trailLength: colors.length,
    direction: "bidirectional",
    holdFrames: { start: holdStart, end: holdEnd },
    enableFading: options.enableFading,
    minAlpha: options.minAlpha
  };
  const totalFrames = width + holdEnd + (width - 1) + holdStart;
  const frames = Array.from({ length: totalFrames }, (_, frameIndex) => {
    return Array.from({ length: width }, (_2, charIndex) => {
      const index = calculateColorIndex(frameIndex, charIndex, width, trailOptions);
      if (style === "diamonds") {
        const shapes = ["⬥", "◆", "⬩", "⬪"];
        if (index >= 0 && index < trailOptions.colors.length) {
          return shapes[Math.min(index, shapes.length - 1)];
        }
        return "·";
      }
      const isActive = index >= 0 && index < trailOptions.colors.length;
      return isActive ? "■" : "⬝";
    }).join("");
  });
  return frames;
}
function createColors(options = {}) {
  const holdStart = options.holdStart ?? 30;
  const holdEnd = options.holdEnd ?? 9;
  const colors = options.colors ?? (options.color ? deriveTrailColors(options.color, options.trailSteps) : [
    RGBA2.fromHex("#ff0000"),
    // Brightest Red (Center)
    RGBA2.fromHex("#ff5555"),
    // Glare/Bloom
    RGBA2.fromHex("#dd0000"),
    // Trail 1
    RGBA2.fromHex("#aa0000"),
    // Trail 2
    RGBA2.fromHex("#770000"),
    // Trail 3
    RGBA2.fromHex("#440000")
    // Trail 4
  ]);
  const defaultColor = options.defaultColor ?? (options.color ? deriveInactiveColor(options.color, options.inactiveFactor) : RGBA2.fromHex("#330000"));
  const trailOptions = {
    colors,
    trailLength: colors.length,
    defaultColor,
    direction: "bidirectional",
    holdFrames: { start: holdStart, end: holdEnd },
    enableFading: options.enableFading,
    minAlpha: options.minAlpha
  };
  return createKnightRiderTrail(trailOptions);
}

export { createColors, createFrames, deriveInactiveColor, deriveTrailColors };
