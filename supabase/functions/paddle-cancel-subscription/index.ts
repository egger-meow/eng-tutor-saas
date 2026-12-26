// Explicit tombstone for cached clients and previously deployed Edge Functions.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'

Deno.serve(() => Response.json({ error: 'checkout_retired' }, { status: 410 }))
