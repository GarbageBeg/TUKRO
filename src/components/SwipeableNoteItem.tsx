import React, { useRef, useState } from 'react';
import {
  BookOpen,
  FolderInput,
  Pencil,
  Pin,
  Tag,
  Trash2,
} from 'lucide-react';
import type { SwipeActionId } from '../types/settings';
import { SWIPE_ACTION_META } from '../core/surfaces';

interface SwipeableNoteItemProps {
  leftAction: SwipeActionId;
  rightAction: SwipeActionId;
  onTrigger: (action: SwipeActionId) => void;
  borderRadius: number;
  className?: string;
  children: React.ReactNode;
}

function ActionIcon({ action }: { action: SwipeActionId }) {
  switch (action) {
    case 'delete':
      return <Trash2 className="h-4 w-4" aria-hidden="true" />;
    case 'pin':
      return <Pin className="h-4 w-4" aria-hidden="true" />;
    case 'folder':
      return <FolderInput className="h-4 w-4" aria-hidden="true" />;
    case 'tags':
      return <Tag className="h-4 w-4" aria-hidden="true" />;
    case 'edit':
      return <Pencil className="h-4 w-4" aria-hidden="true" />;
    case 'read':
      return <BookOpen className="h-4 w-4" aria-hidden="true" />;
    default:
      return null;
  }
}

/**
 * Horizontal swipe wrapper with vertical-scroll lock so normal scrolling
 * never accidentally fires swipe actions on phones.
 */
export const SwipeableNoteItem: React.FC<SwipeableNoteItemProps> = ({
  leftAction,
  rightAction,
  onTrigger,
  borderRadius,
  className = '',
  children,
}) => {
  const [offsetX, setOffsetX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startRef = useRef<{ x: number; y: number; locked: 'h' | 'v' | null; active: boolean }>({
    x: 0,
    y: 0,
    locked: null,
    active: false,
  });
  const containerRef = useRef<HTMLDivElement>(null);

  const enabled = leftAction !== 'none' || rightAction !== 'none';
  if (!enabled) {
    return <div className={className}>{children}</div>;
  }

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (!t) return;
    startRef.current = { x: t.clientX, y: t.clientY, locked: null, active: true };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const st = startRef.current;
    if (!st.active) return;
    const t = e.touches[0];
    if (!t) return;
    const dx = t.clientX - st.x;
    const dy = t.clientY - st.y;

    if (!st.locked) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.25) {
        st.locked = 'h';
        setDragging(true);
      } else {
        st.locked = 'v';
        return;
      }
    }
    if (st.locked !== 'h') return;

    // Clamp swipe direction if disabled on that side
    if (dx < 0 && leftAction === 'none') {
      setOffsetX(0);
      return;
    }
    if (dx > 0 && rightAction === 'none') {
      setOffsetX(0);
      return;
    }

    const maxSwipe = 128;
    const damped = Math.max(-maxSwipe, Math.min(maxSwipe, dx * 0.85));
    setOffsetX(damped);
  };

  const handleTouchEnd = () => {
    const st = startRef.current;
    st.active = false;
    setDragging(false);

    const width = containerRef.current?.offsetWidth || 300;
    const threshold = Math.min(92, Math.max(66, width * 0.28));

    if (offsetX <= -threshold && leftAction !== 'none') {
      setOffsetX(0);
      onTrigger(leftAction);
      return;
    }
    if (offsetX >= threshold && rightAction !== 'none') {
      setOffsetX(0);
      onTrigger(rightAction);
      return;
    }
    setOffsetX(0);
  };

  const revealingLeft = offsetX < -8 && leftAction !== 'none';
  const revealingRight = offsetX > 8 && rightAction !== 'none';
  const activeMeta = revealingLeft
    ? SWIPE_ACTION_META[leftAction]
    : revealingRight
      ? SWIPE_ACTION_META[rightAction]
      : null;

  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden ${className}`}
      style={{ borderRadius }}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
    >
      {/* Directional reveal tray */}
      {activeMeta && (
        <div
          aria-hidden="true"
          className={`absolute inset-0 flex items-center px-5 text-xs font-semibold text-white ${
            revealingLeft ? 'justify-end' : 'justify-start'
          }`}
          style={{ backgroundColor: activeMeta.color }}
        >
          <span className="inline-flex items-center gap-1.5">
            <ActionIcon action={revealingLeft ? leftAction : rightAction} />
            {activeMeta.short}
          </span>
        </div>
      )}

      {/* Draggable foreground content */}
      <div
        style={{
          transform: offsetX !== 0 ? `translate3d(${offsetX}px, 0, 0)` : undefined,
          transition: dragging ? 'none' : 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)',
          touchAction: 'pan-y',
        }}
      >
        {children}
      </div>
    </div>
  );
};
