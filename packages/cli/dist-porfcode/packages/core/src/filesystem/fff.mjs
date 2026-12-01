function bind(backend, unavailable = "fff unavailable") {
  return {
    available: () => backend?.isAvailable() ?? false,
    create: (options) => backend?.create(options) ?? {
      ok: false,
      error: unavailable
    }
  };
}

export { bind };
