/* Shared editor state + undo history + autosave. */

export const state = {
  docId: "",
  name: "",
  bytes: null,
  pdf: null,
  numPages: 0,
  sizes: [],
  page: 1,
  scale: 1,
  tool: null,
  fields: [],
  selectedId: null,
  dirty: false,
};

const undoStack = [];
const redoStack = [];
const MAX_HISTORY = 60;

export function snapshot(label = "") {
  undoStack.push(JSON.stringify({ fields: state.fields, page: state.page }));
  if (undoStack.length > MAX_HISTORY) undoStack.shift();
  redoStack.length = 0;
  state.dirty = true;
  if (label) state.lastAction = label;
}

export function undo() {
  if (!undoStack.length) return false;
  const prev = undoStack.pop();
  redoStack.push(JSON.stringify({ fields: state.fields, page: state.page }));
  const parsed = JSON.parse(prev);
  state.fields = parsed.fields;
  state.page = parsed.page;
  state.selectedId = null;
  return true;
}

export function redo() {
  if (!redoStack.length) return false;
  const next = redoStack.pop();
  undoStack.push(JSON.stringify({ fields: state.fields, page: state.page }));
  const parsed = JSON.parse(next);
  state.fields = parsed.fields;
  state.page = parsed.page;
  state.selectedId = null;
  return true;
}

export function canUndo() { return undoStack.length > 0; }
export function canRedo() { return redoStack.length > 0; }
export function resetHistory() { undoStack.length = 0; redoStack.length = 0; }

export function newId() {
  return `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}
