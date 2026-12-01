import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { renderDiagramGridStyledTextByStyle } from '../core/render-grid.mjs';
import { rgba, createColorRampTheme, numberedStyleKeys, DIAGRAM_FADE_STEPS } from '../core/color/style.mjs';

const DEFAULT_THEME_RGB = {
  node: [228, 239, 232],
  nodeBorder: [141, 163, 151],
  database: [228, 239, 232],
  databaseBorder: [141, 163, 151],
  edge: [134, 225, 200],
  label: [134, 225, 200],
  group: [76, 99, 89],
  groupLabel: [76, 99, 89]
};
const NODE_EDGE_FADE_STYLES = numberedStyleKeys("nodeEdgeFade", DIAGRAM_FADE_STEPS);
const DATABASE_EDGE_FADE_STYLES = numberedStyleKeys("databaseEdgeFade", DIAGRAM_FADE_STEPS);
function resolveFlowchartStyleColors(colors = {}) {
  const node = colors.node ?? rgba(DEFAULT_THEME_RGB.node);
  const nodeBorder = colors.nodeBorder ?? rgba(DEFAULT_THEME_RGB.nodeBorder);
  const database = colors.database ?? rgba(DEFAULT_THEME_RGB.database);
  const databaseBorder = colors.databaseBorder ?? rgba(DEFAULT_THEME_RGB.databaseBorder);
  const edge = colors.edge ?? rgba(DEFAULT_THEME_RGB.edge);
  return {
    node,
    nodeBorder,
    database,
    databaseBorder,
    edge,
    label: colors.label ?? rgba(DEFAULT_THEME_RGB.label),
    group: colors.group ?? rgba(DEFAULT_THEME_RGB.group),
    groupLabel: colors.groupLabel ?? colors.group ?? rgba(DEFAULT_THEME_RGB.groupLabel),
    ...createColorRampTheme(NODE_EDGE_FADE_STYLES, nodeBorder, edge),
    ...createColorRampTheme(DATABASE_EDGE_FADE_STYLES, databaseBorder, edge)
  };
}
function renderGridStyledText(grid, colors, backgrounds) {
  return renderDiagramGridStyledTextByStyle(grid, colors, backgrounds, {
    key: (cell) => [cell.style, cell.attributes],
    attributes: (run) => run.cell.attributes,
    trimTop: true,
    trimBottom: true
  });
}

export { DATABASE_EDGE_FADE_STYLES, DEFAULT_THEME_RGB, NODE_EDGE_FADE_STYLES, renderGridStyledText, resolveFlowchartStyleColors };
