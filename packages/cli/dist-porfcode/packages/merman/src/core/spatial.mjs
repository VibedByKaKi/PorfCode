import { orthogonalPathPoints } from './geometry.mjs';

function normalizedSpan(y, fromX, toX) {
  return { y, fromX: Math.min(fromX, toX), toX: Math.max(fromX, toX) };
}
function assertFiniteInteger(value, name) {
  if (!Number.isFinite(value) || !Number.isInteger(value)) throw new RangeError(`${name} must be a finite integer`);
}
function spatialRectSpans(bounds) {
  assertFiniteInteger(bounds.left, "bounds.left");
  assertFiniteInteger(bounds.top, "bounds.top");
  assertFiniteInteger(bounds.width, "bounds.width");
  assertFiniteInteger(bounds.height, "bounds.height");
  if (bounds.width <= 0 || bounds.height <= 0) throw new RangeError("Spatial bounds must have positive dimensions");
  return Array.from(
    { length: bounds.height },
    (_, offset) => normalizedSpan(bounds.top + offset, bounds.left, bounds.left + bounds.width - 1)
  );
}
function spatialPathSpans(points) {
  for (const [index, point] of points.entries()) {
    assertFiniteInteger(point.x, `points[${index}].x`);
    assertFiniteInteger(point.y, `points[${index}].y`);
    if (index > 0 && point.x !== points[index - 1].x && point.y !== points[index - 1].y) {
      throw new RangeError("Spatial paths must be orthogonal");
    }
  }
  const cells = /* @__PURE__ */ new Map();
  const add = (point) => {
    const row = cells.get(point.y) ?? /* @__PURE__ */ new Set();
    row.add(point.x);
    cells.set(point.y, row);
  };
  if (points.length === 1) add(points[0]);
  for (const point of orthogonalPathPoints(points)) add(point);
  return [...cells.entries()].sort(([left], [right]) => left - right).flatMap(([y, xs]) => {
    const sorted = [...xs].sort((left, right) => left - right);
    const [first, ...rest] = sorted;
    if (first === void 0) return [];
    const spans = [];
    let start = first;
    let end = first;
    for (const x of rest) {
      if (x === end + 1) {
        end = x;
        continue;
      }
      spans.push(normalizedSpan(y, start, end));
      start = x;
      end = x;
    }
    spans.push(normalizedSpan(y, start, end));
    return spans;
  });
}
function spatialRectClaim(id, owner, role, bounds) {
  return { id, owner, role, spans: spatialRectSpans(bounds) };
}
function spatialPathClaim(id, owner, role, points) {
  return { id, owner, role, spans: spatialPathSpans(points) };
}
function compareClaims(left, right) {
  return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
}
function sameClaim(left, right) {
  return left.id === right.id && left.owner === right.owner && left.role === right.role && left.spans.length === right.spans.length && left.spans.every(
    (span, index) => span.y === right.spans[index].y && span.fromX === right.spans[index].fromX && span.toX === right.spans[index].toX
  );
}
function pointIsContact(point, existing, contacts) {
  return contacts.some(
    (contact) => contact.owner === existing.owner && contact.points.some((candidate) => candidate.x === point.x && candidate.y === point.y)
  );
}
function rolesMayOverlap(moving, existing) {
  if (moving.owner === existing.owner) return true;
  return moving.role === "route" && existing.role === "route";
}
function normalizeClearance(clearance) {
  const x = typeof clearance === "number" ? clearance : clearance?.x ?? 0;
  const y = typeof clearance === "number" ? clearance : clearance?.y ?? 0;
  assertFiniteInteger(x, "clearance.x");
  assertFiniteInteger(y, "clearance.y");
  if (x < 0 || y < 0) throw new RangeError("Spatial clearance cannot be negative");
  return { x, y };
}
function inflateSpan(span, clearance) {
  return { y: span.y, fromX: span.fromX - clearance.x, toX: span.toX + clearance.x };
}
class SpatialIndex {
  static empty() {
    return new SpatialIndex([]);
  }
  claims;
  constructor(claims) {
    this.claims = Object.freeze(
      claims.map(
        (claim) => Object.freeze({
          ...claim,
          spans: Object.freeze(
            [...claim.spans].map((span) => Object.freeze({ ...span })).sort((left, right) => left.y - right.y || left.fromX - right.fromX || left.toX - right.toX)
          )
        })
      )
    );
  }
  add(...claims) {
    return this.overlay(new SpatialIndex(claims));
  }
  overlay(other) {
    const claims = new Map(this.claims.map((claim) => [claim.id, claim]));
    for (const claim of other.claims) {
      const existing = claims.get(claim.id);
      if (existing && !sameClaim(existing, claim)) throw new Error(`Conflicting spatial claim id: ${claim.id}`);
      claims.set(claim.id, claim);
    }
    return new SpatialIndex([...claims.values()].sort(compareClaims));
  }
  conflicts(moving, policy = {}) {
    const contacts = policy.contacts ?? [];
    const conflicts = [];
    for (const existing of this.claims) {
      if (rolesMayOverlap(moving, existing)) continue;
      const configuredClearance = typeof policy.clearance === "number" || policy.clearance && "x" in policy.clearance ? policy.clearance : policy.clearance?.[existing.role];
      const clearance = normalizeClearance(configuredClearance);
      for (const movingSpan of moving.spans) {
        for (let dy = -clearance.y; dy <= clearance.y; dy++) {
          const inflated = inflateSpan({ ...movingSpan, y: movingSpan.y + dy }, clearance);
          for (const existingSpan of existing.spans) {
            if (inflated.y !== existingSpan.y) continue;
            const fromX = Math.max(inflated.fromX, existingSpan.fromX);
            const toX = Math.min(inflated.toX, existingSpan.toX);
            for (let x = fromX; x <= toX; x++) {
              const point = { x, y: inflated.y };
              const movingOccupiesPoint = moving.spans.some(
                (span) => span.y === point.y && point.x >= span.fromX && point.x <= span.toX
              );
              if (!(movingOccupiesPoint && pointIsContact(point, existing, contacts))) {
                conflicts.push({ moving, existing, point });
              }
            }
          }
        }
      }
    }
    return conflicts;
  }
  isFree(claim, policy = {}) {
    return this.conflicts(claim, policy).length === 0;
  }
  firstFit(candidates, policy = {}) {
    return candidates.find((candidate) => this.isFree(candidate.claim, policy));
  }
}

export { SpatialIndex, spatialPathClaim, spatialPathSpans, spatialRectClaim, spatialRectSpans };
