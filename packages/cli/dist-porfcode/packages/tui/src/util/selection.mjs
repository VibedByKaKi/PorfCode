import * as Selection from "./selection.mjs";
function copyOnSelectRelease(event, renderer, toast, clipboard) {
  if (!event.isDragging) return false;
  return copy(renderer, toast, clipboard);
}
function copy(renderer, toast, clipboard) {
  const selection = renderer.getSelection();
  if (!selection) return false;
  if (selection.isStart && selection.behavior === "cell") return false;
  const text = selection.getSelectedText();
  if (!text) return false;
  const focus = renderer.currentFocusedRenderable;
  const clipboardText = focus?.getClipboardText && selection.selectedRenderables.includes(focus) ? focus.getClipboardText(text) : text;
  clipboard.write(clipboardText).then(() => toast.show({ message: "Copied to clipboard", variant: "info" })).catch(toast.error);
  return true;
}
function handleSelectionKey(renderer, toast, event, clipboard, copyOnSelect) {
  const selection = renderer.getSelection();
  if (!selection) return;
  const focus = renderer.currentFocusedEditor;
  const editing = focus?.hasSelection() && selection.selectedRenderables.includes(focus);
  if (event.ctrl && (event.name === "c" || event.baseCode === 99 || event.baseCode === 67)) {
    if (copyOnSelect && !editing || !copy(renderer, toast, clipboard)) {
      renderer.clearSelection();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    return;
  }
  if (event.name === "escape") {
    const text = selection.isStart && selection.behavior === "cell" ? "" : selection.getSelectedText();
    renderer.clearSelection();
    if (!text) return;
    event.preventDefault();
    event.stopPropagation();
    return;
  }
  if (editing) return;
  renderer.clearSelection();
}

export { copy, copyOnSelectRelease, handleSelectionKey };
