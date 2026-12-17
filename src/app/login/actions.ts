"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isTheme } from "@/lib/theme";
import { setThemeCookie } from "../preferencias/actions";

export type LoginState = { error?: string };

export async function login(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Completá email y contraseña." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    return { error: "Email o contraseña incorrectos." };
  }

  // Trae el tema guardado para que se aplique también en este dispositivo.
  const { data: profile } = await supabase
    .from("profiles")
    .select("theme")
    .eq("id", data.user.id)
    .maybeSingle();
  if (isTheme(profile?.theme)) await setThemeCookie(profile.theme);

  redirect("/");
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
