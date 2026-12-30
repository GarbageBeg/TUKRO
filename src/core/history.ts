export interface HistoryState<T> {
  past: T[];
  present: T;
  future: T[];
}

const MAX_HISTORY = 120;

export function createHistory<T>(initial: T): HistoryState<T> {
  return { past: [], present: initial, future: [] };
}

/**
 * Pushes a new snapshot. When `coalesce` is true (rapid typing within the grouping window),
 * replaces `present` without pushing another past frame so typing undoes in sensible chunks.
 */
export function pushHistory<T>(
  state: HistoryState<T>,
  next: T,
  coalesce = false,
): HistoryState<T> {
  if (Object.is(state.present, next)) return state;
  if (coalesce && state.past.length > 0) {
    return {
      past: state.past,
      present: next,
      future: [],
    };
  }
  const past = [...state.past, state.present];
  if (past.length > MAX_HISTORY) past.shift();
  return {
    past,
    present: next,
    future: [],
  };
}

export function undoHistory<T>(state: HistoryState<T>): HistoryState<T> {
  if (state.past.length === 0) return state;
  const previous = state.past[state.past.length - 1];
  return {
    past: state.past.slice(0, -1),
    present: previous,
    future: [state.present, ...state.future],
  };
}

export function redoHistory<T>(state: HistoryState<T>): HistoryState<T> {
  if (state.future.length === 0) return state;
  const next = state.future[0];
  return {
    past: [...state.past, state.present],
    present: next,
    future: state.future.slice(1),
  };
}
