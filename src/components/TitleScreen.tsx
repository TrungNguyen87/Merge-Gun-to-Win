import { Play, RotateCcw } from 'lucide-react';

interface TitleScreenProps {
  hasSavedRun: boolean;
  savedStage: number;
  highestTier: number;
  onPlay: () => void;
  onNewRun: () => void;
}

export function TitleScreen({
  hasSavedRun,
  savedStage,
  highestTier,
  onPlay,
  onNewRun,
}: TitleScreenProps) {
  return (
    <div className="fixed inset-0 z-40 flex flex-col items-center justify-center p-6 pointer-events-auto">
      {/* Measured scrim keeping live animated arena visible behind */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#090d16]/75 via-[#090d16]/60 to-[#090d16]/88" />

      <div className="relative z-10 flex flex-col items-center text-center max-w-xl w-full">
        {/* Bespoke comic-tactical inline SVG title lockup */}
        <div className="w-full max-w-[460px] mb-5">
          <svg
            viewBox="0 0 460 156"
            className="w-full h-auto drop-shadow-[0_14px_30px_rgba(0,0,0,0.75)]"
            role="img"
            aria-label="Merge Gun 100: Villain Hunt"
          >
            <defs>
              <linearGradient id="mgTitleGold" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#fde68a" />
                <stop offset="55%" stopColor="#f59e0b" />
                <stop offset="100%" stopColor="#d97706" />
              </linearGradient>
              <linearGradient id="mgTitleSky" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#38bdf8" />
                <stop offset="100%" stopColor="#818cf8" />
              </linearGradient>
            </defs>

            {/* Tactical chevron frame */}
            <path
              d="M28 24 L432 24 L444 38 L444 120 L422 136 L38 136 L16 120 L16 38 Z"
              fill="#0b1222"
              fillOpacity="0.88"
              stroke="#38bdf8"
              strokeWidth="2.5"
            />
            <path d="M28 32 H432" stroke="#1e293b" strokeWidth="1.5" />
            <path d="M38 128 H422" stroke="#f59e0b" strokeWidth="1.5" strokeOpacity="0.55" />

            {/* Crosshair emblem marks */}
            <circle cx="44" cy="54" r="7" stroke="#f59e0b" strokeWidth="2" fill="none" />
            <line x1="34" y1="54" x2="54" y2="54" stroke="#f59e0b" strokeWidth="1.5" />
            <line x1="44" y1="44" x2="44" y2="64" stroke="#f59e0b" strokeWidth="1.5" />

            <circle cx="416" cy="54" r="7" stroke="#f43f5e" strokeWidth="2" fill="none" />
            <line x1="406" y1="54" x2="426" y2="54" stroke="#f43f5e" strokeWidth="1.5" />
            <line x1="416" y1="44" x2="416" y2="64" stroke="#f43f5e" strokeWidth="1.5" />

            {/* Main Wordmark */}
            <text
              x="230"
              y="84"
              textAnchor="middle"
              fontFamily="Barlow Condensed, sans-serif"
              fontWeight="800"
              fontSize="68"
              letterSpacing="2"
              fill="#f8fafc"
              stroke="#090d16"
              strokeWidth="6"
              paintOrder="stroke"
            >
              MERGE GUN{' '}
              <tspan fill="url(#mgTitleGold)">100</tspan>
            </text>

            {/* Sub-banner */}
            <rect x="122" y="98" width="216" height="24" rx="4" fill="url(#mgTitleSky)" fillOpacity="0.16" stroke="#38bdf8" strokeWidth="1.2" />
            <text
              x="230"
              y="115"
              textAnchor="middle"
              fontFamily="Barlow Condensed, sans-serif"
              fontWeight="700"
              fontSize="16"
              letterSpacing="5"
              fill="#bae6fd"
            >
              VILLAIN HUNT
            </text>
          </svg>
        </div>

        {/* Clean single-line campaign info when returning */}
        {hasSavedRun && (
          <div className="mb-5 text-xs font-medium text-slate-300 flex items-center gap-2">
            <span>Saved Run</span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="font-mono-num text-amber-300">Stage {savedStage}</span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="font-mono-num text-sky-300">Best T{highestTier}</span>
          </div>
        )}

        {/* Primary CTA */}
        <div className="flex flex-wrap items-center justify-center gap-3 mb-6">
          <button
            type="button"
            onClick={onPlay}
            className="h-13 px-9 rounded-lg bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-slate-950 font-display text-2xl font-extrabold tracking-wider flex items-center gap-2.5 shadow-xl shadow-amber-500/20 transition-all duration-150 whitespace-nowrap"
          >
            <Play className="w-5 h-5 fill-slate-950" />
            {hasSavedRun ? 'Continue' : 'Play'}
          </button>

          {hasSavedRun && (
            <button
              type="button"
              onClick={onNewRun}
              className="h-13 px-5 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-slate-200 font-display text-lg font-bold tracking-wide flex items-center gap-2 transition-all duration-150 whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              New Run
            </button>
          )}
        </div>

        {/* Single flat control-hint line */}
        <p className="text-xs text-slate-400 tracking-wide">
          Drag or Tap to Merge · Click Villains to Shoot · Space Buy Gun · M Merge All
        </p>
      </div>
    </div>
  );
}
