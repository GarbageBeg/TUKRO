import { useEffect, useRef } from 'react';

type CloseHandler = () => void;

const stack: { id: symbol; close: CloseHandler }[] = [];

/** Registers a close handler on the global LIFO back/Escape stack. */
export function pushBackHandler(close: CloseHandler): () => void {
  const id = Symbol('back-handler');
  stack.push({ id, close });
  return () => {
    const idx = stack.findIndex((entry) => entry.id === id);
    if (idx !== -1) stack.splice(idx, 1);
  };
}

/**
 * Closes the topmost open popup, modal, menu, or color picker.
 * Returns true if an overlay was dismissed, false otherwise.
 */
export function popBackHandler(): boolean {
  const top = stack[stack.length - 1];
  if (!top) return false;
  stack.splice(stack.length - 1, 1);
  top.close();
  return true;
}

/** Hook that pushes a dismissal handler onto the back/Escape stack while `active` is true. */
export function useBackHandler(active: boolean, onClose: CloseHandler): void {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!active) return;
    return pushBackHandler(() => closeRef.current());
  }, [active]);
}
