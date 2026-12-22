/** A level seen from above. Built and painted the first time it scrolls into view. */
import { useEffect, useRef } from 'react';
import { getBiomeForStage } from '../game/worlds';
import type { LevelMap } from '../levels/generate';
import { paintMap, requestMap } from '../view/minimap';

interface MiniMapProps {
  level: number;
  /** the whole road, from left to right; otherwise only the first battlefield, with the squad below */
  across?: boolean;
  /** nobody has been there yet */
  sketch?: boolean;
  className?: string;
}

/** Rows of a battlefield worth showing in a small frame, twelve cells wide. */
const CROP = { from: 3, rows: 16 };

export function MiniMap({ level, across = false, sketch = false, className = '' }: MiniMapProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    let cancel = () => {};
    const eye = new IntersectionObserver(
      (entries) => {
        cancel();
        if (!entries[entries.length - 1].isIntersecting) return;
        const paint = (map: LevelMap) => {
          eye.disconnect();
          paintMap(canvas, map, getBiomeForStage(level), across ? { from: 0, rows: map.rows, unit: 12, across, sketch } : { ...CROP, unit: 10, sketch });
        };
        // The one long map on a page belongs to the level the player is looking at.
        cancel = requestMap(level, paint, across);
      },
      { rootMargin: '160px' }
    );
    eye.observe(canvas);
    return () => {
      eye.disconnect();
      cancel();
    };
  }, [level, across, sketch]);
  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
