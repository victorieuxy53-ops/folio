import { normalize } from '../shared/portfolio.js'
import { isPrimaryAdmin } from '../lib/adminAuthorization.js'
import { createServerSupabaseClient } from '../lib/serverSupabase.js'

export async function POST(request: Request): Promise<Response> {
  try {
    const db = createServerSupabaseClient()
    const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    if (!token) return Response.json({ error: 'Session expirée, reconnectez-vous.' }, { status: 401 })
    const { data: userData, error: userError } = await db.auth.getUser(token)
    if (userError || !userData.user) return Response.json({ error: 'Session expirée, reconnectez-vous.' }, { status: 401 })
    if (!await isPrimaryAdmin(db, token, userData.user.id)) {
      return Response.json({ error: 'Accès réservé à l’administrateur principal vérifié.' }, { status: 403 })
    }

    const body = await request.json().catch(() => ({})) as {
      action?: unknown
      slug?: unknown
      targetUserId?: unknown
      template?: unknown
      theme?: unknown
      content?: unknown
    }

    if (body.action === 'profiles') {
      const profiles: { id: string; email: string; full_name: string; role: 'user' | 'admin'; created_at: string }[] = []
      for (let from = 0; ; from += 1000) {
        const { data, error } = await db.from('profiles')
          .select('id,email,full_name,role,created_at')
          .order('created_at', { ascending: false }).order('id', { ascending: true }).range(from, from + 999)
        if (error) throw new Error(`Liste des profils indisponible : ${error.message}`)
        profiles.push(...(data ?? []))
        if ((data ?? []).length < 1000) break
      }
      return Response.json({ profiles })
    }

    if (body.action !== 'create-standard') {
      return Response.json({ error: 'Action inconnue.' }, { status: 400 })
    }
    const targetUserId = typeof body.targetUserId === 'string' ? body.targetUserId : ''
    const slug = typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : ''
    if (!targetUserId) return Response.json({ error: 'Choisissez un profil destinataire.' }, { status: 400 })
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length < 3 || slug.length > 32) {
      return Response.json({ error: 'Adresse invalide : 3 à 32 lettres, chiffres ou tirets.' }, { status: 400 })
    }

    const { data: target, error: targetError } = await db.from('profiles')
      .select('id,full_name,email').eq('id', targetUserId).maybeSingle()
    if (targetError) throw new Error(`Profil destinataire illisible : ${targetError.message}`)
    if (!target) return Response.json({ error: 'Profil destinataire introuvable.' }, { status: 404 })
    const portfolio = normalize({
      slug,
      template: body.template,
      theme: body.theme,
      content: body.content,
    })
    portfolio.content.name = target.full_name
    portfolio.content.email = target.email

    const { data, error } = await db.from('portfolios').insert({
      user_id: target.id,
      slug,
      template: portfolio.template,
      theme: portfolio.theme,
      content: portfolio.content,
    }).select('id').single()
    if (error?.code === '23505') return Response.json({ error: 'Cette adresse est déjà utilisée.' }, { status: 409 })
    if (error || !data) throw new Error(`Portfolio STANDARD non créé : ${error?.message ?? 'réponse vide'}`)
    return Response.json({ id: data.id })
  } catch (error) {
    console.error(error)
    return Response.json({ error: 'Impossible de traiter la demande administrateur.' }, { status: 500 })
  }
}
