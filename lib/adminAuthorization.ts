import type { SupabaseClient } from '@supabase/supabase-js'

export async function isPrimaryAdmin(db: SupabaseClient, token: string, userId: string): Promise<boolean> {
  const { data: claimsData, error: claimsError } = await db.auth.getClaims(token)
  if (claimsError) throw new Error(`Vérification de la session administrateur impossible : ${claimsError.message}`)
  if (claimsData?.claims?.sub !== userId || claimsData.claims.aal !== 'aal2') return false

  const { data: profile, error } = await db.from('profiles')
    .select('role, is_primary_admin').eq('id', userId).maybeSingle()
  if (error?.code === '42703' || error?.message.includes('is_primary_admin')) {
    console.error('Migration folio_admin_entitlements.sql requise pour les privilèges administrateur.')
    return false
  }
  if (error) throw new Error(`Vérification du profil administrateur impossible : ${error.message}`)
  return profile?.role === 'admin' && profile.is_primary_admin === true
}
