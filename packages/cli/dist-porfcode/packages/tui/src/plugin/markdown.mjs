import { createMarkdownCodeBlockRenderer } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { a as c } from '../../../../node_modules/.bun/remeda@2.26.0/node_modules/remeda/dist/chunk-OLNQBNAJ.mjs';
import { createMemo } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';

function createMarkdownRenderer(sources) {
  const renderers = createMemo(
    () => Object.fromEntries(sources().flatMap((source) => Object.entries(source))),
    void 0,
    { equals: c }
  );
  return createMemo(
    () => Object.keys(renderers()).length === 0 ? void 0 : createMarkdownCodeBlockRenderer(renderers())
  );
}

export { createMarkdownRenderer };
