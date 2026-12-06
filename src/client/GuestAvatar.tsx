import type { Guest, ShirtColor } from '../shared/types';

const SHIRT_HEX: Record<ShirtColor, string> = {
  crimson: '#dc2626',
  emerald: '#10b981',
  cobalt: '#2563eb',
  gold: '#eab308',
  violet: '#7c3aed',
};

const ITEM_EMOJI: Record<Guest['item'], string> = {
  none: '',
  banana: '🍌',
  pizza: '🍕',
  duck: '🦆',
  espresso: '☕',
  briefcase: '💼',
};

export const GuestAvatar = ({ guest, size = 148 }: { guest: Guest; size?: number }) => {
  const shirt = SHIRT_HEX[guest.shirt];
  const headFill =
    guest.species === 'robot'
      ? '#94a3b8'
      : guest.species === 'alien'
        ? '#4ade80'
        : guest.species === 'duck'
          ? '#fde047'
          : guest.species === 'snoo'
            ? '#ffffff'
            : guest.species === 'cat'
              ? '#fb923c'
              : guest.skinTone;

  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 160 160" className="w-full h-full drop-shadow-md">
        {/* Spotlight halo */}
        <circle cx="80" cy="84" r="68" fill="rgba(212, 168, 83, 0.14)" />

        {/* Shoulders / Shirt */}
        <path
          d="M 28 156 C 30 118, 52 108, 80 108 C 108 108, 130 118, 132 156 Z"
          fill={shirt}
          stroke="#1e1019"
          strokeWidth="3.5"
        />
        {/* Collar V */}
        <path d="M 65 109 L 80 128 L 95 109" fill="#fdf6e3" stroke="#1e1019" strokeWidth="2.5" />

        {/* Species ears / antennae */}
        {guest.species === 'cat' && (
          <>
            <polygon points="46,56 54,28 70,48" fill={headFill} stroke="#1e1019" strokeWidth="3" />
            <polygon points="114,56 106,28 90,48" fill={headFill} stroke="#1e1019" strokeWidth="3" />
          </>
        )}
        {guest.species === 'robot' && (
          <>
            <line x1="80" y1="42" x2="80" y2="24" stroke="#1e1019" strokeWidth="4" />
            <circle cx="80" cy="21" r="6" fill="#ef4444" stroke="#1e1019" strokeWidth="2.5" />
          </>
        )}
        {guest.species === 'snoo' && (
          <>
            <circle cx="43" cy="68" r="9" fill="#ffffff" stroke="#1e1019" strokeWidth="3" />
            <circle cx="117" cy="68" r="9" fill="#ffffff" stroke="#1e1019" strokeWidth="3" />
            <path d="M 80 42 L 88 22 L 104 26" fill="none" stroke="#1e1019" strokeWidth="3.5" />
            <circle cx="106" cy="27" r="6.5" fill="#ff4500" stroke="#1e1019" strokeWidth="2.5" />
          </>
        )}

        {/* Head */}
        {guest.species === 'robot' ? (
          <rect
            x="45"
            y="42"
            width="70"
            height="64"
            rx="12"
            fill={headFill}
            stroke="#1e1019"
            strokeWidth="3.5"
          />
        ) : (
          <ellipse
            cx="80"
            cy="74"
            rx="36"
            ry="34"
            fill={headFill}
            stroke="#1e1019"
            strokeWidth="3.5"
          />
        )}

        {/* Eyes */}
        {guest.glasses === 'shades' ? (
          <>
            <rect x="49" y="61" width="27" height="17" rx="4" fill="#111827" stroke="#facc15" strokeWidth="2" />
            <rect x="84" y="61" width="27" height="17" rx="4" fill="#111827" stroke="#facc15" strokeWidth="2" />
            <line x1="76" y1="68" x2="84" y2="68" stroke="#facc15" strokeWidth="2.5" />
          </>
        ) : (
          <>
            <circle
              cx="65"
              cy="70"
              r="5"
              fill={guest.species === 'snoo' ? '#ff4500' : guest.species === 'robot' ? '#38bdf8' : '#1e1019'}
            />
            <circle
              cx="95"
              cy="70"
              r="5"
              fill={guest.species === 'snoo' ? '#ff4500' : guest.species === 'robot' ? '#38bdf8' : '#1e1019'}
            />
            {guest.species === 'alien' && <circle cx="80" cy="56" r="4.5" fill="#1e1019" />}
            {guest.glasses === 'monocle' && (
              <>
                <circle cx="95" cy="70" r="11" fill="rgba(255,255,255,0.22)" stroke="#eab308" strokeWidth="2.8" />
                <line x1="106" y1="74" x2="112" y2="105" stroke="#eab308" strokeWidth="1.8" />
              </>
            )}
          </>
        )}

        {/* Duck head feather tuft when hatless */}
        {guest.species === 'duck' && guest.hat === 'none' && (
          <path
            d="M 74 42 Q 77 25 84 35 Q 89 24 91 42"
            fill="#facc15"
            stroke="#1e1019"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Duck bill or mouth */}
        {guest.species === 'duck' ? (
          <>
            <ellipse
              cx="80"
              cy="91"
              rx="18"
              ry="8.5"
              fill="#f97316"
              stroke="#1e1019"
              strokeWidth="2.8"
            />
            <circle cx="74" cy="89" r="1.6" fill="#7c2d12" />
            <circle cx="86" cy="89" r="1.6" fill="#7c2d12" />
          </>
        ) : (
          <path d="M 68 89 Q 80 97 92 89" fill="none" stroke="#1e1019" strokeWidth="3" strokeLinecap="round" />
        )}

        {/* Mustache (lifted slightly on ducks so the orange bill stays unmistakable!) */}
        {guest.mustache && (
          <path
            d={
              guest.species === 'duck'
                ? 'M 58 80 Q 69 73 80 79 Q 91 73 102 80 Q 92 85 80 81 Q 68 85 58 80 Z'
                : 'M 55 86 Q 68 77 80 84 Q 92 77 105 86 Q 94 92 80 87 Q 66 92 55 86 Z'
            }
            fill="#291712"
            stroke="#1e1019"
            strokeWidth="1.5"
          />
        )}

        {/* Hats */}
        {guest.hat === 'tophat' && (
          <>
            <rect x="44" y="38" width="72" height="8" rx="3" fill="#18181b" stroke="#d4a853" strokeWidth="2" />
            <rect x="56" y="10" width="48" height="30" rx="3" fill="#18181b" stroke="#d4a853" strokeWidth="2" />
            <rect x="56" y="31" width="48" height="6" fill="#dc2626" />
          </>
        )}
        {guest.hat === 'crown' && (
          <polygon
            points="52,44 56,16 69,30 80,12 91,30 104,16 108,44"
            fill="#facc15"
            stroke="#92400e"
            strokeWidth="2.8"
          />
        )}
        {guest.hat === 'cap' && (
          <>
            <path d="M 48 46 C 50 22, 110 22, 112 46 Z" fill="#ef4444" stroke="#1e1019" strokeWidth="2.5" />
            <path d="M 88 43 L 128 48 L 124 53 L 84 48 Z" fill="#b91c1c" stroke="#1e1019" strokeWidth="2" />
          </>
        )}
        {guest.hat === 'beanie' && (
          <>
            <path d="M 48 48 C 50 20, 110 20, 112 48 Z" fill="#8b5cf6" stroke="#1e1019" strokeWidth="2.5" />
            <circle cx="80" cy="18" r="7" fill="#c4b5fd" stroke="#1e1019" strokeWidth="2" />
          </>
        )}
      </svg>

      {/* Held item floating badge */}
      {guest.item !== 'none' && (
        <div
          className={`absolute -bottom-1 -right-1 rounded-full bg-[#fdf6e3] border-2 border-[#d4a853] shadow-lg flex items-center justify-center ${
            size <= 96
              ? 'w-9 h-9 text-lg'
              : size <= 120
                ? 'w-10 h-10 text-xl'
                : 'w-12 h-12 text-2xl'
          }`}
          title={`Holding ${guest.item}`}
        >
          {ITEM_EMOJI[guest.item]}
        </div>
      )}
    </div>
  );
};
