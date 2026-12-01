import { updateContext } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { omit } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { ParentSpan } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Tracer.mjs';

const withoutParentSpan = (effect) => effect.pipe(
  updateContext(
    (context) => omit(ParentSpan)(context)
  )
);

export { withoutParentSpan };
