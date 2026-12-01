class LatexParseError extends Error {
  position;
  constructor(message, position) {
    super(`${message} at offset ${position}`);
    this.name = "LatexParseError";
    this.position = position;
  }
}

export { LatexParseError };
