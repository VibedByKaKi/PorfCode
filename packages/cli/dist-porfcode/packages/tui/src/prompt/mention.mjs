import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { expandTrackedPastedText } from './part.mjs';
import { measureEditText2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';

function realignPromptMentions(content, mentions, widthMethod) {
  const protectedRanges = [];
  const aligned = mentions.map((mention) => mention && !mention.text ? { ...mention } : void 0);
  const groups = mentions.reduce((result, mention, index) => {
    if (!mention?.text) return result;
    const group = result.get(mention.text) ?? [];
    group.push({ mention, index });
    result.set(mention.text, group);
    return result;
  }, /* @__PURE__ */ new Map());
  for (const [text, items] of [...groups.entries()].sort(
    ([left], [right]) => right.length - left.length || left.localeCompare(right)
  )) {
    const candidates = mentionRanges(content, text, widthMethod);
    const available = candidates.filter((candidate) => !protectedRanges.some((range) => overlaps(candidate, range)));
    for (const [item, candidate] of assignMentions(items, available)) {
      aligned[item.index] = {
        text,
        start: candidate.offset,
        end: candidate.offset + measureEditText2(text, { widthMethod })
      };
    }
    protectedRanges.push(...candidates);
  }
  return aligned;
}
function realignPromptInputMentions(content, input, widthMethod) {
  const files = input.files ?? [];
  const agents = input.agents ?? [];
  const skills = input.skills ?? [];
  const mentions = realignPromptMentions(
    content,
    [
      ...files.map((file) => file.mention),
      ...agents.map((agent) => agent.mention),
      ...skills.map((skill) => skill.mention)
    ],
    widthMethod
  );
  const align = (items, offset = 0) => items?.flatMap((item, index) => {
    if (!item.mention?.text) return [{ ...item, mention: item.mention ? { ...item.mention } : void 0 }];
    const mention = mentions[offset + index];
    return mention ? [{ ...item, mention }] : [];
  });
  return {
    text: content,
    files: align(input.files),
    agents: align(input.agents, files.length),
    skills: align(input.skills, files.length + agents.length)
  };
}
function promptMentionsToCells(prompt, widthMethod) {
  const cells = (index) => measureEditText2(prompt.text.slice(0, index), { widthMethod });
  const convert = (item) => {
    const mention = item.mention;
    if (!mention?.text || prompt.text.slice(mention.start, mention.end) !== mention.text) return item;
    for (let at = prompt.text.indexOf(mention.text); at !== -1; at = prompt.text.indexOf(mention.text, at + 1))
      if (cells(at) === mention.start) return item;
    return { ...item, mention: { ...mention, start: cells(mention.start), end: cells(mention.end) } };
  };
  return {
    ...prompt,
    files: prompt.files?.map(convert),
    agents: prompt.agents?.map(convert),
    skills: prompt.skills?.map(convert)
  };
}
function expandPromptInputPastedText(input, pasted, widthMethod) {
  const ranges = pasted.map((part) => ({ ...part.source, text: part.text }));
  const shift = (mention) => {
    if (!mention) return;
    const offset = ranges.filter((range) => range.end <= mention.start).reduce((total, range) => total + measureEditText2(range.text, { widthMethod }) - (range.end - range.start), 0);
    return { ...mention, start: mention.start + offset, end: mention.end + offset };
  };
  return {
    text: expandTrackedPastedText(input.text, ranges, widthMethod),
    files: input.files?.map((file) => ({ ...file, mention: shift(file.mention) })),
    agents: input.agents?.map((agent) => ({ ...agent, mention: shift(agent.mention) })),
    skills: input.skills?.map((skill) => ({ ...skill, mention: shift(skill.mention) }))
  };
}
function mentionRanges(content, text, widthMethod) {
  const ranges = [];
  let searchFrom = 0;
  while (true) {
    const start = content.indexOf(text, searchFrom);
    if (start === -1) return ranges;
    ranges.push({ start, end: start + text.length, offset: measureEditText2(content.slice(0, start), { widthMethod }) });
    searchFrom = start + text.length;
  }
}
function assignMentions(items, candidates) {
  const ordered = items.toSorted((left, right) => left.mention.start - right.mention.start || left.index - right.index);
  const memo = /* @__PURE__ */ new Map();
  function solve(item, candidate) {
    if (item >= ordered.length || candidate >= candidates.length) return { matches: 0, cost: 0, pairs: [] };
    const key = `${item}:${candidate}`;
    const cached = memo.get(key);
    if (cached) return cached;
    const tail = solve(item + 1, candidate + 1);
    const current = ordered[item];
    const range = candidates[candidate];
    const matched = {
      matches: tail.matches + 1,
      cost: tail.cost + Math.abs(range.offset - current.mention.start),
      pairs: [[current, range], ...tail.pairs]
    };
    const result = [matched, solve(item + 1, candidate), solve(item, candidate + 1)].reduce((best, next) => {
      if (next.matches !== best.matches) return next.matches > best.matches ? next : best;
      return next.cost < best.cost ? next : best;
    });
    memo.set(key, result);
    return result;
  }
  return solve(0, 0).pairs;
}
function overlaps(left, right) {
  return left.start < right.end && left.end > right.start;
}

export { expandPromptInputPastedText, promptMentionsToCells, realignPromptInputMentions, realignPromptMentions };
