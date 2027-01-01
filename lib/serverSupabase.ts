import { createClient } from '@supabase/supabase-js'

function env(name: string) {
  const value = process.env[name]
  if (!value) throw new Error(`Variable d'environnement manquante : ${name}`)
  return value
}

export function createServerSupabaseClient() {
  const url = env('VITE_SUPABASE_URL')
  const apiKey = env('SUPABASE_SERVICE_ROLE_KEY')
  const isSecretApiKey = apiKey.startsWith('sb_secret_')

  const serverFetch: typeof fetch = async (input, init = {}) => {
    const headers = new Headers(init.headers)
    if (isSecretApiKey && headers.get('authorization') === `Bearer ${apiKey}`) {
      headers.delete('authorization')
    }
    headers.set('apikey', apiKey)
    headers.set('User-Agent', 'folio-vercel-api/1.0')
    return fetch(input, { ...init, headers })
  }

  return createClient(url, apiKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: serverFetch },
  })
}