import { total } from '../../../../schema/src/token-usage.mjs';

function statsMetrics(stats) {
  return [
    {
      label: "tokens",
      value: total(stats.tokens)
    },
    { label: "best streak", value: stats.streak },
    { label: "active days", value: stats.activeDays },
    { label: "sessions", value: stats.sessions }
  ];
}
function statsNumber(value) {
  return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

export { statsMetrics, statsNumber };
