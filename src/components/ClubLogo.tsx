type ClubLogoProps = {
  src?: string | null;
  alt?: string;
  size?: "sm" | "md" | "lg" | "hero";
  className?: string;
};

const SIZE = {
  sm: "h-8 w-8",
  md: "h-14 w-14",
  lg: "h-24 w-24",
  /** Aligné sur le titre FootManager de l’accueil */
  hero: "h-[3.25rem] w-[3.25rem] sm:h-[4.5rem] sm:w-[4.5rem] lg:h-[5.5rem] lg:w-[5.5rem]",
} as const;

/** Affiche le logo du club, ou un placeholder. */
export function ClubLogo({
  src,
  alt = "Logo du club",
  size = "md",
  className = "",
}: ClubLogoProps) {
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={alt}
        className={`${SIZE[size]} shrink-0 rounded-full border border-white/20 object-contain bg-white ${className}`}
      />
    );
  }

  return (
    <span
      aria-label="Pas de logo"
      className={`inline-flex shrink-0 items-center justify-center rounded-full border border-dashed border-white/25 bg-[var(--ink)] text-[var(--mist)] ${SIZE[size]} ${className}`}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-1/2 w-1/2"
        aria-hidden
      >
        <circle cx="12" cy="12" r="10" />
        <path d="M12 8v8" />
        <path d="M8 12h8" />
      </svg>
    </span>
  );
}
