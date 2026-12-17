import { DEFAULT_INSTRUMENTS } from "./instruments";
import { getUser } from "./supabase/server";
import { normalizeTimeZone } from "./timezones";
import type { Theme } from "./theme";

export type Impact = "Low" | "Medium" | "High";

export type Profile = {
  country: string;
  timezone: string;
  instruments: string[];
  min_impact: Impact;
  theme: Theme;
};

export const DEFAULT_PROFILE: Profile = {
  country: "AR",
  timezone: "America/Argentina/Buenos_Aires",
  instruments: DEFAULT_INSTRUMENTS,
  min_impact: "Medium",
  theme: "dark",
};

export async function getProfile() {
  const { supabase, user } = await getUser();
  if (!user) return { user: null, profile: DEFAULT_PROFILE };

  const { data } = await supabase
    .from("profiles")
    .select("country, timezone, instruments, min_impact, theme")
    .eq("id", user.id)
    .maybeSingle();

  const profile = (data as Profile | null) ?? DEFAULT_PROFILE;
  return { user, profile: { ...profile, timezone: normalizeTimeZone(profile.timezone) } };
}
