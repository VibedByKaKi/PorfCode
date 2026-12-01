import { mediaHashFromUri } from '../../../client/src/promise/media.mjs';
import { ID } from '../../../schema/src/skill.mjs';

function projectedPromptInput(input) {
  return {
    text: input.text,
    files: input.files?.map((file) => ({
      uri: file.source.type === "uri" ? file.source.uri : "uri" in file ? file.uri : `data:${file.mime};base64,${file.data}`,
      name: file.name,
      description: file.description,
      mention: file.mention ? { ...file.mention } : void 0
    })),
    agents: input.agents?.map((agent) => ({
      name: agent.name,
      mention: agent.mention ? { ...agent.mention } : void 0
    })),
    skills: input.skills?.map((skill) => ({
      id: ID.make(skill.id),
      mention: skill.mention ? { ...skill.mention } : void 0
    }))
  };
}
async function restoredPromptInput(input, read) {
  const output = projectedPromptInput(input);
  if (!output.files?.some((file) => mediaHashFromUri(file.uri))) return output;
  const files = await Promise.all(
    output.files.map(async (file, index) => {
      if (!mediaHashFromUri(file.uri)) return [file];
      const bytes = await read(file.uri);
      if (!bytes) return [];
      const mime = input.files?.[index]?.mime ?? "application/octet-stream";
      return [{ ...file, uri: `data:${mime};base64,${Buffer.from(bytes).toString("base64")}` }];
    })
  );
  return { ...output, files: files.flat() };
}

export { projectedPromptInput, restoredPromptInput };
