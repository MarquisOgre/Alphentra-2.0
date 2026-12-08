import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey)

// Keep the client non-null for TypeScript consumers. The app should use
// isSupabaseConfigured to disable data-backed features until real credentials
// are supplied; the local fallback prevents accidental requests to a real host.
export const supabase = createClient(
  supabaseUrl || "http://127.0.0.1:54321",
  supabasePublishableKey || "missing-supabase-publishable-key",
)
