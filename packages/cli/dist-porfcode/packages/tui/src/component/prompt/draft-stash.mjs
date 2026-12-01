import { appendPrompt } from '../../prompt/history.mjs';

const byTab = /* @__PURE__ */ new Map();
function takeDraft(sessionID) {
  const entry = byTab.get(sessionID);
  byTab.delete(sessionID);
  return entry;
}
function saveDraft(sessionID, entry) {
  byTab.set(sessionID, entry);
}
const composers = /* @__PURE__ */ new Map();
function registerComposer(sessionID, composer) {
  composers.set(sessionID, composer);
  return () => {
    if (composers.get(sessionID) === composer) composers.delete(sessionID);
  };
}
function appendToSessionPrompt(sessionID, prompt, widthMethod) {
  const composer = composers.get(sessionID);
  if (!composer) {
    const draft = takeDraft(sessionID)?.prompt;
    saveDraft(sessionID, { prompt: draft ? appendPrompt(draft, prompt, widthMethod) : prompt, cursor: Infinity });
    return;
  }
  composer.setMode("normal");
  composer.set(appendPrompt(composer.current, prompt, widthMethod));
  return composer;
}

export { appendToSessionPrompt, registerComposer, saveDraft, takeDraft };
