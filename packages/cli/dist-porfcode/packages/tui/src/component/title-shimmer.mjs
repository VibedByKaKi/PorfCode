import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { extend } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { coast, smootherstep, intensityAt } from './tab-pulse.mjs';
import { RGBA2, TargetChannel2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';
import { TextRenderable2, OptimizedBuffer2, BoxRenderable2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';

const SHIMMER_DURATION = 1200;
const SHIMMER_FADE = 240;
const ARRIVAL_DURATION = 450;
const WIPE_FEATHER = 4;
const TRANSPARENT = RGBA2.fromValues(0, 0, 0, 0);
const CONTINUATION = 3221225472 | 0;
class TitleShimmerRenderable extends TextRenderable2 {
  _rename;
  _enabled;
  _backdrop;
  pendingTitle;
  elapsed = 0;
  blend = 0;
  arrival;
  scratch;
  previous;
  mask = new Float32Array(0);
  matrix = new Float32Array(16);
  constructor(ctx, options) {
    super(ctx, options);
    this._rename = options.rename;
    this.pendingTitle = options.rename?.title;
    this._enabled = options.enabled ?? true;
    this._backdrop = options.backdrop ?? RGBA2.defaultBackground();
    this.matrix[15] = 1;
    this.updateBackdrop();
    this.changed();
  }
  get animating() {
    return this._enabled && (this.shimmering || this.arrival !== void 0 || this.blend > 0);
  }
  get shimmering() {
    return this._rename?.pending && this._rename.title === this.pendingTitle;
  }
  set rename(value) {
    if (value?.title === this._rename?.title && value?.pending === this._rename?.pending) return;
    if (value?.pending && !this._rename?.pending) {
      if (this.pendingTitle !== value.title) this.blend = 0;
      this.pendingTitle = value.title;
      if (this.blend === 0) this.elapsed = 0;
      this.arrival = void 0;
      this.previous?.destroy();
      this.previous = void 0;
    }
    if (value?.title !== this._rename?.title) {
      this.arrival = value && this._rename?.pending && this._enabled && this.previous ? 0 : void 0;
      if (this.arrival === void 0) this.blend = 0;
    }
    this._rename = value;
    this.changed();
  }
  set enabled(value) {
    if (value === this._enabled) return;
    this._enabled = value;
    if (!value) {
      this.arrival = void 0;
      this.blend = 0;
    }
    this.changed();
  }
  set backdrop(value) {
    if (value.equals(this._backdrop)) return;
    this._backdrop = value;
    this.updateBackdrop();
    this.requestRender();
  }
  updateBackdrop() {
    this.matrix[3] = this._backdrop.r;
    this.matrix[7] = this._backdrop.g;
    this.matrix[11] = this._backdrop.b;
  }
  // The app's frame rate, on the shared clock, only while animating and drawn. The clock's first tick measures
  // from the subscription, so a fade never inherits time spent idle before it started.
  changed() {
    this.animationFps = this.animating ? 60 : void 0;
    if (!this.animating) {
      this.previous?.destroy();
      this.previous = void 0;
    }
    this.requestRender();
  }
  onAnimationTick(delta) {
    this.elapsed = (this.elapsed + delta) % SHIMMER_DURATION;
    if (this.arrival !== void 0) {
      this.arrival += delta;
      if (this.arrival >= ARRIVAL_DURATION) {
        this.arrival = void 0;
        this.blend = 0;
      }
    }
    this.blend = Math.max(0, Math.min(1, this.blend + (this.shimmering || this.arrival !== void 0 ? delta : -delta) / SHIMMER_FADE));
    this.changed();
  }
  renderSelf(buffer) {
    if (!this.visible || this.isDestroyed || !Number.isFinite(this.width) || this.width <= 0 || this.height <= 0) return;
    if (!this.animating) return super.renderSelf(buffer);
    if (!this.scratch) this.scratch = OptimizedBuffer2.create(this.width, this.height, this._ctx.widthMethod, {
      owner: this._ctx.nativeScene,
      respectAlpha: true
    });
    if (this.scratch.width !== this.width || this.scratch.height !== this.height) this.scratch.resize(this.width, this.height);
    this.scratch.clear(TRANSPARENT);
    const clip = {
      left: Math.max(0, -this.screenX),
      top: Math.max(0, -this.screenY),
      right: Math.min(this.width, buffer.width - this.screenX),
      bottom: Math.min(this.height, buffer.height - this.screenY)
    };
    for (let parent = this.parent; parent; parent = parent.parent) {
      if (parent.overflow === "visible" || parent.width <= 0 || parent.height <= 0) continue;
      const border = parent instanceof BoxRenderable2 ? parent.border : false;
      const left = Number(border === true || Array.isArray(border) && border.includes("left"));
      const top = Number(border === true || Array.isArray(border) && border.includes("top"));
      clip.left = Math.max(clip.left, parent.screenX - this.screenX + left);
      clip.top = Math.max(clip.top, parent.screenY - this.screenY + top);
      clip.right = Math.min(clip.right, parent.screenX - this.screenX + parent.width - Number(border === true || Array.isArray(border) && border.includes("right")));
      clip.bottom = Math.min(clip.bottom, parent.screenY - this.screenY + parent.height - Number(border === true || Array.isArray(border) && border.includes("bottom")));
    }
    this.scratch.pushScissorRect(clip.left, clip.top, Math.max(0, clip.right - clip.left), Math.max(0, clip.bottom - clip.top));
    this.drawToBuffer(this.scratch, 0, 0);
    const scratch = this.scratch;
    scratch.withBuffers((cells) => {
      const characters = cells.char;
      let end = 0;
      for (let row = 0; row < this.height; row++) {
        let column = this.width;
        while (column > 0 && (characters[row * this.width + column - 1] === 32 || characters[row * this.width + column - 1] === 0)) column--;
        end = Math.max(end, column);
      }
      const wipeFront = this.arrival !== void 0 && this.previous ? -WIPE_FEATHER + coast(this.arrival / ARRIVAL_DURATION) * (Math.max(end, this.previous.width) + WIPE_FEATHER * 2) : void 0;
      const cut = Math.max(0, Math.min(this.width, Math.round(wipeFront ?? 0)));
      if (wipeFront !== void 0 && this.previous) {
        scratch.clear(TRANSPARENT);
        scratch.pushScissorRect(0, 0, cut, this.height);
        this.drawToBuffer(scratch, 0, 0);
        scratch.popScissorRect();
        const previous = this.previous;
        previous.withBuffers((cells2) => {
          for (let row = 0; row < Math.min(this.height, previous.height); row++) {
            let left = Math.max(cut, clip.left);
            let right = Math.min(previous.width, clip.right);
            const offset = row * previous.width;
            while (left < right && (cells2.char[offset + left] & CONTINUATION) === CONTINUATION) left++;
            while (right > left && right < previous.width && (cells2.char[offset + right] & CONTINUATION) === CONTINUATION) right--;
            if (right > left) scratch.drawFrameBuffer(left, row, previous, left, row, right - left, 1);
          }
        });
      }
      scratch.clearScissorRects();
      if (this.mask.length !== this.width * this.height * 3) this.mask = new Float32Array(this.width * this.height * 3);
      if (wipeFront === void 0) {
        if (!this.previous) this.previous = OptimizedBuffer2.create(Math.max(1, end), this.height, this._ctx.widthMethod, {
          owner: this._ctx.nativeScene,
          respectAlpha: true
        });
        if (this.previous.width !== Math.max(1, end) || this.previous.height !== this.height) this.previous.resize(Math.max(1, end), this.height);
        this.previous.clear(TRANSPARENT);
        this.previous.drawFrameBuffer(0, 0, scratch);
      }
      const front = -4 + coast(this.elapsed / SHIMMER_DURATION) * ((this.previous?.width ?? end) + 4 + 18);
      const level = smootherstep(this.blend);
      let strength = 0;
      for (let cell = 0; cell < characters.length; cell++) {
        const column = cell % this.width;
        if ((characters[cell] & CONTINUATION) !== CONTINUATION) {
          const old = wipeFront === void 0 || column >= cut;
          let visibility = old ? 1 - 0.6 * level * (1 - intensityAt(column, front, 4, 18)) : 1;
          if (wipeFront !== void 0) {
            let width = 1;
            while (column + width < this.width && (characters[cell + width] & CONTINUATION) === CONTINUATION) width++;
            const distance = old ? column - wipeFront : wipeFront - (column + width);
            visibility *= smootherstep(Math.max(0, Math.min(1, distance / WIPE_FEATHER)));
          }
          strength = 1 - visibility;
        }
        this.mask[cell * 3] = column;
        this.mask[cell * 3 + 1] = Math.floor(cell / this.width);
        this.mask[cell * 3 + 2] = strength;
      }
      scratch.colorMatrix(this.matrix, this.mask, 1, TargetChannel2.FG);
      buffer.drawFrameBuffer(this.screenX, this.screenY, scratch);
    });
  }
  destroySelf() {
    this.previous?.destroy();
    this.previous = void 0;
    this.scratch?.destroy();
    this.scratch = void 0;
    super.destroySelf();
  }
}
extend({
  title_shimmer: TitleShimmerRenderable
});

export { TitleShimmerRenderable };
