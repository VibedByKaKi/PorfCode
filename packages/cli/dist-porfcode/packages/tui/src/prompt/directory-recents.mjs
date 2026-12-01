import { useStorage } from '../context/storage.mjs';

function useDirectoryRecents() {
  const [store, updateStore] = useStorage().store("directory-recents", {
    initial: { projects: {} },
    key: "directory"
  });
  return {
    list(projectID) {
      return (store.projects[projectID] ?? []).toSorted((a, b) => b.usedAt - a.usedAt);
    },
    touch(projectID, directory) {
      void updateStore((draft) => {
        draft.projects[projectID] = [
          { directory, usedAt: Date.now() },
          ...(draft.projects[projectID] ?? []).filter((item) => item.directory !== directory)
        ].slice(0, 10);
      }).catch((error) => console.error("Failed to persist directory recents", error));
    },
    remove(projectID, directory) {
      void updateStore((draft) => {
        draft.projects[projectID] = (draft.projects[projectID] ?? []).filter((item) => item.directory !== directory);
      }).catch((error) => console.error("Failed to remove directory recent", error));
    }
  };
}

export { useDirectoryRecents };
