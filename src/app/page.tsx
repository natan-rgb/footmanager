import Link from "next/link";
import { Suspense } from "react";
import { CoachSpark } from "@/components/CoachSpark";
import { HomeDashboard } from "@/components/HomeDashboard";
import { HomeHeroBrand } from "@/components/HomeHeroBrand";
import { HomeResumeMatch } from "@/components/HomeResumeMatch";

export default function Home() {
  return (
    <div className="page-shell gap-5 sm:gap-8">
      <section className="relative overflow-hidden rounded-[1.5rem] border border-[var(--line)] shadow-[var(--shadow-panel)] sm:rounded-[1.85rem]">
        <div
          className="absolute inset-0 transition-[background] duration-700"
          style={{ background: "var(--club-bg)" }}
          aria-hidden
        />
        <div
          className="pointer-events-none absolute inset-0 opacity-70"
          style={{
            background:
              "radial-gradient(ellipse 80% 60% at 10% 0%, var(--turf-glow), transparent 55%)",
          }}
          aria-hidden
        />
        <div className="relative z-10 flex flex-col gap-3 p-4 sm:gap-5 sm:p-8">
          <HomeHeroBrand />
          <p className="max-w-lg text-sm leading-relaxed text-white/85 sm:text-base">
            Compose ton onze, gère ton effectif, suis tes matchs.
          </p>
          <Suspense fallback={null}>
            <HomeResumeMatch />
          </Suspense>
          <div className="grid w-full grid-cols-2 gap-2 pt-1 sm:flex sm:flex-row sm:gap-3">
            <Link
              href="/joueurs"
              className="btn-primary min-h-12 w-full sm:w-auto"
            >
              Effectif
            </Link>
            <Link
              href="/matchs/nouveau"
              className="btn-ghost min-h-12 w-full sm:w-auto"
            >
              Nouveau match
            </Link>
          </div>
        </div>
      </section>

      <Suspense fallback={null}>
        <CoachSpark />
      </Suspense>
      <Suspense fallback={null}>
        <HomeDashboard />
      </Suspense>
    </div>
  );
}
