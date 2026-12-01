class ClientError extends Error {
  constructor(reason, options) {
    const detail = options?.detail ?? (options?.cause instanceof Error ? options.cause.message : void 0);
    super(detail ? `${reason}: ${detail}` : reason, options);
    this.reason = reason;
  }
  name = "ClientError";
}

export { ClientError };
