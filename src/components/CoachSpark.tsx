"use client";

import { useEffect, useId, useState } from "react";
import { coachSparkForToday } from "@/lib/coach-spark";

/** Ballon Telstar — géométrie régulière (pentagones + hexagones), clip sphérique. */
function SparkBall({ className = "" }: { className?: string }) {
  const uid = useId().replace(/:/g, "");
  const gShine = `bs-${uid}`;
  const gShade = `bd-${uid}`;
  const gSpec = `bsp-${uid}`;
  const clip = `bc-${uid}`;

  const centerPent =
    "M50.00 38.00 L61.41 46.29 L57.05 59.71 L42.95 59.71 L38.59 46.29 Z";
  const hexes = [
    "M75.77 26.52 L74.30 40.55 L61.41 46.29 L50.00 38.00 L51.47 23.97 L64.36 18.23 Z",
    "M80.29 67.26 L66.49 70.19 L57.05 59.71 L61.41 46.29 L75.21 43.36 L84.65 53.84 Z",
    "M42.95 84.14 L35.89 71.93 L42.95 59.71 L57.05 59.71 L64.11 71.93 L57.05 84.14 Z",
    "M15.35 53.84 L24.79 43.36 L38.59 46.29 L42.95 59.71 L33.51 70.19 L19.71 67.26 Z",
    "M35.64 18.23 L48.53 23.97 L50.00 38.00 L38.59 46.29 L25.70 40.55 L24.23 26.52 Z",
  ];
  const outerPents = [
    "M65.36 28.86 L62.01 18.58 L70.76 12.22 L79.51 18.58 L76.17 28.86 Z",
    "M74.85 58.07 L83.60 51.72 L92.35 58.07 L89.01 68.36 L78.19 68.36 Z",
    "M50.00 76.13 L58.75 82.48 L55.41 92.77 L44.59 92.77 L41.25 82.48 Z",
    "M25.15 58.07 L21.81 68.36 L10.99 68.36 L7.65 58.07 L16.40 51.72 Z",
    "M34.64 28.86 L23.83 28.86 L20.49 18.58 L29.24 12.22 L37.99 18.58 Z",
  ];

  return (
    <svg
      viewBox="0 0 100 100"
      className={className}
      aria-hidden
      focusable="false"
    >
      <defs>
        <radialGradient id={gShine} cx="32%" cy="28%" r="70%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="45%" stopColor="#f4f6f8" />
          <stop offset="100%" stopColor="#c5ccd6" />
        </radialGradient>
        <radialGradient id={gShade} cx="68%" cy="72%" r="60%">
          <stop offset="0%" stopColor="#000" stopOpacity="0" />
          <stop offset="100%" stopColor="#000" stopOpacity="0.32" />
        </radialGradient>
        <radialGradient id={gSpec} cx="30%" cy="24%" r="28%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <clipPath id={clip}>
          <circle cx="50" cy="50" r="46" />
        </clipPath>
      </defs>

      <circle cx="50" cy="50" r="48" fill="rgba(60,224,173,0.14)" />

      <g clipPath={`url(#${clip})`}>
        <circle cx="50" cy="50" r="46" fill={`url(#${gShine})`} />
        <path d={centerPent} fill="#11151a" />
        {outerPents.map((d) => (
          <path key={d} d={d} fill="#11151a" />
        ))}
        {hexes.map((d) => (
          <path
            key={d}
            d={d}
            fill="none"
            stroke="#11151a"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
        ))}
        <path
          d={centerPent}
          fill="none"
          stroke="#11151a"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
        <circle cx="50" cy="50" r="46" fill={`url(#${gShade})`} />
        <circle cx="50" cy="50" r="46" fill={`url(#${gSpec})`} />
      </g>

      <circle
        cx="50"
        cy="50"
        r="46"
        fill="none"
        stroke="rgba(17,21,26,0.4)"
        strokeWidth="1.5"
      />
    </svg>
  );
}

/** Phrase du jour — date lue seulement après mount (évite écran blanc Next). */
export function CoachSpark({ discreet = false }: { discreet?: boolean }) {
  const [line, setLine] = useState<string | null>(null);

  useEffect(() => {
    setLine(coachSparkForToday(new Date()));
  }, []);

  if (discreet) {
    return (
      <aside
        className="coach-spark flex items-center gap-2.5 rounded-xl border border-[var(--line)]/80 px-3 py-2"
        aria-label="Phrase du coach"
      >
        <SparkBall
          className="coach-spark-ball-face h-5 w-5 shrink-0 opacity-80"
        />
        <p
          className={`min-w-0 flex-1 text-sm leading-snug text-[var(--mist)] ${
            line ? "" : "opacity-40"
          }`}
        >
          <span className="mr-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--turf-bright)]/75">
            Phrase
          </span>
          {line ?? "…"}
        </p>
      </aside>
    );
  }

  return (
    <aside
      className="coach-spark relative overflow-hidden rounded-2xl border border-[var(--turf-bright)]/25 bg-[var(--turf)]/10 px-4 py-3.5 sm:px-5 sm:py-4"
      aria-label="Phrase du coach"
    >
      <div className="coach-spark-glow" aria-hidden />
      <div
        className="coach-spark-stage pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 sm:right-5"
        aria-hidden
      >
        <span className="coach-spark-shadow" />
        <div className="coach-spark-ball">
          <SparkBall className="coach-spark-ball-face h-7 w-7 sm:h-8 sm:w-8" />
        </div>
      </div>
      <p className="relative text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--turf-bright)]">
        Phrase du jour
      </p>
      <p
        className={`relative mt-1.5 max-w-[34rem] pr-12 font-[family-name:var(--font-display)] text-lg leading-snug tracking-wide text-white sm:max-w-[40rem] sm:pr-14 sm:text-xl ${
          line ? "" : "opacity-40"
        }`}
      >
        {line ?? "…"}
      </p>
    </aside>
  );
}
