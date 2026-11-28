import { createSupabaseClient } from "../../lib/supabase.js";
import type { ProfileMemory } from "./profileMemorySchemas.js";

export function createProfileMemoryRepository(accessToken: string, userId: string) {
  const client = createSupabaseClient(accessToken);

  return {
    list() {
      return client
        .from("profile_memories")
        .select("memory_key, category, value, confidence, updated_at")
        .eq("user_id", userId)
        .eq("status", "active")
        .order("updated_at", { ascending: false })
        .limit(40);
    },
    upsert(memories: ProfileMemory[]) {
      return client
        .from("profile_memories")
        .upsert(
          memories.map((memory) => ({
            user_id: userId,
            memory_key: memory.key,
            category: memory.category,
            value: memory.value,
            confidence: memory.confidence,
            status: "active",
          })),
          { onConflict: "user_id,memory_key" },
        )
        .select("memory_key, category, value, confidence, updated_at");
    },
  };
}

export type ProfileMemoryRepository = ReturnType<typeof createProfileMemoryRepository>;
