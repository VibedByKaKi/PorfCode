import { Asset } from '../media.mjs';
import { isRecord } from './record.mjs';
import { isSchema } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const sanitizeSurrogates = (value) => {
  if (typeof value === "string") return value.isWellFormed() ? value : value.toWellFormed();
  if (Array.isArray(value)) {
    const items = value.map(sanitizeSurrogates);
    return Object.getPrototypeOf(value) === Array.prototype && items.every((item, index) => item === value[index]) ? value : items;
  }
  if (value instanceof Uint8Array || value instanceof Error || value instanceof Asset) return value;
  if (!isRecord(value)) return value;
  const entries = Object.entries(value);
  const sanitized = entries.map(([key, entry]) => [sanitizeSurrogates(key), sanitizeSurrogates(entry)]);
  if (sanitized.every(([key, entry], index) => key === entries[index][0] && entry === entries[index][1]) && (Object.getPrototypeOf(value) === Object.prototype || isSchema(value.constructor)))
    return value;
  return Object.fromEntries(sanitized);
};

export { sanitizeSurrogates };
