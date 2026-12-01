import { createElement, spread, mergeProps as mergeProps3, extend } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { splitProps } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { MaskedTextRenderable } from './masked-text.mjs';
import { coast, intensityAt } from './tab-pulse.mjs';
import { RGBA2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

const DURATION = 1200;
class ShimmerTextRenderable extends MaskedTextRenderable {
  _shimmer = RGBA2.defaultForeground();
  elapsed = 0;
  constructor(ctx, options) {
    super(ctx, options);
    this.matrix[3] = this._shimmer.r;
    this.matrix[7] = this._shimmer.g;
    this.matrix[11] = this._shimmer.b;
    this.matrix[15] = 1;
    if (options.shimmer) this.shimmer = options.shimmer;
    this.animationFps = 60;
  }
  set shimmer(value) {
    if (value.equals(this._shimmer)) return;
    this._shimmer = value;
    this.matrix[3] = value.r;
    this.matrix[7] = value.g;
    this.matrix[11] = value.b;
    this.requestRender();
  }
  onAnimationTick(deltaTime) {
    this.elapsed = (this.elapsed + deltaTime) % DURATION;
    this.requestRender();
  }
  renderSelf(buffer) {
    if (!this.visible || this.isDestroyed || !Number.isFinite(this.width) || this.width <= 0 || this.height <= 0) return;
    this.renderMasked(buffer, 0, (end) => {
      const front = -4 + coast(this.elapsed / DURATION) * (end + 22);
      return (column) => intensityAt(column, front, 4, 18);
    });
  }
}
extend({
  shimmer_text: ShimmerTextRenderable
});
function ShimmerText(props) {
  const [local, text] = splitProps(props, ["shimmer"]);
  return (() => {
    var _el$ = createElement("shimmer_text");
    spread(_el$, mergeProps3(text, {
      get shimmer() {
        return local.shimmer;
      }
    }), false);
    return _el$;
  })();
}

export { ShimmerText };
