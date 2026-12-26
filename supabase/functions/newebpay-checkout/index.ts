import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2.57.4'
import { merchantConfig } from '../_shared/newebpay.ts'
import { checkout } from '../_shared/newebpay-handler.ts'

const url = Deno.env.get('SUPABASE_URL')!
const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
})
const config = () => merchantConfig(name => Deno.env.get(name))

Deno.serve(req => checkout(req, async jwt => {
  const { data, error } = await db.auth.getUser(jwt)
  return error ? null : data.user
}, config, url, (name, args) => db.rpc(name, args)))
