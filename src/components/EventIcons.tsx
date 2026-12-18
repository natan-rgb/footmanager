type IconProps = {
  className?: string;
};

/** Icône blessure (croix rouge). */
export function InjuryIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <span
      title="Blessure"
      aria-label="Blessure"
      className={`inline-flex shrink-0 items-center justify-center text-red-500 ${className}`}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="currentColor"
        className="h-full w-full"
        aria-hidden
      >
        <path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3z" />
      </svg>
    </span>
  );
}

/** Icône remplacement (flèches). */
export function SubIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <span
      title="Remplacement"
      aria-label="Remplacement"
      className={`inline-flex shrink-0 items-center justify-center text-sky-400 ${className}`}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-full w-full"
        aria-hidden
      >
        <path d="M7 17V7" />
        <path d="m4 10 3-3 3 3" />
        <path d="M17 7v10" />
        <path d="m14 14 3 3 3-3" />
      </svg>
    </span>
  );
}
