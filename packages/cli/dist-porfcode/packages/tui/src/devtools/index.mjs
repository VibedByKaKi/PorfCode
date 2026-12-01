import { createSignal } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';

const [groups, setGroups] = createSignal([]);
function register(input) {
  setGroups((groups2) => {
    if (groups2.some((group) => group.id === input.id)) {
      return groups2.map((group) => group.id === input.id ? { ...group, title: input.title } : group);
    }
    return [...groups2, { ...input, entries: [] }];
  });
  return {
    set(key, value) {
      setGroups(
        (groups2) => groups2.map((group) => {
          if (group.id !== input.id) return group;
          if (group.entries.some((entry) => entry.key === key)) {
            return {
              ...group,
              entries: group.entries.map((entry) => entry.key === key ? { key, value } : entry)
            };
          }
          return { ...group, entries: [...group.entries, { key, value }] };
        })
      );
    }
  };
}
const data = groups;

export { data, register };
