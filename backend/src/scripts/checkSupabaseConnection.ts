import "dotenv/config";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_ANON_KEY;

if (!url || !key) {
  console.error("Supabase connection: FAILED");
  console.error("SUPABASE_URL or SUPABASE_ANON_KEY is missing from backend/.env.");
  process.exitCode = 1;
} else {
  const endpoint = `${url.replace(/\/$/, "")}/rest/v1/profiles?select=id&limit=1`;

  try {
    const response = await fetch(endpoint, {
      headers: { apikey: key },
    });

    console.log(
      JSON.stringify(
        {
          urlFormatCorrect: /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url),
          keyType: key.startsWith("sb_publishable_")
            ? "publishable"
            : key.startsWith("eyJ")
              ? "legacy-anon"
              : "unrecognized",
          keyHasSurroundingQuotes: /^['\"]|['\"]$/.test(key),
          httpStatus: response.status,
          errorResponse: response.ok ? null : await response.text(),
        },
        null,
        2,
      ),
    );

    if (!response.ok) {
      process.exitCode = 1;
    }
  } catch (error) {
    console.error("Supabase connection: FAILED");
    console.error(error instanceof Error ? error.message : "Unknown network error");
    process.exitCode = 1;
  }
}
