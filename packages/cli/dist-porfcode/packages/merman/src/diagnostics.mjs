class MermaidSyntaxError extends Error {
  constructor(kind, lineNumber, sourceLine, reason = "Unsupported syntax") {
    super(`${reason} in ${kind} diagram at line ${lineNumber}: "${sourceLine}"`);
    this.kind = kind;
    this.lineNumber = lineNumber;
    this.sourceLine = sourceLine;
    this.name = "MermaidSyntaxError";
  }
  _tag = "MermaidSyntaxError";
}

export { MermaidSyntaxError };
