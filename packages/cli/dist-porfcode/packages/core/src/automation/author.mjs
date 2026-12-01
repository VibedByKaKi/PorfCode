function matchesAuthor(owner, agent, invocation) {
  return invocation.sessionID === owner.id && invocation.agent === agent?.id;
}

export { matchesAuthor };
