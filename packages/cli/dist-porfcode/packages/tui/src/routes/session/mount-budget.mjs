import { groupID } from './anchors.mjs';

function rowWeight(row, input) {
  if (row.type !== "group") return 1;
  const visit = (node, level) => {
    if (!input.grouped(node.kind)) return node.size;
    const id = groupID(node, level);
    if (!id || !input.expanded(id, node.kind)) return 1;
    return node.children.reduce((total, child) => total + (child.type === "group" ? visit(child, level + 1) : 1), 1);
  };
  return visit(row, 0);
}
function rowsBefore(weights, end, budget) {
  let index = end;
  let spent = 0;
  while (index > 0 && spent < budget) spent += weights[--index];
  return index;
}
function rowsAfter(weights, start, budget) {
  let index = start;
  let spent = 0;
  while (index < weights.length && spent < budget) spent += weights[index++];
  return index;
}

export { rowWeight, rowsAfter, rowsBefore };
