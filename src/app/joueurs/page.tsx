import { EffectifPageHeader } from "@/components/EffectifPageHeader";
import { PlayersManager } from "@/components/PlayersManager";

export default function JoueursPage() {
  return (
    <div className="page-shell !gap-3 sm:!gap-5">
      <EffectifPageHeader />
      <PlayersManager />
    </div>
  );
}
