const EMPTY = { before: [], prepend: [], append: [], after: [] };
function emptySlotted() {
  return EMPTY;
}
function contains(ancestor, path) {
  return path.startsWith(ancestor + ".");
}
function resolveSlots(input) {
  const suppressed = [];
  const degraded = [];
  const winners = /* @__PURE__ */ new Map();
  for (const claim of input.claims) {
    if (claim.placement.kind !== "replace") continue;
    if (!validPath(claim.placement.target) || !input.paths.has(claim.placement.target)) {
      suppressed.push({ claim });
      continue;
    }
    const prior = winners.get(claim.placement.target);
    if (prior) suppressed.push({ claim: prior, by: claim });
    winners.set(claim.placement.target, claim);
  }
  const boundaries = /* @__PURE__ */ new Map();
  const containing = (path) => {
    for (const [boundary, winner] of boundaries) if (contains(boundary, path)) return winner;
    return void 0;
  };
  for (const [path, winner] of [...winners].sort((a, b) => depth(a[0]) - depth(b[0]))) {
    const outer = containing(path);
    if (outer) {
      suppressed.push({ claim: winner, by: outer });
      continue;
    }
    boundaries.set(path, winner);
  }
  const buckets = /* @__PURE__ */ new Map();
  const bucket = (path) => {
    const existing = buckets.get(path);
    if (existing) return existing;
    const fresh = { before: [], prepend: [], append: [], after: [] };
    buckets.set(path, fresh);
    return fresh;
  };
  for (const claim of input.claims) {
    const kind = claim.placement.kind;
    if (kind === "replace") continue;
    const target = claim.placement.target;
    if (!validPath(target)) {
      suppressed.push({ claim });
      continue;
    }
    const inside = kind === "prepend" || kind === "append" ? boundaries.get(target) : void 0;
    const outer = inside ?? containing(target);
    if (outer) {
      suppressed.push({ claim, by: outer });
      continue;
    }
    if (input.paths.has(target)) {
      bucket(target)[kind].push(claim);
      continue;
    }
    const ancestor = survivingAncestor(target, input.paths);
    if (ancestor === void 0) {
      suppressed.push({ claim });
      continue;
    }
    degraded.push({ claim, to: ancestor });
    bucket(ancestor).append.push(claim);
  }
  const slotted = /* @__PURE__ */ new Map();
  for (const [path, lists] of buckets) slotted.set(path, lists);
  for (const [path, winner] of boundaries) slotted.set(path, { ...buckets.get(path) ?? EMPTY, replace: winner });
  return { slotted, suppressed, degraded };
}
function depth(path) {
  return path.split(".").length;
}
function validPath(path) {
  return path.length > 0 && !path.startsWith(".") && !path.endsWith(".") && !path.includes("..");
}
function survivingAncestor(path, paths) {
  for (let index = path.lastIndexOf("."); index > 0; index = path.lastIndexOf(".", index - 1)) {
    const ancestor = path.slice(0, index);
    if (paths.has(ancestor)) return ancestor;
  }
  return void 0;
}

export { contains, emptySlotted, resolveSlots };
