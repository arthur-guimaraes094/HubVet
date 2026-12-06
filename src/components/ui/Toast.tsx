"use client";

import React, {
  createContext,
  use,
  useState,
  useCallback,
  useEffect,
  useRef,
  ReactNode,
} from 'react';

type ToastType = 'success' | 'error' | 'info';

interface Toast {
  id: string;
  message: string;
  type: ToastType;
}

interface ToastContextType {
  toast: (message: string, type?: ToastType) => void;
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

const SWIPE_DISMISS_DISTANCE = 64;
const SWIPE_DISMISS_VELOCITY = 0.11;
const SWIPE_MIN_FLICK_DISTANCE = 12;
const SWIPE_DEADZONE = 6;

interface ToastItemProps {
  toast: Toast;
  onDismiss: (id: string) => void;
  onPauseTimer: (id: string) => void;
  onResumeTimer: (id: string, duration: number) => void;
}

function ToastItem({ toast, onDismiss, onPauseTimer, onResumeTimer }: ToastItemProps) {
  const duration = toast.type === 'error' ? 6500 : 4000;
  const itemRef = useRef<HTMLDivElement>(null);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dragRef = useRef({
    pointerId: null as number | null,
    startX: 0,
    startY: 0,
    startTime: 0,
    deltaX: 0,
    isDragging: false,
    isDismissing: false,
  });

  useEffect(() => {
    return () => {
      if (dismissTimerRef.current) {
        clearTimeout(dismissTimerRef.current);
        dismissTimerRef.current = null;
      }
    };
  }, []);

  const toneClass =
    toast.type === 'success'
      ? 'bg-success border-success text-success-foreground'
      : toast.type === 'error'
      ? 'bg-error border-error text-error-foreground'
      : 'bg-primary border-primary text-primary-foreground';

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (state.isDismissing || state.pointerId !== null) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;

    state.pointerId = e.pointerId;
    state.startX = e.clientX;
    state.startY = e.clientY;
    state.startTime = Date.now();
    state.deltaX = 0;
    state.isDragging = false;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    const el = itemRef.current;
    if (!el || state.pointerId !== e.pointerId || state.isDismissing) return;

    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;

    if (!state.isDragging) {
      if (Math.abs(dx) < SWIPE_DEADZONE && Math.abs(dy) < SWIPE_DEADZONE) {
        return;
      }
      if (Math.abs(dy) > Math.abs(dx)) {
        state.pointerId = null;
        return;
      }
      state.isDragging = true;
      state.startTime = Date.now();
      onPauseTimer(toast.id);
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable
      }
      el.style.animation = 'none';
      el.style.transition = 'none';
      el.style.userSelect = 'none';
    }

    state.deltaX = dx;
    el.style.transform = `translateX(${dx}px)`;
    el.style.opacity = String(Math.max(0.25, 1 - Math.abs(dx) / 220));
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const state = dragRef.current;
    const el = itemRef.current;
    if (state.pointerId !== e.pointerId) return;

    if (el && el.hasPointerCapture(e.pointerId)) {
      try {
        el.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore release errors
      }
    }

    state.pointerId = null;
    if (!state.isDragging || !el) return;
    state.isDragging = false;
    el.style.userSelect = '';

    const elapsed = Math.max(1, Date.now() - state.startTime);
    const absDelta = Math.abs(state.deltaX);
    const velocity = absDelta / elapsed;
    const shouldDismiss =
      !cancelled &&
      (absDelta >= SWIPE_DISMISS_DISTANCE ||
        (absDelta >= SWIPE_MIN_FLICK_DISTANCE && velocity > SWIPE_DISMISS_VELOCITY));

