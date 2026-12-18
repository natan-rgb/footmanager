import { DEFAULT_KIT_COLOR } from "@/lib/kit-colors";
import { supabase } from "@/lib/supabase/client";
import type { TeamProfile } from "@/lib/types";

export async function fetchTeamProfile(): Promise<{
  name: string;
  coachName: string;
  motto: string;
  kitColor: string;
  logoUrl: string | null;
}> {
  const { data } = await supabase
    .from("team_profile")
    .select("name, coach_name, motto, kit_color, logo_url")
    .eq("id", true)
    .single();

  const profile = data as Pick<
    TeamProfile,
    "name" | "coach_name" | "motto" | "kit_color" | "logo_url"
  > | null;
  return {
    name: profile?.name?.trim() || "Mon équipe",
    coachName: profile?.coach_name?.trim() || "",
    motto: profile?.motto?.trim() || "",
    kitColor: profile?.kit_color || DEFAULT_KIT_COLOR,
    logoUrl: profile?.logo_url?.trim() || null,
  };
}

export async function fetchTeamName(): Promise<string> {
  const profile = await fetchTeamProfile();
  return profile.name;
}
