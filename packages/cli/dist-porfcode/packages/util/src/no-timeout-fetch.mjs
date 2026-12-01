const noTimeoutFetch = ((request, init) => fetch(request, { ...init, timeout: false }));

export { noTimeoutFetch };
