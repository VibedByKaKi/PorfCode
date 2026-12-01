function createComponentTheme(view, surfaces = /* @__PURE__ */ new Map()) {
  return {
    get hue() {
      return view().hue;
    },
    get categorical() {
      return view().categorical;
    },
    get text() {
      return view().text;
    },
    get background() {
      return view().background;
    },
    get border() {
      return view().border;
    },
    get scrollbar() {
      return view().scrollbar;
    },
    get diff() {
      return view().diff;
    },
    get find() {
      return view().find;
    },
    get syntax() {
      return view().syntax;
    },
    get markdown() {
      return view().markdown;
    },
    source: (color) => view().source(color),
    increase: (color, amount = 1) => view().increase(color, amount),
    decrease: (color, amount = 1) => view().decrease(color, amount),
    surface(name) {
      const cached = surfaces.get(name);
      if (cached) return cached;
      const created = createComponentTheme(() => view().surface(name), surfaces);
      surfaces.set(name, created);
      return created;
    }
  };
}

export { createComponentTheme };
