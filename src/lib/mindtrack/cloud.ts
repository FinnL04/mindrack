import { supabase } from "@/integrations/supabase/client";
import { normalizeData } from "./repository";
import type { AppData } from "./types";

/** Cloud copy of a user's whole MindTrack document (one row per account, RLS: own row only). */
export async function pullCloud(userId: string): Promise<{ data: AppData; updatedAt: string } | null> {
  const { data, error } = await supabase.from("user_data").select("data, updated_at").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return data ? { data: normalizeData(data.data), updatedAt: data.updated_at } : null;
}

export async function pushCloud(userId: string, data: AppData): Promise<void> {
  const { error } = await supabase.from("user_data").upsert({ user_id: userId, data: data as never }, { onConflict: "user_id" });
  if (error) throw error;
}
