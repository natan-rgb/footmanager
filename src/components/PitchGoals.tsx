type PitchGoalsProps = {
  /** Filet qui vient d'encaisser un but */
  hit?: "top" | "bottom" | null;
};

/** Cages de but en haut et en bas du terrain (orientation verticale). */
export function PitchGoals({ hit = null }: PitchGoalsProps) {
  return (
    <>
      <div
        className={`pitch-goal pitch-goal-top${hit === "top" ? " pitch-goal-hit" : ""}`}
        aria-hidden
      >
        <div className="pitch-goal-posts">
          <span className="pitch-goal-net" />
        </div>
      </div>
      <div
        className={`pitch-goal pitch-goal-bottom${hit === "bottom" ? " pitch-goal-hit" : ""}`}
        aria-hidden
      >
        <div className="pitch-goal-posts">
          <span className="pitch-goal-net" />
        </div>
      </div>
    </>
  );
}
