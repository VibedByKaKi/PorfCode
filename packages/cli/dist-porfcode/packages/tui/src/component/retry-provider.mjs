import { createElement, use, extend } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { onCleanup, createEffect } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { smootherstep } from './tab-pulse.mjs';
import { stringWidth } from '../util/string-width.node.mjs';
import { webSearchProviderName } from '../util/tool-display.mjs';
import { TextNodeRenderable2, CliRenderer2, RootTextNodeRenderable2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';
import { RGBA2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

const FADE = 80;
const RESIZE = 60;
const DURATION = FADE * 2 + RESIZE;
class RetryProviderRenderable extends TextNodeRenderable2 {
  ctx;
  current;
  enabledValue;
  painted = false;
  disposed = false;
  elapsed;
  stopTick;
  source = "";
  target = "";
  displayed = "";
  opacity = 1;
  fromOpacity = 1;
  constructor(ctx, options) {
    super(options);
    if (!(ctx instanceof CliRenderer2)) throw new Error("RetryProvider requires a renderer frame clock");
    this.ctx = ctx;
    this.enabledValue = options.enabled ?? true;
    if (options.value) this.value = options.value;
  }
  markPainted = () => {
    if (!this.onScreen()) return;
    this.painted = true;
    this.ctx.off("frame", this.markPainted);
  };
  onScreen() {
    let node = this;
    while (node && !(node instanceof RootTextNodeRenderable2)) {
      if (!node.visible) return false;
      node = node.parent;
    }
    if (!node) return false;
    const text = node.textParent;
    if (text.width <= 0 || text.height <= 0 || text.screenX < 0 || text.screenY < 0 || text.screenX + text.width > this.ctx.width || text.screenY + text.height > this.ctx.height) return false;
    for (let parent = text; parent; parent = parent.parent) {
      if (!parent.visible) return false;
      if (parent.overflow === "visible") continue;
      if (text.screenX < parent.screenX || text.screenY < parent.screenY || text.screenX + text.width > parent.screenX + parent.width || text.screenY + text.height > parent.screenY + parent.height) return false;
    }
    return true;
  }
  set value(value) {
    if (this.disposed) return;
    const previous = this.current;
    this.current = value;
    if (!value.running) this.ctx.off("frame", this.markPainted);
    if (previous?.id === value.id && previous.provider === value.provider) return;
    this.target = webSearchProviderName(value.provider);
    const retry = this.enabledValue && this.painted && previous?.id === value.id && previous.running && value.running && this.onScreen();
    if (!retry) {
      this.finish();
      this.painted = false;
      this.ctx.off("frame", this.markPainted);
      if (value.running) this.ctx.on("frame", this.markPainted);
      return;
    }
    if (this.elapsed !== void 0 && this.elapsed < FADE) return;
    this.source = this.displayed;
    this.fromOpacity = this.opacity;
    this.elapsed = 0;
    this.stopTick ??= this.ctx.onAnimationTick(60, this.tick);
  }
  set enabled(value) {
    if (value === this.enabledValue) return;
    this.enabledValue = value;
    if (!value) this.finish();
  }
  tick = (delta) => {
    if (this.elapsed === void 0) return;
    if (!this.onScreen()) {
      this.finish();
      this.painted = false;
      if (this.current?.running) this.ctx.on("frame", this.markPainted);
      return;
    }
    this.elapsed += delta;
    if (this.elapsed >= DURATION) return this.finish();
    if (this.elapsed < FADE) {
      return this.show(this.source, this.fromOpacity * (1 - smootherstep(this.elapsed / FADE)));
    }
    if (this.elapsed < FADE + RESIZE) {
      const from = stringWidth(this.source);
      const to = stringWidth(this.target);
      return this.show(" ".repeat(Math.round(from + (to - from) * smootherstep((this.elapsed - FADE) / RESIZE))), 0);
    }
    this.show(this.target, smootherstep((this.elapsed - FADE - RESIZE) / FADE));
  };
  show(text, opacity) {
    if (text === this.displayed && opacity === this.opacity) return;
    this.displayed = text;
    this.opacity = opacity;
    this.children = [text];
  }
  stop() {
    this.stopTick?.();
    this.stopTick = void 0;
    this.elapsed = void 0;
  }
  finish() {
    this.stop();
    this.show(this.target, 1);
  }
  mergeStyles(parentStyle) {
    const style = super.mergeStyles(parentStyle);
    if (this.opacity === 1) return style;
    const fg = RGBA2.clone(style.fg ?? RGBA2.defaultForeground());
    fg.a *= this.opacity;
    return {
      ...style,
      fg
    };
  }
  destroy() {
    if (this.disposed) return;
    this.disposed = true;
    this.ctx.off("frame", this.markPainted);
    this.stop();
    super.destroy();
  }
  destroyRecursively() {
    this.destroy();
  }
}
extend({
  retry_provider: RetryProviderRenderable
});
function RetryProvider(props) {
  return (() => {
    var _el$ = createElement("retry_provider");
    use((node) => {
      onCleanup(() => node.destroy());
      createEffect(() => {
        node.enabled = props.enabled;
        node.value = props.value;
      });
    }, _el$);
    return _el$;
  })();
}

export { RetryProvider, RetryProviderRenderable };
