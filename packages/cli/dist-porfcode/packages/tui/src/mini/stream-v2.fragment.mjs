function fragmentRef(messageID, kind, ordinal) {
  return { messageID, partID: `${kind}:${ordinal}` };
}
function createFragmentReconciler() {
  const fragments = /* @__PURE__ */ new Map();
  const key = (fragment) => `${fragment.messageID}\0${fragment.partID}`;
  return {
    clear() {
      fragments.clear();
    },
    key,
    value(fragment) {
      return fragments.get(key(fragment))?.text;
    },
    project(fragment, text, visible) {
      const id = key(fragment);
      const current = fragments.get(id);
      fragments.set(id, {
        text,
        projected: visible ? text : current?.projected
      });
      return { ...fragment, key: id, previous: current?.text ?? "", text };
    },
    delta(fragment, delta) {
      const id = key(fragment);
      const current = fragments.get(id);
      const covered = current?.projected?.indexOf(delta) ?? -1;
      if (current?.projected && covered >= 0) {
        current.projected = current.projected.slice(covered + delta.length);
        return;
      }
      const previous = current?.text ?? "";
      const text = previous + delta;
      fragments.set(id, { text, projected: current?.projected });
      return { ...fragment, key: id, previous, text };
    },
    end(fragment, text) {
      const id = key(fragment);
      const previous = fragments.get(id)?.text ?? "";
      fragments.set(id, { text });
      return { ...fragment, key: id, previous, text };
    },
    restore(fragment, text) {
      const id = key(fragment);
      const current = fragments.get(id);
      if (!current) {
        fragments.set(id, { text, projected: text });
        return { type: "append", suffix: text };
      }
      if (text.startsWith(current.text)) {
        const suffix = text.slice(current.text.length);
        fragments.set(id, { text, projected: text });
        return { type: "append", suffix };
      }
      if (current.text.startsWith(text)) return { type: "covered" };
      return { type: "conflict" };
    }
  };
}

export { createFragmentReconciler, fragmentRef };
