import * as SimulationActions from "./actions.mjs";
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { createMockMouse, createMockKeys, KeyCodes } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/testing.mjs';
import { Frontend } from '../../../protocol/src/simulation.mjs';
import '../../../protocol/src/simulation/terminal.mjs';
import '../../../protocol/src/simulation/image.mjs';
import { setupFor, recordResize, recordPointer } from './renderer.mjs';
import { SimulationSemantics } from './semantics.mjs';
import { ImageRenderable2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';
import { fn, tryPromise, fail } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { encode } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/encoding/Base64.mjs';
import { decodeUnknownSync } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const decoder = new TextDecoder();
function isKeyCode(key) {
  return Object.hasOwn(KeyCodes, key);
}
function keyInput(key) {
  const named = key.toUpperCase();
  return isKeyCode(named) ? named : key;
}
function children(renderable) {
  return renderable.getChildren().filter((child) => "num" in child);
}
function all(renderable) {
  return [renderable, ...children(renderable).flatMap(all)];
}
function mouseListeners(renderable) {
  const general = Reflect.get(renderable, "_mouseListener");
  const specific = Reflect.get(renderable, "_mouseListeners");
  return Boolean(general) || specific && typeof specific === "object" && Object.keys(specific).length > 0;
}
function hit(renderer, renderable) {
  if (renderable.width <= 0 || renderable.height <= 0) return false;
  const x = Math.floor(renderable.screenX + renderable.width / 2);
  const y = Math.floor(renderable.screenY + renderable.height / 2);
  const target = renderer.hitTest(x, y);
  return all(renderable).some((item) => item.num === target);
}
function createHarness(renderer) {
  const setup = setupFor(renderer);
  return {
    renderer,
    mockInput: setup?.mockInput ?? createMockKeys(renderer),
    mockMouse: setup?.mockMouse ?? createMockMouse(renderer),
    resize: setup?.resize ?? ((cols, rows) => renderer.resize(cols, rows)),
    renderOnce: setup?.renderOnce ?? (async () => {
      renderer.requestRender();
      await renderer.idle();
    }),
    // captureCharFrame follows the test renderer's output sink. Recording
    // redirects that sink to the timeline, so read the live render buffer
    // instead; it is also the source used by screenshots.
    // oxlint-disable-next-line no-restricted-globals -- OpenTUI does not expose the live render buffer publicly.
    screen: () => decoder.decode(Reflect.get(renderer, "currentRenderBuffer").getRealCharBytes())
  };
}
function elements(renderer) {
  return all(renderer.root).filter((renderable) => renderable.visible && !renderable.isDestroyed).map((renderable) => {
    const clickable = mouseListeners(renderable) && hit(renderer, renderable);
    return {
      id: renderable.id,
      num: renderable.num,
      x: renderable.screenX,
      y: renderable.screenY,
      width: renderable.width,
      height: renderable.height,
      focusable: renderable.focusable,
      focused: renderable.focused,
      clickable,
      editor: renderer.currentFocusedEditor === renderable
    };
  }).filter((element) => element.focusable || element.clickable || element.editor);
}
function state(harness) {
  const renderable = harness.renderer.currentFocusedRenderable?.num;
  return {
    focused: {
      ...renderable === void 0 ? {} : { renderable },
      editor: Boolean(harness.renderer.currentFocusedEditor)
    },
    elements: elements(harness.renderer)
  };
}
function snapshot(harness) {
  const ids = /* @__PURE__ */ new Set();
  const visit = (renderable, parent) => {
    if (!renderable.visible || renderable.isDestroyed) return [];
    const definition = SimulationSemantics.read(renderable)?.();
    if (definition && ids.has(renderable.id)) throw new Error(`duplicate semantic UI id: ${renderable.id}`);
    if (definition) ids.add(renderable.id);
    const node = definition ? [{ id: renderable.id, ...definition, ...parent === void 0 ? {} : { parent }, element: renderable.num }] : [];
    const ancestor = definition ? renderable.id : parent;
    return [...node, ...children(renderable).flatMap((child) => visit(child, ancestor))];
  };
  return decodeUnknownSync(Frontend.SemanticSnapshot)({
    format: "opencode-ui-snapshot-v1",
    nodes: visit(harness.renderer.root)
  });
}
function matches(harness, text) {
  return harness.screen().includes(text);
}
const capture = fn("SimulationActions.capture")(function* (harness) {
  yield* tryPromise(() => harness.renderOnce());
  const buffer = harness.renderer.currentRenderBuffer;
  return {
    cols: buffer.width,
    rows: buffer.height,
    cursor: [0, 0],
    lines: buffer.getSpanLines().map((line) => ({
      spans: line.spans.map((span) => ({
        text: span.text,
        fg: span.fg.toInts(),
        bg: span.bg.toInts(),
        attributes: span.attributes,
        width: span.width
      }))
    })),
    images: captureImages(harness.renderer)
  };
});
function captureImages(renderer) {
  return all(renderer.root).flatMap((renderable) => {
    if (!(renderable instanceof ImageRenderable2) || !renderable.visible || renderable.isDestroyed || !renderable.image)
      return [];
    const fitted = renderable.fit === "cover" ? { width: renderable.width, height: renderable.height } : renderable.getFittedSize(renderable.width, renderable.height);
    if (fitted.width <= 0 || fitted.height <= 0) return [];
    const x = renderable.screenX + Math.floor((renderable.width - fitted.width) / 2);
    const y = renderable.screenY + Math.floor((renderable.height - fitted.height) / 2);
    let source = renderable.image;
    let extracted;
    if (renderable.fit === "cover") {
      const targetAspect = renderable.width / (renderable.height * renderable.cellAspectRatio);
      const sourceAspect = source.width / source.height;
      const width = sourceAspect > targetAspect ? Math.max(1, Math.round(source.height * targetAspect)) : source.width;
      const height = sourceAspect > targetAspect ? source.height : Math.max(1, Math.round(source.width / targetAspect));
      extracted = source.extract({
        left: Math.floor((source.width - width) / 2),
        top: Math.floor((source.height - height) / 2),
        width,
        height
      });
      source = extracted;
    }
    try {
      const raw = source.raw("rgba8");
      const rgba = new Uint8Array(raw.width * raw.height * 4);
      for (let row = 0; row < raw.height; row++)
        rgba.set(raw.data.subarray(row * raw.stride, row * raw.stride + raw.width * 4), row * raw.width * 4);
      return [{
        x,
        y,
        width: fitted.width,
        height: fitted.height,
        pixelWidth: raw.width,
        pixelHeight: raw.height,
        rgba: encode(rgba)
      }];
    } finally {
      extracted?.dispose();
    }
  });
}
const execute = fn("SimulationActions.execute")(function* (harness, action) {
  switch (action.type) {
    case "ui.type":
      yield* tryPromise(() => harness.mockInput.typeText(action.text));
      break;
    case "ui.press":
      harness.mockInput.pressKey(keyInput(action.key), action.modifiers);
      break;
    case "ui.enter":
      harness.mockInput.pressEnter();
      break;
    case "ui.arrow":
      harness.mockInput.pressArrow(action.direction);
      break;
    case "ui.focus":
      all(harness.renderer.root).find((item) => item.num === action.target)?.focus();
      break;
    case "ui.mouse": {
      const params = action.params;
      if (params.x >= harness.renderer.width || params.y >= harness.renderer.height)
        return yield* fail(new Error("mouse position must be within the terminal viewport"));
      const options = { modifiers: params.modifiers };
      recordPointer(harness.renderer, params.action, params.x, params.y);
      switch (params.action) {
        case "move":
          yield* tryPromise(() => harness.mockMouse.moveTo(params.x, params.y, options));
          break;
        case "down":
          yield* tryPromise(
            () => harness.mockMouse.pressDown(params.x, params.y, mouseButton(params.button), options)
          );
          break;
        case "up":
          yield* tryPromise(
            () => harness.mockMouse.release(params.x, params.y, mouseButton(params.button), options)
          );
          break;
        case "scroll":
          yield* tryPromise(() => harness.mockMouse.scroll(params.x, params.y, params.direction, options));
          break;
      }
      break;
    }
    case "ui.click": {
      const target = all(harness.renderer.root).find((item) => item.num === action.target);
      if (!target || !target.visible || target.isDestroyed)
        return yield* fail(new Error(`click target is stale or unavailable: ${action.target}`));
      if (action.semantic) {
        const current = snapshot(harness).nodes.find((node) => node.element === action.target);
        if (current?.id !== action.semantic.id || current.instance !== action.semantic.instance || current.element !== action.semantic.element)
          return yield* fail(new Error(`semantic click target is stale or unavailable: ${action.semantic.id}`));
      }
      if (!Number.isFinite(action.x) || action.x < 0 || action.x >= target.width || !Number.isFinite(action.y) || action.y < 0 || action.y >= target.height)
        return yield* fail(new Error("click position must be within the target element"));
      recordPointer(harness.renderer, "click", target.screenX + action.x, target.screenY + action.y);
      yield* tryPromise(() => harness.mockMouse.click(target.screenX + action.x, target.screenY + action.y));
      break;
    }
    case "ui.resize":
      if (!Number.isSafeInteger(action.cols) || action.cols <= 0 || !Number.isSafeInteger(action.rows) || action.rows <= 0) {
        return yield* fail(new Error("resize cols and rows must be positive integers"));
      }
      harness.resize(action.cols, action.rows);
      recordResize(harness.renderer, action.cols, action.rows);
      break;
  }
  yield* tryPromise(() => harness.renderOnce());
  return state(harness);
});
function mouseButton(button = "left") {
  return { left: 0, middle: 1, right: 2 }[button];
}

export { capture, createHarness, elements, execute, matches, snapshot, state };
