import { isPrimaryAdmin } from '../lib/adminAuthorization.js'
import { createServerSupabaseClient } from '../lib/serverSupabase.js'

export async function POST(request: Request): Promise<Response> {
  try {
    const db = createServerSupabaseClient()
    const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    if (!token) return Response.json({ error: 'Session expirée, reconnectez-vous.' }, { status: 401 })
    const { data: userData, error: userError } = await db.auth.getUser(token)
    if (userError || !userData.user) return Response.json({ error: 'Session expirée, reconnectez-vous.' }, { status: 401 })

    const admin = await isPrimaryAdmin(db, token, userData.user.id)

    const form = await request.formData()
    const portfolioId = form.get('portfolioId')
    const file = form.get('file')
    if (typeof portfolioId !== 'string' || !/^[0-9a-f-]{36}$/i.test(portfolioId)) {
      return Response.json({ error: 'Portfolio PRO invalide.' }, { status: 400 })
    }
    if (!(file instanceof File) || file.type !== 'application/pdf' || file.size === 0 || file.size > 4 * 1024 * 1024) {
      return Response.json({ error: 'Le CV doit être un PDF de 4 Mo maximum.' }, { status: 400 })
    }
    const signature = new Uint8Array(await file.slice(0, 5).arrayBuffer())
    if (String.fromCharCode(...signature) !== '%PDF-') {
      return Response.json({ error: 'Le fichier transmis n’est pas un PDF valide.' }, { status: 400 })
    }

    let query = db.from('pro_portfolios').select('user_id,content').eq('id', portfolioId)
    if (!admin) query = query.eq('user_id', userData.user.id)
    const { data: portfolio, error: portfolioError } = await query.maybeSingle()
    if (portfolioError) throw new Error(`Portfolio PRO illisible : ${portfolioError.message}`)
    if (!portfolio) return Response.json({ error: 'Portfolio PRO introuvable.' }, { status: 404 })

    const path = `pro-cv/${portfolioId}.pdf`
    const { error: uploadError } = await db.storage.from('resume-public').upload(path, file, {
      contentType: 'application/pdf',
      upsert: true,
    })
    if (uploadError) throw new Error(`CV PDF non enregistré : ${uploadError.message}`)

    const url = db.storage.from('resume-public').getPublicUrl(path).data.publicUrl
    const content = portfolio.content && typeof portfolio.content === 'object' && !Array.isArray(portfolio.content)
      ? portfolio.content
      : {}
    const { error: updateError } = await db.from('pro_portfolios')
      .update({ content: { ...content, cvUrl: url } })
      .eq('id', portfolioId).eq('user_id', portfolio.user_id)
    if (updateError) throw new Error(`Lien du CV non enregistré : ${updateError.message}`)

    return Response.json({ url })
  } catch (error) {
    console.error(error)
    return Response.json({ error: 'Impossible de créer le CV du portfolio PRO.' }, { status: 500 })
  }
}
