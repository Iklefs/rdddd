export const onlineEnabled = import.meta.env.VITE_RUNE_FORGE_OFFLINE !== "true";
export const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
export const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
