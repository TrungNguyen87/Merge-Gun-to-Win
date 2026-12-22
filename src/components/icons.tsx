/** Small ink-outlined pictures, drawn to sit next to the comic lettering. */
import type { ReactNode } from 'react';
import { INK } from '../view/kit';

interface IconProps {
  className?: string;
}

function icon(content: ReactNode) {
  return function Icon({ className = 'size-6' }: IconProps) {
    return (
      <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} fill="none" stroke={INK} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
        {content}
      </svg>
    );
  };
}

export const Coin = icon(
  <>
    <circle cx="16" cy="16" r="12.5" fill="#ffc928" />
    <circle cx="16" cy="16" r="8.4" stroke="#e08a00" strokeWidth="2" />
    <path d="m16 10.6 1.7 3.5 3.8.5-2.8 2.7.7 3.8-3.4-1.8-3.4 1.8.7-3.8-2.8-2.7 3.8-.5z" fill="#fff6d0" stroke="none" />
  </>
);

export const Gem = icon(
  <>
    <path d="M9 5h14l6 8-13 15L3 13z" fill="#a66bff" />
    <path d="M9 5h14l-3 8h-8z" fill="#e3d0ff" stroke="none" />
    <path d="m12 13 4 15 4-15z" fill="#c9a6ff" stroke="none" />
    <path d="M9 5h14l6 8-13 15L3 13zM3 13h26M9 5l3 8 4 15 4-15 3-8" strokeWidth="1.8" />
    <path d="M9 5h14l6 8-13 15L3 13z" />
  </>
);

export const Bolt = icon(<path d="M18.5 2.5 6 18h7.5L11 29.5 26 13h-8z" fill="#ffc928" />);

export const Skull = icon(
  <>
    <path d="M16 3C8.7 3 4 7.9 4 14.2c0 4 1.9 6.7 4.5 8.3V28h15v-5.5c2.6-1.6 4.5-4.3 4.5-8.3C28 7.9 23.3 3 16 3z" fill="#fff6e3" />
    <circle cx="11.3" cy="14.8" r="3.3" fill={INK} stroke="none" />
    <circle cx="20.7" cy="14.8" r="3.3" fill={INK} stroke="none" />
    <path d="m16 18.5-1.3 2.3h2.6z" fill={INK} strokeWidth="1" />
    <path d="M13.2 24.5V28M18.8 24.5V28" strokeWidth="2" />
  </>
);

export const Airstrike = icon(
  <g transform="rotate(38 16 16)">
    <path d="M12.3 9.5 9 2.8h14l-3.3 6.7z" fill="#ffc928" />
    <path d="M16 30c-4.6-3-6.8-7.2-6.8-11.8 0-3.5 1.3-6.6 3-8.7h7.6c1.7 2.1 3 5.2 3 8.7C22.8 22.8 20.6 27 16 30z" fill="#ff5648" />
    <path d="M9.5 16.5h13" stroke="#fff6e3" strokeWidth="2.6" />
  </g>
);

export const Overdrive = icon(
  <>
    <path d="M17.5 2c.8 5.4 8 8.3 8 16.3A9.4 9.4 0 0 1 16 28a9.4 9.4 0 0 1-9.5-9.7c0-4 2-6.6 3.9-8.8.4 2 1.3 3.2 2.6 3.9C12.9 9.2 14.3 5 17.5 2z" fill="#ff7a2a" />
    <path d="M16.2 25.3c-2.9 0-4.9-2-4.9-4.7 0-2.4 1.7-3.9 2.9-5.9.9 1.5 1.5 2 2.6 2.3.5-1 .5-1.5.4-2.6 2.4 1.5 3.9 3.7 3.9 6.2 0 2.7-2 4.7-4.9 4.7z" fill="#ffe14a" stroke="none" />
  </>
);

const FLAKE = 'M16 3v26M4.7 9.5l22.6 13M27.3 9.5l-22.6 13M12 5l4 4 4-4M12 27l4-4 4 4M4 14.7l5.4-1.5L8 7.7M28 17.3l-5.4 1.5L24 24.3M24 7.7l-1.4 5.5 5.4 1.5M8 24.3l1.4-5.5L4 17.3';
export const FreezeFrame = icon(
  <>
    <path d={FLAKE} strokeWidth="6.4" />
    <path d={FLAKE} stroke="#d8f7ff" strokeWidth="2.6" />
  </>
);

export const Bullet = icon(
  <g transform="rotate(42 16 16)">
    <path d="M10.5 14c0-5.5 2.4-9.3 5.5-11.5 3.1 2.2 5.5 6 5.5 11.5z" fill="#ff8a4a" />
    <path d="M10.5 14h11v12.5h-11z" fill="#ffc928" />
    <path d="M9.5 26.5h13v3.3h-13z" fill="#ffe38a" />
  </g>
);

