type CardIconProps = {
  color: "yellow" | "red";
  className?: string;
};

/** Icône carton jaune ou rouge. */
export function CardIcon({ color, className = "" }: CardIconProps) {
  const isYellow = color === "yellow";
  return (
    <span
      title={isYellow ? "Carton jaune" : "Carton rouge"}
      aria-label={isYellow ? "Carton jaune" : "Carton rouge"}
      className={`inline-block shrink-0 rounded-[2px] border border-black/40 shadow ${
        isYellow ? "bg-yellow-400" : "bg-red-600"
      } ${className || "h-4 w-3"}`}
    />
  );
}
