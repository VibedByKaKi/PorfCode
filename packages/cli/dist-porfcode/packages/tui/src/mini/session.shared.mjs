import { projectedPromptInput } from '../prompt/codec.mjs';
import { requestOptions } from './catalog.shared.mjs';
import { promptSame, promptCopy } from './prompt.shared.mjs';

const LIMIT = 200;
function messagePrompt(message) {
  const input = projectedPromptInput(message);
  return {
    text: input.text,
    parts: [
      ...(input.files ?? []).map((file, index) => ({
        type: "file",
        url: file.uri,
        mime: message.files?.[index]?.mime,
        filename: file.name,
        ...file.description === void 0 ? {} : { description: file.description },
        source: file.mention ? {
          type: "file",
          path: file.name ?? (file.uri.startsWith("data:") ? "inline attachment" : file.uri),
          text: { start: file.mention.start, end: file.mention.end, value: file.mention.text }
        } : void 0
      })),
      ...(input.agents ?? []).map((agent) => ({
        type: "agent",
        name: agent.name,
        source: agent.mention ? { start: agent.mention.start, end: agent.mention.end, value: agent.mention.text } : void 0
      })),
      ...(input.skills ?? []).map((skill) => ({
        type: "skill",
        id: skill.id,
        source: skill.mention ? { start: skill.mention.start, end: skill.mention.end, value: skill.mention.text } : void 0
      }))
    ]
  };
}
function createSession(messages) {
  return {
    first: messages.length === 0,
    turns: messages.flatMap(
      (message) => message.type === "user" ? [{ prompt: messagePrompt(message), provider: void 0, model: void 0, variant: void 0 }] : []
    )
  };
}
async function resolveCurrentSession(sdk, sessionID, signal, limit = LIMIT) {
  const [response, session] = await Promise.all([
    sdk.message.list({ sessionID, limit, order: "desc" }, ...requestOptions(signal)),
    sdk.session.get({ sessionID }, ...requestOptions(signal))
  ]);
  const current = createSession(response.data.toReversed());
  return {
    ...current,
    turns: current.turns.map((turn) => ({
      ...turn,
      provider: session.model?.providerID,
      model: session.model?.id,
      variant: session.model?.variant
    })),
    ...session.model && {
      model: { providerID: session.model.providerID, modelID: session.model.id },
      variant: session.model.variant
    }
  };
}
function sessionHistory(session, limit = LIMIT) {
  return session.turns.map((turn) => turn.prompt).filter((prompt) => prompt.text.trim() || prompt.parts.some((part) => part.type === "file")).filter((prompt, index, prompts) => index === 0 || !promptSame(prompts[index - 1], prompt)).map(promptCopy).slice(-limit);
}
function sessionVariant(session, model) {
  if (!model) return;
  if (session.model?.providerID === model.providerID && session.model.modelID === model.modelID) return session.variant;
  return session.turns.findLast((turn) => turn.provider === model.providerID && turn.model === model.modelID)?.variant;
}

export { createSession, messagePrompt, resolveCurrentSession, sessionHistory, sessionVariant };
