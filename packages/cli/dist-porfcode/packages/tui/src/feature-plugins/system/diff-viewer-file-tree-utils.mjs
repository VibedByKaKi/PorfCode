function buildFileTree(files) {
  const roots = [];
  const nodes = [];
  const directoryByPath = /* @__PURE__ */ new Map();
  files.forEach((file, fileIndex) => {
    const segments = file.file.split("/").filter(Boolean);
    if (segments.length === 0) return;
    const parent = segments.slice(0, -1).reduce(
      (state, segment) => {
        const directoryPath = state.path ? `${state.path}/${segment}` : segment;
        const existing = directoryByPath.get(directoryPath);
        if (existing !== void 0) return { id: existing, path: directoryPath, depth: state.depth + 1 };
        const id = addFileTreeNode(nodes, roots, {
          name: segment,
          parent: state.id,
          depth: state.depth,
          kind: "directory"
        });
        directoryByPath.set(directoryPath, id);
        return { id, path: directoryPath, depth: state.depth + 1 };
      },
      { id: void 0, path: "", depth: 0 }
    );
    addFileTreeNode(nodes, roots, {
      name: segments[segments.length - 1],
      parent: parent.id,
      depth: parent.depth,
      kind: "file",
      fileIndex
    });
  });
  const tree = { roots, nodes };
  tree.roots.sort((left, right) => compareFileTreeNodes(tree, left, right));
  tree.nodes.forEach((node) => node.children.sort((left, right) => compareFileTreeNodes(tree, left, right)));
  return tree;
}
function flattenFileTree(tree, expanded) {
  const rows = [];
  const visit = (id, depth) => {
    const node = tree.nodes[id];
    if (node.kind === "file") {
      rows.push({
        id: node.id,
        depth,
        kind: node.kind,
        name: node.name,
        fileIndex: node.fileIndex
      });
      return;
    }
    const chain = collapsedFileTreeDirectoryChain(tree, node.id);
    const last = chain[chain.length - 1];
    rows.push({
      id: node.id,
      depth,
      kind: node.kind,
      name: chain.map((item) => item.name).join("/"),
      fileIndex: node.fileIndex
    });
    if (!expanded || expanded.has(node.id)) last.children.forEach((child) => visit(child, depth + 1));
  };
  tree.roots.forEach((root) => visit(root, 0));
  return rows;
}
function collapsedFileTreeDirectoryChain(tree, id) {
  const node = tree.nodes[id];
  const child = node.children.length === 1 ? tree.nodes[node.children[0]] : void 0;
  if (child?.kind !== "directory") return [node];
  return [node, ...collapsedFileTreeDirectoryChain(tree, child.id)];
}
function compareFileTreeNodes(tree, left, right) {
  const leftNode = tree.nodes[left];
  const rightNode = tree.nodes[right];
  if (leftNode.kind !== rightNode.kind) return leftNode.kind === "directory" ? -1 : 1;
  if (leftNode.name < rightNode.name) return -1;
  if (leftNode.name > rightNode.name) return 1;
  return left - right;
}
function fileTreeFileSelection(tree, fileIndex) {
  const node = tree.nodes.find((item) => item.kind === "file" && item.fileIndex === fileIndex);
  if (!node) return void 0;
  return {
    expandedNodes: fileTreeParentDirectories(tree, node.id)
  };
}
function singlePatchFileIndex(selected, current, first) {
  return selected ?? current ?? first;
}
function orderedPatchFileIndexes(rows) {
  return rows.flatMap((row) => row.fileIndex === void 0 ? [] : [row.fileIndex]);
}
function showDiffViewerFileTree(showFileTree, fileCount) {
  return showFileTree && fileCount > 0;
}
function movePatchFileIndex(fileIndexes, current, offset) {
  if (fileIndexes.length === 0) return void 0;
  const index = current === void 0 ? -1 : fileIndexes.indexOf(current);
  if (index === -1) return fileIndexes[0];
  return fileIndexes[Math.max(0, Math.min(fileIndexes.length - 1, index + offset))];
}
function allExpandedFileTreeDirectories(tree) {
  return new Set(tree.nodes.filter((node) => node.kind === "directory").map((node) => node.id));
}
function toggleFileTreeDirectory(tree, expanded, selected) {
  if (selected === void 0 || tree.nodes[selected]?.kind !== "directory") return expanded;
  const next = new Set(expanded);
  if (next.has(selected)) next.delete(selected);
  else next.add(selected);
  return next;
}
function addFileTreeNode(nodes, roots, input) {
  const id = nodes.length;
  nodes.push({ ...input, id, children: [] });
  if (input.parent === void 0) roots.push(id);
  else nodes[input.parent].children.push(id);
  return id;
}
function fileTreeParentDirectories(tree, id) {
  const result = /* @__PURE__ */ new Set();
  for (let parent = tree.nodes[id]?.parent; parent !== void 0; parent = tree.nodes[parent]?.parent) {
    result.add(parent);
  }
  return result;
}

export { allExpandedFileTreeDirectories, buildFileTree, compareFileTreeNodes, fileTreeFileSelection, flattenFileTree, movePatchFileIndex, orderedPatchFileIndexes, showDiffViewerFileTree, singlePatchFileIndex, toggleFileTreeDirectory };
