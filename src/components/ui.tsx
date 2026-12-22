/** Shared building blocks of the comic interface. */
import { useEffect, useReducer, useRef } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { X } from 'lucide-react';
import { STAR } from '../game/data';
import { ThumbSpec, peekThumb, requestThumb } from '../view/thumbs';
import { Star } from './icons';

/** Adds CSS custom properties without a cast at every call. */
export const vars = (v: Record<`--${string}`, string | number>) => v as CSSProperties;

/** Picture of a model. Shows nothing until it is ready, which takes a moment the first time only. */
export function Thumb({ spec, alt = '', className = '', hidden = false }: { spec: ThumbSpec; alt?: string; className?: string; hidden?: boolean }) {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const url = peekThumb(spec);
  const missing = url === undefined;
  const latest = useRef(spec);
  latest.current = spec;
  const key = Object.values(spec).join();
  useEffect(() => {
    if (!missing) return;
    let mounted = true;
    requestThumb(latest.current, () => mounted && redraw());
    return () => {
      mounted = false;
    };
  }, [key, missing]);
  if (!url) return <span className={className} aria-hidden="true" />;
  // Things the player has not met yet appear as a shadow.
  return <img src={url} alt={hidden ? '' : alt} draggable={false} className={`object-contain ${hidden ? 'opacity-45 brightness-0' : ''} ${className}`} />;
}

/** A page laid on top of the game. Built on <dialog>, which brings the focus trap and the Escape key; mark the button that Enter should press with `data-first`. */
export function Sheet({
  title,
  onClose,
  children,
  className = 'max-w-md',
  tone = 'var(--color-pop-yellow)',
  aside,
}: {
  title: string;
  /** leave out for pages that ask for a decision */
  onClose?: () => void;
  children: ReactNode;
  className?: string;
  tone?: string;
  aside?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    (el.querySelector<HTMLElement>('[data-first]') ?? el).focus();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      tabIndex={-1}
      className={`sheet-page ${className}`}
      onCancel={(e) => {
        e.preventDefault();
        onClose?.();
      }}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="sheet flex max-h-full min-h-0 flex-col">
        <header className="dots flex shrink-0 items-center gap-3 overflow-hidden border-b-[3px] border-ink px-4 py-2" style={{ ...vars({ '--dots': 'rgb(26 20 35 / 0.14)', '--dots-h': '100%' }), background: tone }}>
          <h2 className="font-comic text-[28px] leading-none tracking-wide">{title}</h2>
          <div className="ml-auto flex items-center gap-2">
            {aside}
            {onClose && (
              <button type="button" onClick={onClose} aria-label="Close" className="btn size-9">
                <X className="size-5" strokeWidth={3.4} />
              </button>
            )}
          </div>
        </header>
        {children}
      </div>
    </dialog>
  );
}

/** Number with its picture, printed on a small paper label. */
export function Chip({ icon, children, label, className = '' }: { icon: ReactNode; children: ReactNode; label: string; className?: string }) {
  return (
    <span className={`chip ${className}`} title={label}>
      {icon}
      <span className="sr-only">{label}: </span>
      {children}
    </span>
  );
}

const STAR_BITS = [STAR.done, STAR.wall, STAR.time];

/** The three stars of a level: beaten, barricade kept, finished in time. */
export function Stars({ bits, className = '' }: { bits: number; className?: string }) {
  const count = STAR_BITS.filter((b) => bits & b).length;
  return (
    <span className={`stars ${className}`} role="img" aria-label={`${count} of 3 stars`}>
      {STAR_BITS.map((b) => (
        <Star key={b} className={bits & b ? 'is-won' : ''} />
      ))}
    </span>
  );
}

const BURST = (() => {
  const pts: string[] = [];
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    const r = i % 2 ? 33 : 47 - ((i * 7) % 5);
    pts.push(`${(50 + Math.cos(a) * r).toFixed(1)},${(50 + Math.sin(a) * r).toFixed(1)}`);
  }
  return pts.join(' ');
})();

/** The jagged star every comic hits things with. */
export function Burst({ fill, className = '' }: { fill: string; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <polygon points={BURST} fill={fill} stroke="var(--color-ink)" strokeWidth={3.5} strokeLinejoin="round" />
    </svg>
  );
}

/** Calls `act` on press and keeps calling it while held, until it reports that nothing happened. */
export function useHold(act: () => boolean | void) {
  const latest = useRef(act);
  latest.current = act;
  const timer = useRef(0);
  const stop = () => {
    window.clearTimeout(timer.current);
    timer.current = 0;
  };
  useEffect(() => stop, []);
  const repeat = (wait: number) => {
    timer.current = window.setTimeout(() => {
      if (latest.current() === false) return stop();
      repeat(Math.max(70, wait * 0.82));
    }, wait);
  };
  return {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      stop();
      if (latest.current() !== false) repeat(380);
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    // Keyboard and assistive technology arrive as a click without a pointer press.
    onClick: (e: React.MouseEvent) => {
      if (e.detail === 0) latest.current();
    },
  };
}
