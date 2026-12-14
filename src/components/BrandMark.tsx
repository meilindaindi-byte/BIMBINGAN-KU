interface BrandMarkProps {
  inverted?: boolean;
  size?: 'sm' | 'md';
}

export function BrandMark({ inverted = false, size = 'md' }: BrandMarkProps) {
  const iconBox = size === 'sm' ? 'h-8 w-8' : 'h-9 w-9';
  const textSize = size === 'sm' ? 'text-base' : 'text-lg';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <span
        className={`${iconBox} inline-flex items-center justify-center rounded-lg ${
          inverted ? 'bg-sky-500/20 text-sky-300 border border-sky-400/30' : 'bg-[#0B1F3A] text-white'
        }`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9">
          <rect x="3.5" y="4.5" width="17" height="16" rx="2.5" />
          <path d="M8 2.5v4M16 2.5v4M3.5 9.5h17" strokeLinecap="round" />
          <path d="M8.5 14.5l2.2 2.2 4.8-4.7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span
        className={`font-display ${textSize} font-bold tracking-tight ${
          inverted ? 'text-white' : 'text-[#0B1F3A]'
        }`}
      >
        BIMBINGAN-KU
      </span>
    </span>
  );
}
