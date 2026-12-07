# Supabase Edge Functions

Create one focused Edge Function per trusted workflow boundary (for example licensing, marketplace moderation, subscription events, payouts, AI build orchestration and Bridge registration).

Do not put secrets in client code. Validate the caller, authorization, input shape, idempotency and audit requirements in every privileged operation. Consult current Supabase documentation before implementing each function.
