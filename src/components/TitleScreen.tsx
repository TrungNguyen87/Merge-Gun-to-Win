import { useState } from 'react';
import { Music, Volume2, VolumeX } from 'lucide-react';
import { getBiomeForStage } from '../game/data';
import type { GameSnapshot } from '../game/types';

interface TitleScreenProps {
  snapshot: GameSnapshot;
  hasSavedRun: boolean;
  /** the cover is being turned */
  leaving: boolean;
  onPlay: () => void;
  onNewRun: () => void;
  onToggleMute: () => void;
  onToggleMusic: () => void;
}

/** Fat lettering with an ink contour and a solid drop shadow. */
function Letters({ x, y, size, fill, children }: { x: number; y: number; size: number; fill: string; children: string }) {
  const text = { x, y, fontSize: size, fontFamily: 'var(--font-comic)', letterSpacing: size * 0.012 };
  return (
    <>
      <text {...text} x={x + 9} y={y + 10} fill="var(--color-ink)" stroke="var(--color-ink)" strokeWidth={26} strokeLinejoin="round">
        {children}
      </text>
      <text {...text} fill={fill} stroke="var(--color-ink)" strokeWidth={24} strokeLinejoin="round" paintOrder="stroke">
        {children}
      </text>
      <text {...text} fill="url(#cover-dots)" aria-hidden="true">
        {children}
      </text>
    </>
  );
}

function Masthead() {
  return (
    <svg viewBox="2 0 566 384" className="masthead" role="img" aria-label="Merge Gun 100: Villain Hunt">
      <defs>
        <pattern id="cover-dots" width="13" height="13" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <circle cx="6.5" cy="6.5" r="3.1" fill="#ff8a1f" fillOpacity="0.55" />
        </pattern>
      </defs>
      <g transform="rotate(-4 285 190)">
        <Letters x={22} y={166} size={186} fill="#ffc928">
          MERGE
        </Letters>
        <Letters x={30} y={310} size={170} fill="#ffc928">
          GUN
        </Letters>
        <g transform="translate(318 142) scale(2.35 2.05)">
          <polygon points="50,2 60,20 77,8 77,28 98,28 86,44 99,58 80,63 84,84 65,75 53,96 43,77 24,88 25,67 3,64 17,49 4,32 25,30 27,10 42,22" fill="var(--color-pop-red)" stroke="var(--color-ink)" strokeWidth={4} strokeLinejoin="round" />
        </g>
        <text x={436} y={288} textAnchor="middle" fontSize={118} fontFamily="var(--font-comic)" fill="#fff6e3" stroke="var(--color-ink)" strokeWidth={17} strokeLinejoin="round" paintOrder="stroke">
          100
        </text>
        <g transform="translate(34 322)">
          <path d="M0 6 398 0l-8 46L10 50z" fill="var(--color-ink)" />
          <text x={199} y={39} textAnchor="middle" fontSize={39} letterSpacing={7} fontFamily="var(--font-comic)" fill="#fff6e3">
            VILLAIN HUNT
          </text>
        </g>
      </g>
    </svg>
  );
}

export function TitleScreen({ snapshot, hasSavedRun, leaving, onPlay, onNewRun, onToggleMute, onToggleMusic }: TitleScreenProps) {
  const [asking, setAsking] = useState(false);
  return (
    <div className="cover" data-leaving={leaving || undefined}>
      <Masthead />
      <div className="cover-foot">
        {asking ? (
          <div className="sheet flex w-full max-w-sm flex-col gap-3 p-4">
            <p className="text-[15px] font-semibold leading-snug">
              Start a new run? This erases stage {snapshot.localStage}
              {snapshot.world === 2 ? ' of World 2' : ''}, your guns, gems and rebirths.
            </p>
            <div className="flex gap-2">
              <button type="button" className="btn btn-red h-11 flex-1 text-xl" onClick={onNewRun}>
                Erase and start
              </button>
              <button type="button" className="btn h-11 flex-1 text-xl" onClick={() => setAsking(false)} autoFocus>
                Keep my run
              </button>
            </div>
          </div>
        ) : (
          <>
            <button type="button" className="btn btn-yellow play" onClick={onPlay} disabled={leaving}>
              {hasSavedRun ? 'Continue' : 'Play'}
              {hasSavedRun && (
                <small>
                  {snapshot.world === 2 ? 'World 2, stage' : 'Stage'} {snapshot.localStage}: {getBiomeForStage(snapshot.stage).name}
                </small>
              )}
            </button>
            <div className="flex items-center gap-2">
              {hasSavedRun && (
                <button type="button" className="btn h-11 px-4 text-xl" onClick={() => setAsking(true)}>
                  New run
                </button>
              )}
              <button type="button" className="btn size-11" onClick={onToggleMute} aria-label="Sound effects and music" aria-pressed={!snapshot.muted}>
                {snapshot.muted ? <VolumeX className="size-5" strokeWidth={2.8} /> : <Volume2 className="size-5" strokeWidth={2.8} />}
              </button>
              <button type="button" className={`btn size-11 ${snapshot.music ? '' : 'opacity-60'}`} onClick={onToggleMusic} aria-label="Music" aria-pressed={snapshot.music}>
                <Music className="size-5" strokeWidth={2.8} />
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

