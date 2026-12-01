function duration(input) {
  if (input < 1e3) {
    return `${input}ms`;
  }
  if (input < 6e4) {
    return `${(input / 1e3).toFixed(1)}s`;
  }
  if (input < 36e5) {
    const minutes = Math.floor(input / 6e4);
    const seconds = Math.floor(input % 6e4 / 1e3);
    return `${minutes}m ${seconds}s`;
  }
  if (input < 864e5) {
    const hours2 = Math.floor(input / 36e5);
    const minutes = Math.floor(input % 36e5 / 6e4);
    return `${hours2}h ${minutes}m`;
  }
  const days = Math.floor(input / 864e5);
  const hours = Math.floor(input % 864e5 / 36e5);
  return `${days}d ${hours}h`;
}

export { duration };
