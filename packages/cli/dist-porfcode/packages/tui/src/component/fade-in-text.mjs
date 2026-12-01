import { createElement, spread, mergeProps as mergeProps3, memo as memo2, extend } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { splitProps } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useConfig } from '../config/index.mjs';
import { MaskedTextRenderable } from './masked-text.mjs';
import { coast, smootherstep, clamp } from './tab-pulse.mjs';
import { RGBA2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

const DURATION = 200;
const FEATHER = 8;
class FadeInTextRenderable extends MaskedTextRenderable {
  _backdrop = RGBA2.defaultBackground();
  _enabled = true;
  _sweepOffset = 0;
  _sweepWidth;
  elapsed = 0;
  constructor(ctx, options) {
    super(ctx, options);
    this.matrix[15] = 1;
    this.updateBackdrop();
    if (options.backdrop) this.backdrop = options.backdrop;
    if (options.enabled === false) this.enabled = false;
    this.restart();
  }
  // The app's frame rate, on the shared clock, only while the sweep runs and the text is drawn.
  restart() {
    this.animationFps = this._enabled && this.elapsed < DURATION ? 60 : void 0;
  }
  set backdrop(value) {
    if (value.equals(this._backdrop)) return;
    this._backdrop = value;
    this.updateBackdrop();
    this.requestRender();
  }
  set enabled(value) {
    if (value === this._enabled) return;
    this._enabled = value;
    this.restart();
    this.requestRender();
  }
  set sweepOffset(value) {
    this._sweepOffset = value ?? 0;
    this.requestRender();
  }
  set sweepWidth(value) {
    this._sweepWidth = value;
    this.requestRender();
  }
  updateBackdrop() {
    this.matrix[3] = this._backdrop.r;
    this.matrix[7] = this._backdrop.g;
    this.matrix[11] = this._backdrop.b;
  }
  onAnimationTick(deltaTime) {
    this.elapsed = Math.min(DURATION, this.elapsed + deltaTime);
    this.restart();
    this.requestRender();
  }
  renderSelf(buffer) {
    if (!this._enabled || this.elapsed >= DURATION) return super.renderSelf(buffer);
    if (!this.visible || this.isDestroyed || !Number.isFinite(this.width) || this.width <= 0 || this.height <= 0) return;
    this.renderMasked(buffer, 1, (end) => {
      const progress = this.elapsed / DURATION;
      const front = -FEATHER + coast(progress) * ((this._sweepWidth ?? end) + FEATHER * 2);
      return (column) => 1 - smootherstep(clamp((front - (this._sweepOffset + column)) / FEATHER));
    });
  }
}
extend({
  fade_in_text: FadeInTextRenderable
});
function FadeInText(props) {
  const config = useConfig().data;
  const [local, text] = splitProps(props, ["animate", "backdrop", "sweepOffset", "sweepWidth"]);
  return (() => {
    var _el$ = createElement("fade_in_text");
    spread(_el$, mergeProps3(text, {
      get backdrop() {
        return local.backdrop;
      },
      get enabled() {
        return memo2(() => !!(local.animate ?? true))() && (config.animations ?? true);
      },
      get sweepOffset() {
        return local.sweepOffset;
      },
      get sweepWidth() {
        return local.sweepWidth;
      }
    }), false);
    return _el$;
  })();
}

export { FadeInText };
