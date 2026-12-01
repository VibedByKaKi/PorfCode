function createHistoryPrepend(input) {
  let pending;
  return Object.assign(
    (scrollBy = 0, continuation) => {
      const sessionID = input.sessionID();
      if (pending) {
        if (continuation || !pending.scrollBy && scrollBy) {
          pending.scrollBy = scrollBy;
          pending.continuation = continuation;
          return true;
        }
        return false;
      }
      if (!input.more(sessionID)) return false;
      const current = { scrollBy, continuation };
      pending = current;
      void input.loadMore(sessionID).then(
        () => input.afterLayout(() => {
          if (pending !== current) return;
          const after = pending.after;
          pending = void 0;
          if (!input.active(sessionID)) return;
          input.scrollBy(current.scrollBy);
          current.continuation?.();
          after?.();
        }),
        () => {
          if (pending !== current) return;
          const after = pending.after;
          pending = void 0;
          if (input.active(sessionID)) after?.();
        }
      );
      return true;
    },
    {
      cancel() {
        if (!pending) return;
        pending.continuation = void 0;
        pending.after = void 0;
      },
      after(continuation) {
        if (!pending) return continuation();
        pending.scrollBy = 0;
        pending.after = continuation;
      }
    }
  );
}

export { createHistoryPrepend };
