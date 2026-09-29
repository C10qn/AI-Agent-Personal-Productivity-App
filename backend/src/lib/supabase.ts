import { createClient } from "@supabase/supabase-js";

function requireEnvironmentVariable(name: "SUPABASE_URL" | "SUPABASE_ANON_KEY") {
  const value = process.env[name];

  if (!value) {
    throw new Error(
      `Missing ${name}. Add it to backend/.env before using database-backed endpoints.`,
    );
  }

  return value;
}

/**
 * Creates the backend's normal Supabase client.
 *
 * The anon key is suitable here because each future request will be made in
 * the context of the signed-in user and Supabase Row Level Security remains
 * active. Background agent jobs will use a separate, server-only client.
 */
export function createSupabaseClient() {
  return createClient(
    requireEnvironmentVariable("SUPABASE_URL"),
    requireEnvironmentVariable("SUPABASE_ANON_KEY"),
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    },
  );
}
