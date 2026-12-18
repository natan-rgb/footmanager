type BrandNameProps = {
  className?: string;
};

/** Affiche FootManager. */
export function BrandName({ className }: BrandNameProps) {
  return (
    <span
      className={`font-[family-name:var(--font-brand)] font-bold tracking-[0.02em] ${className ?? ""}`}
    >
      FootManager
    </span>
  );
}
