import { createEffect, untrack } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';

function createSessionRetention(input) {
  let previous;
  let recent = [];
  let evicted = /* @__PURE__ */ new Map();
  createEffect(() => {
    const viewed = input.current();
    const current = viewed === void 0 ? void 0 : input.session.root(viewed);
    const keep = new Set(input.keep().map((id) => input.session.root(id)));
    recent = [
      .../* @__PURE__ */ new Set([
        ...viewed !== previous && current !== void 0 ? [current] : [],
        ...recent.map((id) => input.session.root(id))
      ])
    ];
    previous = viewed;
    const retained = /* @__PURE__ */ new Set([...keep, ...recent.filter((id) => !keep.has(id)).slice(0, input.limit)]);
    if (current !== void 0) retained.add(current);
    recent = recent.filter((id) => retained.has(id));
    const count = (id) => untrack(() => input.session.message?.list(id).length ?? 0);
    const excluded = new Map(
      input.session.list().flatMap((session) => {
        const root = input.session.root(session.id);
        return retained.has(root) ? [] : [[session.id, root]];
      })
    );
    const roots = new Set(
      [...excluded].filter(([id, root]) => evicted.get(id) !== `${root}:${count(id)}`).map(([, root]) => root)
    );
    untrack(() => roots.forEach((root) => input.session.evict(root)));
    evicted = new Map([...excluded].map(([id, root]) => [id, `${root}:${count(id)}`]));
  });
}

export { createSessionRetention };