export const Supply = icon(
  <>
    <path d="M4 13h24v15H4z" fill="#d99a52" />
    <path d="M4 13h24v5H4z" fill="#f0b86c" />
    <path d="M13 13h6v9h-6z" fill="#fff6e3" />
    <circle cx="10.5" cy="7.5" r="5" fill="#ffc928" />
    <circle cx="20.5" cy="7.5" r="5" fill="#ffc928" />
  </>
);

export const Barricade = icon(
  <>
    <path d="M7 4h5v25H7zM20 4h5v25h-5z" fill="#9c6233" />
    <path d="M2.5 7.5h27V14h-27z" fill="#f0b86c" />
    <path d="M2.5 18h27v6.5h-27z" fill="#d99a52" />
    <path d="M9.5 10.7h.01M22.5 10.7h.01M9.5 21.2h.01M22.5 21.2h.01" strokeWidth="2.8" />
  </>
);

export const Crosshair = icon(
  <>
    <circle cx="16" cy="16" r="10.5" strokeWidth="6.4" />
    <circle cx="16" cy="16" r="10.5" stroke="#ff5648" strokeWidth="2.8" />
    <path d="M16 2v7M16 23v7M2 16h7M23 16h7" strokeWidth="3" />
    <circle cx="16" cy="16" r="2.6" fill="#ff5648" strokeWidth="1.8" />
  </>
);

export const Tag = icon(
  <>
    <path d="M4 5.5 16.5 4 29 16.5 17 28.5 4.5 16z" fill="#5fd0f5" />
    <circle cx="10.8" cy="10.8" r="2.5" fill="#fff6e3" />
    <path d="m15 20 5-5" strokeWidth="2.6" />
  </>
);

export const Upgrade = icon(<path d="M16 3 29 16h-7v5H10v-5H3zM10 24.5h12V29H10z" fill="#4cd067" />);

export const Pistol = icon(
  <>
    <path d="M7.5 17h8.5l-3 12H4.5z" fill="#d1763a" />
    <path d="M16 17h6.5c0 4-2.5 5.8-7.8 5.8" fill="none" />
    <path d="M3 7.5h26V16H3z" fill="#aab6d6" />
    <path d="M3 7.5h26v3.2H3z" fill="#dde5f7" stroke="none" />
    <path d="M3 7.5h26V16H3zM24 5v2.5M8 11v2M11.5 11v2" />
  </>
);

export const Mask = icon(
  <>
    <path d="M6 15C6 8 10 4 16 4s10 4 10 11-4 14-10 14S6 22 6 15z" fill="#f2b98a" />
    <path d="M5.5 12.5 7 4.5l4.6 2.8L16 2l4.4 5.3L25 4.5l1.5 8c-6-2.6-15-2.6-21 0z" fill="#ffc928" />
    <path d="M5.6 14.2c3.4-1.7 7.4-1.5 10.4.4 3-1.9 7-2.1 10.4-.4-.2 4.4-2.6 6.3-5.4 6.3-2.4 0-4-1.3-5-3-1 1.7-2.6 3-5 3-2.8 0-5.2-1.9-5.4-6.3z" fill="#ff5648" />
    <path d="M10.6 16.6h.01M21.4 16.6h.01" stroke="#fff6e3" strokeWidth="3.6" />
    <path d="M13.4 25c1.7.7 3.5.7 5.2 0" strokeWidth="2" />
  </>
);

export const Sectors = icon(
  <>
    <path d="m3 8 8-4 10 4 8-4v20l-8 4-10-4-8 4z" fill="#8fe0a0" />
    <path d="m11 4 10 4v20l-10-4z" fill="#4cd067" />
    <path d="M7 19c3-4 6 1 9-3" strokeWidth="2.2" strokeDasharray="2 3.4" />
    <path d="M22.5 17c-3-3.4-4-5-4-6.8a4 4 0 0 1 8 0c0 1.8-1 3.4-4 6.8z" fill="#ff5648" />
  </>
);

export const Bag = icon(
  <>
    <path d="M4.5 11.5h23L25.5 29h-19z" fill="#ff6a5c" />
    <path d="M10.5 15.5V9a5.5 5.5 0 0 1 11 0v6.5" />
    <path d="M8 24.5h16" stroke="#ffd3cc" strokeWidth="2" />
  </>
);

const LOOP = 'M26.3 17.5A10.5 10.5 0 1 1 22.5 8';
export const Rebirth = icon(
  <>
    <path d={LOOP} strokeWidth="8.4" />
    <path d="M27.8 2.8v11.4H16.4z" fill="#b79bff" />
    <path d={LOOP} stroke="#b79bff" strokeWidth="3.8" />
  </>
);

export const Star = icon(<path d="m16 2.6 4.1 8.6 9.4 1.3-6.9 6.5 1.7 9.4-8.3-4.6-8.3 4.6 1.7-9.4-6.9-6.5 9.4-1.3z" fill="currentColor" />);
