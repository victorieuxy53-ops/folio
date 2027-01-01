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

    const form = await request.formData()
    const portfolioId = form.get('portfolioId')
    const file = form.get('file')
    if (typeof portfolioId !== 'string' || !/^[0-9a-f-]{36}$/i.test(portfolioId)) {
      return Response.json({ error: 'Portfolio invalide.' }, { status: 400 })
    }
    if (!(file instanceof File) || file.type !== 'application/pdf' || file.size === 0 || file.size > 4 * 1024 * 1024) {
      return Response.json({ error: 'Le CV doit être un PDF de 4 Mo maximum.' }, { status: 400 })
    }
    const signature = new Uint8Array(await file.slice(0, 5).arrayBuffer())
    if (String.fromCharCode(...signature) !== '%PDF-') {
      return Response.json({ error: 'Le fichier transmis n’est pas un PDF valide.' }, { status: 400 })
    }

    const { data: portfolio, error: portfolioError } = await db.from('portfolios')
      .select('user_id,content').eq('id', portfolioId).maybeSingle()
    if (portfolioError) throw new Error(`Portfolio illisible : ${portfolioError.message}`)
    if (!portfolio) return Response.json({ error: 'Portfolio introuvable.' }, { status: 404 })
    const path = `${portfolio.user_id}/${portfolioId}.pdf`
    const { error: uploadError } = await db.storage.from('resume-private').upload(path, file, {
      contentType: 'application/pdf',
      upsert: true,
    })
    if (uploadError) throw new Error(`CV privé non enregistré : ${uploadError.message}`)
    const oldPath = portfolio.content?.resume?.draftPdfPath
    if (typeof oldPath === 'string' && oldPath.startsWith(`${portfolio.user_id}/`) && oldPath !== path) {
      const { error: removeError } = await db.storage.from('resume-private').remove([oldPath])
      if (removeError) throw new Error(`Ancien CV privé non supprimé : ${removeError.message}`)
    }
    return Response.json({ path })
  } catch (error) {
    console.error(error)
    return Response.json({ error: 'Impossible d’enregistrer le CV privé.' }, { status: 500 })
  }
}