    if (shouldDismiss) {
      state.isDismissing = true;
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (prefersReducedMotion) {
        onDismiss(toast.id);
        return;
      }

      const direction = state.deltaX >= 0 ? 1 : -1;
      el.style.transition =
        'transform 150ms var(--ease-out-strong), opacity 150ms var(--ease-out-strong)';
      el.style.transform = `translateX(${direction * 115}%)`;
      el.style.opacity = '0';
      dismissTimerRef.current = setTimeout(() => {
        dismissTimerRef.current = null;
        onDismiss(toast.id);
      }, 150);
    } else {
      el.style.transition =
        'transform 180ms var(--ease-out-strong), opacity 180ms var(--ease-out-strong)';
      el.style.transform = 'translateX(0px)';
      el.style.opacity = '1';
      onResumeTimer(toast.id, duration);
    }
  };

  return (
    <div
      ref={itemRef}
      role={toast.type === 'error' ? 'alert' : 'status'}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finishDrag(e, false)}
      onPointerCancel={(e) => finishDrag(e, true)}
      onMouseEnter={() => onPauseTimer(toast.id)}
      onMouseLeave={() => {
        if (!dragRef.current.isDragging && !dragRef.current.isDismissing) {
          onResumeTimer(toast.id, duration);
        }
      }}
      onFocus={() => onPauseTimer(toast.id)}
      onBlur={(e) => {
        if (
          !e.currentTarget.contains(e.relatedTarget as Node) &&
          !dragRef.current.isDragging &&
          !dragRef.current.isDismissing
        ) {
          onResumeTimer(toast.id, duration);
        }
      }}
      className={`pointer-events-auto touch-pan-y cursor-grab active:cursor-grabbing w-full flex items-center justify-between gap-3 pl-5 pr-2.5 py-3 rounded-2xl shadow-2xl animate-slideUp border-2 ${toneClass}`}
    >
      <span className="text-sm font-black tracking-tight flex-1">{toast.message}</span>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label="Fechar notificação"
        className="min-w-[36px] min-h-[36px] shrink-0 rounded-xl flex items-center justify-center hover:bg-black/15 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
      >
        <svg
          className="w-4 h-4"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2.5"
            d="M6 18L18 6M6 6l12 12"
          />
        </svg>
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const counterRef = useRef(0);

  const pauseTimer = useCallback((id: string) => {
    const existingTimer = timersRef.current.get(id);
    if (existingTimer) {
      clearTimeout(existingTimer);
      timersRef.current.delete(id);
    }
  }, []);

  const dismissToast = useCallback(
    (id: string) => {
      pauseTimer(id);
      setToasts((prev) => prev.filter((t) => t.id !== id));
    },
    [pauseTimer]
  );

  const scheduleDismiss = useCallback((id: string, duration: number) => {
    const existingTimer = timersRef.current.get(id);
    if (existingTimer) {
      clearTimeout(existingTimer);
    }
    const timer = setTimeout(() => {
      timersRef.current.delete(id);
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, duration);
    timersRef.current.set(id, timer);
  }, []);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const addToast = useCallback(
    (message: string, type: ToastType = 'info') => {
      counterRef.current += 1;
      const id = `toast-${Date.now()}-${counterRef.current}`;
      const duration = type === 'error' ? 6500 : 4000;

      setToasts((prev) => [...prev, { id, message, type }]);
      scheduleDismiss(id, duration);
    },
    [scheduleDismiss]
  );

  const toast = useCallback((message: string, type?: ToastType) => addToast(message, type), [addToast]);
  const success = useCallback((message: string) => addToast(message, 'success'), [addToast]);
  const error = useCallback((message: string) => addToast(message, 'error'), [addToast]);
  const info = useCallback((message: string) => addToast(message, 'info'), [addToast]);

  const politeToasts = toasts.filter((t) => t.type !== 'error');
  const assertiveToasts = toasts.filter((t) => t.type === 'error');

  return (
    <ToastContext value={{ toast, success, error, info }}>
      {children}

      {/* Toast Live Regions (permanently mounted for screen readers) */}
      <div className="fixed bottom-[calc(1.5rem+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 z-[9999] flex flex-col gap-2.5 pointer-events-none w-full max-w-[92vw] sm:max-w-md items-center">
        <div aria-live="polite" aria-atomic="false" className="flex flex-col gap-2.5 w-full items-center">
          {politeToasts.map((t) => (
            <ToastItem
              key={t.id}
              toast={t}
              onDismiss={dismissToast}
              onPauseTimer={pauseTimer}
              onResumeTimer={scheduleDismiss}
            />
          ))}
        </div>
        <div aria-live="assertive" aria-atomic="false" className="flex flex-col gap-2.5 w-full items-center">
          {assertiveToasts.map((t) => (
            <ToastItem
              key={t.id}
              toast={t}
              onDismiss={dismissToast}
              onPauseTimer={pauseTimer}
              onResumeTimer={scheduleDismiss}
            />
          ))}
        </div>
      </div>
    </ToastContext>
  );
}

export function useToast() {
  const context = use(ToastContext);
  if (!context) {
    throw new Error('useToast deve ser usado dentro de um ToastProvider');
  }
  return context;
}
