export const VelvetRopeDivider = ({ className = '' }: { className?: string }) => (
  <svg
    viewBox="0 0 320 22"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`w-full h-4 shrink-0 ${className}`}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="velvetCord" x1="0" y1="0" x2="320" y2="0" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#881337" />
        <stop offset="30%" stopColor="#e11d48" />
        <stop offset="50%" stopColor="#fb7185" />
        <stop offset="70%" stopColor="#e11d48" />
        <stop offset="100%" stopColor="#881337" />
      </linearGradient>
      <linearGradient id="brassCap" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#fde68a" />
        <stop offset="50%" stopColor="#d4a853" />
        <stop offset="100%" stopColor="#854d0e" />
      </linearGradient>
    </defs>
    {/* Draped velvet rope */}
    <path
      d="M18 7 Q160 22 302 7"
      stroke="rgba(0,0,0,0.45)"
      strokeWidth="6"
      strokeLinecap="round"
    />
    <path d="M18 6 Q160 20 302 6" stroke="url(#velvetCord)" strokeWidth="4.5" strokeLinecap="round" />
    <path
      d="M24 5.5 Q160 18 296 5.5"
      stroke="rgba(255,228,230,0.35)"
      strokeWidth="1"
      strokeLinecap="round"
    />
    {/* Left & Right Brass Stanchion Caps */}
    <circle cx="14" cy="7" r="5.5" fill="url(#brassCap)" stroke="#451a03" strokeWidth="1" />
    <circle cx="12.5" cy="5.5" r="1.4" fill="#fef3c7" opacity="0.85" />
    <circle cx="306" cy="7" r="5.5" fill="url(#brassCap)" stroke="#451a03" strokeWidth="1" />
    <circle cx="304.5" cy="5.5" r="1.4" fill="#fef3c7" opacity="0.85" />
  </svg>
);

export const BrassClipboardClip = () => (
  <div className="pointer-events-none absolute -top-3.5 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center">
    <div className="w-8 h-3 rounded-t-full border-2 border-[#7c5617] bg-[#d4a853] shadow-inner" />
    <div className="brass-clip -mt-1 w-28 h-5 rounded-md border border-[#5c3d0e] flex items-center justify-between px-3">
      <span className="w-1.5 h-1.5 rounded-full bg-[#4a2f08]/75 shadow-[0_1px_0_rgba(255,250,220,0.7)]" />
      <span className="font-stamp text-[8px] font-black tracking-[0.22em] text-[#3d2506] uppercase">
        DOOR LIST
      </span>
      <span className="w-1.5 h-1.5 rounded-full bg-[#4a2f08]/75 shadow-[0_1px_0_rgba(255,250,220,0.7)]" />
    </div>
  </div>
);
