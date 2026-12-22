import { getGunStats } from '../game/data';

interface WeaponSvgProps {
  tier: number;
  className?: string;
}

/**
 * Crisp comic-tactical SVG weapon silhouettes that evolve visually with tier.
 * Outlined in deep slate ink (#090d16) with tier-colored energy/anodized bands.
 */
export function WeaponSvg({ tier, className = 'w-full h-full' }: WeaponSvgProps) {
  const stats = getGunStats(tier);
  const { color, accent, silhouette, style } = stats;
  const ink = '#090d16';
  const metal = '#334155';
  const metalDark = '#1e293b';

  return (
    <svg
      viewBox="0 0 88 56"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Subtle angled silhouette drop */}
      <g transform="translate(4, 2) rotate(-14 40 28)">
        {style === 'rail' ? (
          <>
            {/* Railgun / Beam Cannon */}
            <rect x="6" y="25" width="16" height="15" rx="2" fill={metalDark} stroke={ink} strokeWidth="2.4" />
            <path d="M18 16 H52 L56 20 V30 L52 34 H18 Z" fill={metal} stroke={ink} strokeWidth="2.4" strokeLinejoin="round" />
            {/* Twin Magnetic Rails */}
            <rect x="46" y="13" width="32" height="6" rx="1.5" fill={metalDark} stroke={ink} strokeWidth="2.2" />
            <rect x="46" y="29" width="32" height="6" rx="1.5" fill={metalDark} stroke={ink} strokeWidth="2.2" />
            {/* Plasma Core */}
            <rect x="48" y="21" width="26" height="6" rx="2" fill={color} />
            <rect x="52" y="22.8" width="20" height="2.4" rx="1" fill={accent} />
            {/* Scope */}
            <rect x="24" y="10" width="16" height="6" rx="1.5" fill={color} stroke={ink} strokeWidth="2" />
            <circle cx="40" cy="13" r="2.2" fill={accent} />
          </>
        ) : style === 'spread' ? (
          <>
            {/* Riot / Arc Shotgun */}
            <path d="M4 22 L18 19 V31 L6 36 Z" fill={metalDark} stroke={ink} strokeWidth="2.4" strokeLinejoin="round" />
            <rect x="18" y="16" width="34" height="15" rx="2" fill={metal} stroke={ink} strokeWidth="2.4" />
            <rect x="46" y="14" width="28" height="7" rx="1.5" fill={metalDark} stroke={ink} strokeWidth="2.2" />
            <rect x="46" y="23" width="24" height="7" rx="1.5" fill={color} stroke={ink} strokeWidth="2.2" />
            {/* Pump ribs */}
            <line x1="52" y1="23" x2="52" y2="30" stroke={ink} strokeWidth="2" />
            <line x1="58" y1="23" x2="58" y2="30" stroke={ink} strokeWidth="2" />
            <line x1="64" y1="23" x2="64" y2="30" stroke={ink} strokeWidth="2" />
            {/* Accent top rail */}
            <rect x="22" y="18.5" width="18" height="3.5" rx="1" fill={accent} />
            <rect x="24" y="30" width="10" height="11" rx="2" fill={metalDark} stroke={ink} strokeWidth="2.2" />
          </>
        ) : style === 'burst' || silhouette >= 3 ? (
          <>
            {/* Tactical Carbine / SMG / Minigun */}
            <path d="M6 21 L18 19 V30 L8 35 Z" fill={metalDark} stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
            {/* Body */}
            <rect x="18" y="15" width="38" height="16" rx="2.5" fill={metal} stroke={ink} strokeWidth="2.4" />
            {/* Tier band */}
            <rect x="22" y="18" width="26" height="5" rx="1.2" fill={color} />
            <rect x="24" y="19" width="16" height="2" rx="1" fill={accent} />
            {/* Twin / Heavy Barrel */}
            <rect x="55" y="16.5" width="21" height="5.5" rx="1.2" fill={metalDark} stroke={ink} strokeWidth="2" />
            {tier >= 6 && (
              <rect x="55" y="23.5" width="18" height="5" rx="1.2" fill={metalDark} stroke={ink} strokeWidth="2" />
            )}
            {/* Mag & Grip */}
            <path d="M38 30 L44 30 L42 43 L35 42 Z" fill={color} stroke={ink} strokeWidth="2" strokeLinejoin="round" />
            <rect x="23" y="30" width="9" height="12" rx="1.8" fill={metalDark} stroke={ink} strokeWidth="2.2" />
            {/* Sight */}
            <rect x="26" y="10" width="14" height="5" rx="1.2" fill={metalDark} stroke={ink} strokeWidth="2" />
            <rect x="30" y="11" width="6" height="2.6" rx="0.8" fill={accent} />
          </>
        ) : (
          <>
            {/* Crisp Sidearm / Heavy Pistol */}
            <path d="M22 25 L34 25 L31 44 H19 Z" fill={metalDark} stroke={ink} strokeWidth="2.5" strokeLinejoin="round" />
            <rect x="19" y="14" width="44" height="14" rx="2.5" fill={metal} stroke={ink} strokeWidth="2.5" />
            {/* Slide accent */}
            <rect x="23" y="17" width="32" height="5" rx="1" fill={color} />
            <rect x="25" y="18.2" width="16" height="2" rx="0.8" fill={accent} />
            {/* Muzzle */}
            <rect x="62" y="16.5" width="11" height="7.5" rx="1.2" fill={metalDark} stroke={ink} strokeWidth="2.2" />
            {/* Trigger guard */}
            <path d="M34 28 H42 V33 H34" stroke={ink} strokeWidth="2.2" fill="none" strokeLinejoin="round" />
            {/* Sight */}
            <rect x="22" y="10.5" width="4" height="3.5" fill={accent} stroke={ink} strokeWidth="1.5" />
            <rect x="57" y="10.5" width="3.5" height="3.5" fill={accent} stroke={ink} strokeWidth="1.5" />
          </>
        )}
      </g>
    </svg>
  );
}
