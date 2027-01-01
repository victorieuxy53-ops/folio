<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { ArrowLeft, ExternalLink, Eye, LoaderCircle, Monitor, Pencil, Rocket, Smartphone } from '@lucide/vue'
import { normalize, type PortfolioRow, type Profile } from '../../shared/portfolio'
import { normalizeProContent, type ProPortfolioRow } from '../../shared/proPortfolio'
import { renderProPortfolio } from '../../shared/proRender'
import { supabase } from '../lib/supabase'
import { createResumePdf, downloadBlob, resumeFilename } from '../lib/resumePdf'
import AppBar from '../components/AppBar.vue'
import ImageUpload from '../components/ImageUpload.vue'
import ProCollectionEditor, { type ProEditorField } from '../components/ProCollectionEditor.vue'
import SitePreview from '../components/SitePreview.vue'
import Modal from '../components/Modal.vue'
import { isPrimaryAdmin, profile, refreshProfile, session } from '../lib/auth'

const tabs = [
  { id: 'profile', label: 'Présentation' },
  { id: 'career', label: 'Parcours' },
  { id: 'services', label: 'Activités' },
  { id: 'content', label: 'Contenus' },
  { id: 'events', label: 'Événements' },
  { id: 'cv', label: 'CV et références' },
  { id: 'sections', label: 'Rubriques' },
  { id: 'design', label: 'Design' },
] as const
const tab = ref(0)
const row = ref<ProPortfolioRow | null>(null)
const data = ref<ProPortfolioRow | null>(null)
const proPortfolios = ref<ProPortfolioRow[]>([])
const standards = ref<PortfolioRow[]>([])
const recipients = ref<Pick<Profile, 'id' | 'email' | 'full_name' | 'role' | 'created_at'>[]>([])
const targetUserId = ref('')
const selectedProId = ref('')
const sourceId = ref('')
const newSlug = ref('')
const busy = ref(false)
const cvBusy = ref(false)
const cvMessage = ref('')
const activationBusy = ref(false)
const activationMessage = ref('')
const proCheckoutId = ref('')
const showPreview = ref(false)
const showPaymentDialog = ref(false)
const previewMode = ref<'desktop' | 'mobile'>('desktop')
const saveState = ref<'saved' | 'saving' | 'error'>('saved')
const message = ref('')
const publicUrl = ref('')
const migrationPending = ref(false)
const selected = computed(() => tabs[tab.value]?.id)
const html = computed(() => data.value ? renderProPortfolio({ slug: data.value.slug, content: data.value.content }) : '')

const careerFields: ProEditorField[] = [
  { key: 'title', label: 'Intitulé' }, { key: 'organization', label: 'Organisation' },
  { key: 'location', label: 'Lieu' }, { key: 'startDate', label: 'Date de début', type: 'date' },
  { key: 'endDate', label: 'Date de fin', type: 'date' }, { key: 'description', label: 'Description', type: 'textarea' },
]
const serviceFields: ProEditorField[] = [
  { key: 'title', label: 'Titre' }, { key: 'link', label: 'Lien externe', type: 'url' },
  { key: 'description', label: 'Description', type: 'textarea' },
]
const projectFields: ProEditorField[] = [
  { key: 'title', label: 'Nom du projet' }, { key: 'category', label: 'Catégorie' },
  { key: 'link', label: 'Lien', type: 'url' }, { key: 'image', label: 'Image', type: 'image' },
  { key: 'description', label: 'Description', type: 'textarea' },
]
const articleFields: ProEditorField[] = [
  { key: 'title', label: 'Titre' }, { key: 'slug', label: 'Identifiant de lecture' },
  { key: 'category', label: 'Catégorie' }, { key: 'publishedAt', label: 'Date de publication', type: 'date' },
  { key: 'cover', label: 'Image de couverture', type: 'image' }, { key: 'published', label: 'Publier', type: 'checkbox', hint: 'Afficher cet article sur le site public' },
  { key: 'summary', label: 'Résumé', type: 'textarea' }, { key: 'body', label: 'Article', type: 'textarea' },
]
const bookFields: ProEditorField[] = [
  { key: 'title', label: 'Titre' }, { key: 'publishedAt', label: 'Date de publication', type: 'date' },
  { key: 'cover', label: 'Couverture', type: 'image' }, { key: 'link', label: 'Lien d’achat ou de consultation', type: 'url' },
  { key: 'description', label: 'Description', type: 'textarea' },
]
const showFields: ProEditorField[] = [
  { key: 'title', label: 'Titre de l’émission' }, { key: 'publishedAt', label: 'Date', type: 'date' },
  { key: 'image', label: 'Visuel', type: 'image' }, { key: 'link', label: 'Lien média', type: 'url' },
  { key: 'description', label: 'Description', type: 'textarea' },
]
const photoFields: ProEditorField[] = [
  { key: 'album', label: 'Album' }, { key: 'caption', label: 'Légende' }, { key: 'image', label: 'Photo', type: 'image' },
]
const videoFields: ProEditorField[] = [
  { key: 'title', label: 'Titre' }, { key: 'url', label: 'Lien YouTube ou Vimeo', type: 'url' },
  { key: 'thumbnail', label: 'Miniature (facultatif)', type: 'image' }, { key: 'description', label: 'Description', type: 'textarea' },
]
const quoteFields: ProEditorField[] = [
  { key: 'text', label: 'Citation', type: 'textarea' }, { key: 'author', label: 'Auteur' }, { key: 'date', label: 'Date', type: 'date' },
]
const testimonialFields: ProEditorField[] = [
  { key: 'name', label: 'Nom' }, { key: 'role', label: 'Fonction' },
  { key: 'photo', label: 'Photo (facultatif)', type: 'image' },
  { key: 'approved', label: 'Validation', type: 'checkbox', hint: 'Afficher ce témoignage sur le site public' },
  { key: 'message', label: 'Témoignage', type: 'textarea' },
]
const eventFields: ProEditorField[] = [
  { key: 'title', label: 'Titre' }, { key: 'date', label: 'Date', type: 'date' },
  { key: 'time', label: 'Heure' }, { key: 'location', label: 'Lieu' },
  { key: 'image', label: 'Affiche', type: 'image' }, { key: 'registrationUrl', label: 'Lien d’inscription', type: 'url' },
  { key: 'description', label: 'Description', type: 'textarea' },
]
const languageFields: ProEditorField[] = [
  { key: 'name', label: 'Langue' }, { key: 'level', label: 'Niveau' },
]
const referenceFields: ProEditorField[] = [
  { key: 'name', label: 'Nom' }, { key: 'role', label: 'Fonction' },
  { key: 'email', label: 'E-mail' }, { key: 'phone', label: 'Téléphone' },
]
const partnerFields: ProEditorField[] = [
  { key: 'name', label: 'Nom' }, { key: 'role', label: 'Rôle ou coopération' },
  { key: 'logo', label: 'Logo', type: 'image' }, { key: 'link', label: 'Site web', type: 'url' },
]
const documentFields: ProEditorField[] = [
  { key: 'title', label: 'Titre du document' }, { key: 'url', label: 'Lien du document', type: 'url' },
  { key: 'publishedAt', label: 'Date', type: 'date' },
]

const createCareer = () => ({ title: '', organization: '', location: '', startDate: '', endDate: '', description: '' })
const createService = () => ({ title: '', description: '', link: '' })
const createProject = () => ({ title: '', category: '', description: '', image: '', link: '' })
const createArticle = () => ({ title: '', slug: '', category: '', cover: '', summary: '', body: '', publishedAt: '', published: false })
const createBook = () => ({ title: '', cover: '', description: '', publishedAt: '', link: '' })
const createShow = () => ({ title: '', description: '', image: '', link: '', publishedAt: '' })
const createPhoto = () => ({ album: '', caption: '', image: '' })
const createVideo = () => ({ title: '', description: '', url: '', thumbnail: '' })
const createQuote = () => ({ text: '', author: '', date: '' })
const createTestimonial = () => ({ name: '', photo: '', role: '', message: '', approved: false })
const createEvent = () => ({ title: '', description: '', date: '', time: '', location: '', image: '', registrationUrl: '' })
const createLanguage = () => ({ name: '', level: '' })
const createReference = () => ({ name: '', role: '', email: '', phone: '' })
const createPartner = () => ({ name: '', role: '', logo: '', link: '' })
const createDocument = () => ({ title: '', url: '', publishedAt: '' })

async function token() {
  return (await supabase.auth.getSession()).data.session?.access_token ?? ''
}

async function startProActivation() {
  activationBusy.value = true
  activationMessage.value = ''
  try {
    const response = await fetch('/api/pro', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` },
      body: JSON.stringify({ action: 'checkout' }),
    })
    const result = await response.json() as { active?: boolean; checkoutId?: string; checkoutUrl?: string; error?: string }
    if (!response.ok) throw new Error(result.error || 'Impossible d’ouvrir le paiement.')
    if (result.active) {
      await refreshProfile()
      activationMessage.value = 'FOLIO PRO est déjà activé.'
      await load()
      if (sessionStorage.getItem('folio-pro-pending-publish') === data.value?.id) {
        sessionStorage.removeItem('folio-pro-pending-publish')
        await publish()
      }
      return
    }
    if (!result.checkoutId) throw new Error('Identifiant de paiement introuvable.')
    proCheckoutId.value = result.checkoutId
    sessionStorage.setItem('folio-pro-checkout', result.checkoutId)
    if (result.checkoutUrl) {
      window.location.assign(result.checkoutUrl)
      return
    }
    activationMessage.value = 'Paiement en attente. Vous pouvez revenir ici après validation.'
  } catch (error) {
    activationMessage.value = error instanceof Error ? error.message : 'Impossible d’ouvrir le paiement.'
  } finally {
    activationBusy.value = false
  }
}

async function resumeProActivation(checkoutId = proCheckoutId.value || sessionStorage.getItem('folio-pro-checkout') || '') {
  if (!checkoutId) return
  activationBusy.value = true
  activationMessage.value = 'Vérification du paiement…'
  try {
    const statusResponse = await fetch('/api/pro', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` },
      body: JSON.stringify({ action: 'status', checkoutId }),
    })
    const statusResult = await statusResponse.json() as { status?: string; error?: string }
    if (!statusResponse.ok) throw new Error(statusResult.error || 'Impossible de vérifier le paiement.')

    if (statusResult.status === 'paid') {
      const activateResponse = await fetch('/api/pro', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` },
        body: JSON.stringify({ action: 'activate', checkoutId }),
      })
      const activateResult = await activateResponse.json() as { active?: boolean; error?: string }
      if (!activateResponse.ok || !activateResult.active) throw new Error(activateResult.error || 'Activation PRO impossible.')
      sessionStorage.removeItem('folio-pro-checkout')
      proCheckoutId.value = ''
      await refreshProfile()
      activationMessage.value = 'FOLIO PRO est maintenant activé.'
      await load()
      if (sessionStorage.getItem('folio-pro-pending-publish') === data.value?.id) {
        sessionStorage.removeItem('folio-pro-pending-publish')
        await publish()
      }
      return
    }

    activationMessage.value = statusResult.status === 'pending'
      ? 'Paiement en attente de confirmation.'
      : 'Paiement non confirmé ou annulé.'
  } catch (error) {
    activationMessage.value = error instanceof Error ? error.message : 'Impossible d’activer FOLIO PRO.'
  } finally {
    activationBusy.value = false
  }
}

async function load() {
  const userId = session.value?.user.id
  if (!userId) return
  if (isPrimaryAdmin.value && !recipients.value.length) {
    try {
      const response = await fetch('/api/admin-content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` },
        body: JSON.stringify({ action: 'profiles' }),
      })
      const result = await response.json() as { profiles?: typeof recipients.value; error?: string }
      if (!response.ok || !result.profiles) throw new Error(result.error || 'Liste des profils inaccessible.')
      recipients.value = result.profiles
    } catch (error) {
      message.value = error instanceof Error ? error.message : 'Liste des profils inaccessible.'
      return
    }
  }
  targetUserId.value ||= userId
  const ownerId = isPrimaryAdmin.value ? targetUserId.value : userId
  const [proResult, standardResult] = await Promise.all([
    supabase.from('pro_portfolios').select('*').eq('user_id', ownerId).order('created_at', { ascending: false }),
    supabase.from('portfolios').select('*').eq('user_id', ownerId).order('created_at', { ascending: false }),
  ])
  standards.value = (standardResult.data ?? []) as PortfolioRow[]
  proCheckoutId.value = sessionStorage.getItem('folio-pro-checkout') ?? ''
  if (standardResult.error) message.value = `Impossible de charger les portfolios STANDARD : ${standardResult.error.message}`
  if (!isPrimaryAdmin.value && profile.value?.plan !== 'pro' && proCheckoutId.value) void resumeProActivation(proCheckoutId.value)
  if (proResult.error) {
    if (proResult.error.message.includes('pro_portfolios')) {
      migrationPending.value = true
      message.value = 'Votre espace FOLIO PRO est en cours de préparation. Cette étape sera bientôt disponible.'
    } else {
      message.value = 'Impossible de charger votre vitrine pour le moment. Réessayez dans quelques instants.'
    }
    return
  }
  proPortfolios.value = (proResult.data ?? []) as ProPortfolioRow[]
  if (proPortfolios.value.length) {
    const selected = proPortfolios.value.find((portfolio) => portfolio.id === selectedProId.value) ?? proPortfolios.value[0]
    openPortfolio(selected)
  }
}
void load()

function openPortfolio(portfolio: ProPortfolioRow) {
  selectedProId.value = portfolio.id
  row.value = portfolio
  data.value = { ...portfolio, content: normalizeProContent(portfolio.content) }
}

async function chooseAnotherPortfolio() {
  await save(true)
  if (saveState.value === 'error') {
    message.value = 'Enregistrement impossible. Vérifiez votre connexion avant de changer de portfolio.'
    return
  }
  row.value = null
  data.value = null
  selectedProId.value = ''
}

async function changeRecipient() {
  row.value = null
  data.value = null
  selectedProId.value = ''
  proPortfolios.value = []
  standards.value = []
  sourceId.value = ''
  message.value = ''
  await load()
}

async function createPortfolio() {
  const slug = newSlug.value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32)
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length < 3) {
    message.value = 'Choisissez une adresse de 3 à 32 caractères : lettres, chiffres et tirets.'
    return
  }
  busy.value = true
  message.value = ''
  try {
    const response = await fetch('/api/pro', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` },
      body: JSON.stringify({
        slug,
        standardPortfolioId: sourceId.value || undefined,
        targetUserId: isPrimaryAdmin.value ? targetUserId.value : undefined,
      }),
    })
    const result = await response.json() as { portfolio?: ProPortfolioRow; error?: string }
    if (!response.ok || !result.portfolio) throw new Error(result.error || 'Création impossible.')
    proPortfolios.value = [result.portfolio, ...proPortfolios.value]
    openPortfolio(result.portfolio)
    message.value = ''
  } catch (error) {
    message.value = error instanceof Error ? error.message : 'Création impossible.'
  } finally {
    busy.value = false
  }
}

function standardResumeContent() {
  if (!data.value) throw new Error('Ouvrez un portfolio PRO avant de créer votre CV.')
  const content = data.value.content
  const profile = content.profile
  const fullName = [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim()
  const asResumeEntry = (item: typeof content.experience[number]) => ({
    organization: item.organization,
    title: item.title,
    startDate: item.startDate,
    endDate: item.endDate,
    location: item.location,
    description: item.description,
    achievements: [],
  })
  return normalize({
    slug: data.value.slug,
    content: {
      name: fullName,
      headline: profile.title,
      bio: profile.biography || profile.shortBio,
      email: profile.email,
      phone: profile.phone,
      location: profile.location,
      socials: Object.fromEntries(profile.socials.map((social) => [social.label.toLowerCase(), social.url])),
      experiences: content.experience.map((item) => ({
        role: item.title,
        org: item.organization,
        period: [item.startDate, item.endDate].filter(Boolean).join(' — '),
        text: item.description,
      })),
      education: content.education.map((item) => ({
        role: item.title,
        org: item.organization,
        period: [item.startDate, item.endDate].filter(Boolean).join(' — '),
        text: item.description,
      })),
      skills: content.skills,
      resume: {
        careerObjective: profile.shortBio,
        domain: profile.title,
        experiences: content.experience.map(asResumeEntry),
        education: content.education.map(asResumeEntry),
        technicalSkills: content.skills,
        languages: content.languages,
        certifications: content.certifications,
        projects: content.projects.map((project) => ({
          title: project.title,
          organization: project.category,
          period: '',
          description: project.description,
          url: project.link,
        })),
        achievements: content.achievements,
        references: content.references.map((item) => [item.name, item.role, item.email, item.phone].filter(Boolean).join(' · ')),
      },
    },
  }).content
}

async function createAndDownloadProCv() {
  cvBusy.value = true
  cvMessage.value = ''
  try {
    const content = standardResumeContent()
    if (!content.name && !content.headline && !content.resume.experiences.length && !content.resume.education.length) {
      throw new Error('Ajoutez votre identité ou votre parcours avant de générer le CV.')
    }
    const pdf = await createResumePdf(content)
    const form = new FormData()
    form.set('portfolioId', data.value!.id)
    form.set('file', pdf, resumeFilename(content))
    const response = await fetch('/api/pro-resume', {
      method: 'POST',
      headers: { Authorization: `Bearer ${await token()}` },
      body: form,
    })
    const result = await response.json() as { url?: string; error?: string }
    if (!response.ok || !result.url) throw new Error(result.error || 'Impossible d’ajouter le CV au portfolio PRO.')
    data.value!.content.cvUrl = result.url
    await save(true)
    if (saveState.value === 'error') throw new Error('Le lien du CV ne s’est pas enregistré dans le portfolio.')
    downloadBlob(pdf, resumeFilename(content))
    cvMessage.value = 'CV créé, téléchargé et ajouté au portfolio. Republiez le site pour afficher le lien de téléchargement.'
  } catch (error) {
    cvMessage.value = error instanceof Error ? error.message : 'La génération du CV a échoué.'
  } finally {
    cvBusy.value = false
  }
}

let version = 0
let timer: ReturnType<typeof setTimeout> | undefined
watch(data, (_value, oldValue) => {
  if (!oldValue) return
  version++
  saveState.value = 'saving'
  clearTimeout(timer)
  timer = setTimeout(() => void save(), 700)
}, { deep: true })

async function save(force = false) {
  clearTimeout(timer)
  if (!data.value || (!force && saveState.value === 'saved')) return
  const current = version
  try {
    const { error } = await supabase.from('pro_portfolios').update({ content: data.value.content }).eq('id', data.value.id)
    if (current === version) saveState.value = error ? 'error' : 'saved'
  } catch {
    if (current === version) saveState.value = 'error'
  }
}

const warnUnsaved = (event: BeforeUnloadEvent) => {
  if (saveState.value !== 'saved') event.preventDefault()
}
addEventListener('beforeunload', warnUnsaved)
onBeforeUnmount(() => {
  removeEventListener('beforeunload', warnUnsaved)
  clearTimeout(timer)
  void save()
})

const saveLabel = computed(() => ({ saved: 'Enregistré', saving: 'Enregistrement…', error: 'Erreur d’enregistrement' })[saveState.value])
const listText = (key: 'skills' | 'achievements' | 'distinctions' | 'certifications' | 'values' | 'commitments') => computed({
  get: () => data.value?.content[key].join('\n') ?? '',
  set: (value: string) => { if (data.value) data.value.content[key] = value.split('\n').map((item) => item.trim()).filter(Boolean) },
})
const skills = listText('skills')
const achievements = listText('achievements')
const distinctions = listText('distinctions')
const certifications = listText('certifications')
const values = listText('values')
const commitments = listText('commitments')
const socialFields = computed(() => data.value?.content.profile.socials ?? [])
const addSocial = () => data.value?.content.profile.socials.push({ label: '', url: '' })
const removeSocial = (index: number) => data.value?.content.profile.socials.splice(index, 1)
const moveSection = (index: number, offset: number) => {
  if (!data.value) return
  const target = index + offset
  if (target < 0 || target >= data.value.content.sections.length) return
  const sections = data.value.content.sections
  ;[sections[index], sections[target]] = [sections[target], sections[index]]
}

async function publish() {
  if (!data.value || busy.value) return
  busy.value = true
  message.value = ''
  try {
    await save(true)
    if (!isPrimaryAdmin.value && profile.value?.plan !== 'pro') {
      if (saveState.value === 'error') throw new Error('Enregistrement impossible. Vérifiez votre connexion.')
      busy.value = false
      showPaymentDialog.value = true
      return
    }
    if (saveState.value === 'error') throw new Error('Enregistrement impossible. Vérifiez votre connexion.')
    const response = await fetch('/api/pro-publish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` },
      body: JSON.stringify({ portfolioId: data.value.id }),
    })
    const result = await response.json() as { url?: string; error?: string }
    if (!response.ok || !result.url) throw new Error(result.error || 'Publication impossible.')
    publicUrl.value = result.url
    row.value = { ...data.value, url: result.url, published_at: new Date().toISOString() }
  } catch (error) {
    message.value = error instanceof Error ? error.message : 'Publication impossible.'
  } finally {
    busy.value = false
  }
}

async function payAndPublish() {
  showPaymentDialog.value = false
  if (data.value) sessionStorage.setItem('folio-pro-pending-publish', data.value.id)
  await startProActivation()
}

function title(item: object, index: number) {
  const values = Object.values(item).filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
  return values[0] || `Élément ${index + 1}`
}

const profileName = computed(() => [data.value?.content.profile.firstName, data.value?.content.profile.lastName].filter(Boolean).join(' '))
const targetProfile = computed(() => recipients.value.find((recipient) => recipient.id === targetUserId.value))
</script>

<template>
  <div class="min-h-dvh bg-zinc-100">
    <AppBar />
    <main v-if="!data" class="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <RouterLink to="/app" class="btn btn-ghost !px-0"><ArrowLeft class="size-4" /> Mes portfolios</RouterLink>
      <section class="mt-5 rounded-lg border border-zinc-200 bg-white p-6 sm:p-9">
        <p class="text-xs font-bold uppercase tracking-widest text-brand-700">Folio Pro</p>
        <h1 class="mt-2 text-3xl font-extrabold">{{ isPrimaryAdmin ? 'Gérer les vitrines FOLIO PRO' : 'Créez votre vitrine' }}</h1>
        <p v-if="isPrimaryAdmin" class="mt-2 text-zinc-600">Accès gratuit réservé à votre compte administrateur vérifié. Les portfolios créés pour des tiers restent associés à leur profil.</p>
        <p v-else class="mt-2 text-zinc-600">Créez et prévisualisez votre vitrine gratuitement. Le paiement unique de 5 000 FCFA sera demandé uniquement au moment de la publication.</p>
        <label v-if="isPrimaryAdmin" class="mt-5 block max-w-xl space-y-1.5">
          <span class="label">Profil destinataire</span>
          <select v-model="targetUserId" class="input" @change="void changeRecipient()">
            <option v-for="recipient in recipients" :key="recipient.id" :value="recipient.id">{{ recipient.full_name || recipient.email }} — {{ recipient.email }}</option>
          </select>
        </label>
        <div v-if="proPortfolios.length" class="mt-7 grid gap-3 sm:grid-cols-2">
          <button v-for="portfolio in proPortfolios" :key="portfolio.id" type="button" class="card flex items-center justify-between p-4 text-left hover:border-brand-300" @click="openPortfolio(portfolio)">
            <span><strong class="block">{{ portfolio.slug }}</strong><span class="text-sm text-zinc-500">{{ portfolio.url ? 'En ligne' : 'Brouillon' }}</span></span>
            <Pencil class="size-4 text-brand-700" />
          </button>
        </div>
        <form class="mt-7 grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end" @submit.prevent="createPortfolio">
          <label class="block space-y-1.5"><span class="label">Adresse de votre site</span><input v-model="newSlug" class="input" minlength="3" maxlength="32" required :disabled="migrationPending" placeholder="votre-nom" /></label>
          <label class="block space-y-1.5"><span class="label">Importer un portfolio (facultatif)</span><select v-model="sourceId" class="input" :disabled="migrationPending"><option value="">Partir de zéro</option><option v-for="portfolio in standards" :key="portfolio.id" :value="portfolio.id">{{ portfolio.slug }}</option></select></label>
          <button class="btn btn-primary" :disabled="busy || migrationPending"><LoaderCircle v-if="busy" class="size-4 animate-spin" /> Créer</button>
        </form>
        <p v-if="activationMessage" class="alert mt-4">{{ activationMessage }}</p>
        <p v-if="message" class="alert mt-4">{{ message }}</p>
      </section>
    </main>

    <div v-else class="mx-auto max-w-[1600px] px-3 py-4 sm:px-5">
      <header class="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-zinc-200 bg-white px-3 py-3 sm:px-4">
        <RouterLink to="/app" class="btn btn-ghost !px-2" title="Mes portfolios"><ArrowLeft class="size-5" /></RouterLink>
        <div class="mr-auto min-w-0"><p class="truncate text-sm font-semibold">{{ profileName || data.slug }}</p><p class="text-xs text-zinc-500">{{ isPrimaryAdmin && targetProfile ? `Compte : ${targetProfile.full_name || targetProfile.email} · ` : '' }}{{ saveLabel }}</p></div>
        <button v-if="isPrimaryAdmin" type="button" class="btn btn-outline" @click="chooseAnotherPortfolio">Autre portfolio</button>
        <a v-if="row?.url" :href="row.url" target="_blank" rel="noopener" class="btn btn-outline hidden sm:inline-flex"><ExternalLink class="size-4" /> Voir le site</a>
        <button type="button" class="btn btn-outline lg:hidden" @click="showPreview = !showPreview"><component :is="showPreview ? Pencil : Eye" class="size-4" /><span class="hidden sm:inline">{{ showPreview ? 'Modifier' : 'Aperçu' }}</span></button>
        <button type="button" class="btn btn-primary" :disabled="busy || saveState === 'saving'" @click="publish"><Rocket class="size-4" /><span>{{ busy ? 'Publication…' : row?.url ? 'Mettre à jour' : 'Publier mon portfolio' }}</span></button>
      </header>

      <div class="grid min-h-[calc(100dvh-125px)] gap-4 lg:grid-cols-[minmax(390px,470px)_minmax(0,1fr)]">
        <section class="flex min-h-[70dvh] flex-col overflow-hidden rounded-lg border border-zinc-200 bg-white" :class="showPreview ? 'hidden lg:flex' : 'flex'">
          <nav class="grid grid-cols-2 gap-1 border-b border-zinc-200 p-2 sm:grid-cols-3">
            <button v-for="(item, index) in tabs" :key="item.id" type="button" class="rounded-md px-2 py-2 text-xs font-semibold transition" :class="tab === index ? 'bg-brand-50 text-brand-700' : 'text-zinc-500 hover:bg-zinc-50'" @click="tab = index">{{ item.label }}</button>
          </nav>
          <div class="flex-1 space-y-6 overflow-y-auto p-4 sm:p-5">
            <template v-if="selected === 'profile'">
              <div class="space-y-4">
                <div><h2 class="text-lg font-bold">Identité</h2><p class="text-sm text-zinc-500">Le modèle graphique est identique pour tous les portfolios PRO.</p></div>
                <ImageUpload v-model="data.content.profile.photo" label="Photo de profil" />
                <ImageUpload v-model="data.content.profile.logo" label="Logo" />
                <ImageUpload v-model="data.content.profile.banner" label="Bannière de la page d'accueil" />
                <label class="block space-y-1.5"><span class="label">Message de bienvenue</span><input v-model="data.content.welcomeMessage" class="input" placeholder="Bienvenue dans mon univers professionnel" /></label>
                <div class="grid gap-4 sm:grid-cols-2">
                  <label class="space-y-1.5"><span class="label">Prénom</span><input v-model="data.content.profile.firstName" class="input" /></label>
                  <label class="space-y-1.5"><span class="label">Nom</span><input v-model="data.content.profile.lastName" class="input" /></label>
                </div>
                <label class="block space-y-1.5"><span class="label">Fonction professionnelle</span><input v-model="data.content.profile.title" class="input" /></label>
                <label class="block space-y-1.5"><span class="label">Présentation courte</span><textarea v-model="data.content.profile.shortBio" class="input min-h-24" /></label>
                <label class="block space-y-1.5"><span class="label">Biographie complète</span><textarea v-model="data.content.profile.biography" class="input min-h-44" /></label>
              </div>
              <div class="space-y-4 border-t border-zinc-100 pt-5">
                <h2 class="text-lg font-bold">Coordonnées</h2>
                <label class="block space-y-1.5"><span class="label">E-mail</span><input v-model="data.content.profile.email" class="input" type="email" /></label>
                <label class="block space-y-1.5"><span class="label">Téléphone</span><input v-model="data.content.profile.phone" class="input" type="tel" /></label>
                <label class="block space-y-1.5"><span class="label">WhatsApp</span><input v-model="data.content.profile.whatsapp" class="input" type="tel" placeholder="Ex. +229..." /></label>
                <label class="block space-y-1.5"><span class="label">Ville / région</span><input v-model="data.content.profile.location" class="input" /></label>
                <label class="block space-y-1.5"><span class="label">Adresse professionnelle</span><input v-model="data.content.profile.address" class="input" /></label>
                <label class="block space-y-1.5"><span class="label">Site web</span><input v-model="data.content.profile.website" class="input" type="url" /></label>
                <div class="flex items-center"><h3 class="mr-auto font-semibold">Réseaux sociaux</h3><button type="button" class="btn btn-outline" @click="addSocial">Ajouter un lien</button></div>
                <div v-for="(social, index) in socialFields" :key="index" class="grid gap-2 sm:grid-cols-[1fr_2fr_auto]"><input v-model="social.label" class="input" placeholder="Réseau" /><input v-model="social.url" class="input" type="url" placeholder="https://…" /><button type="button" class="btn btn-danger" aria-label="Retirer ce lien" @click="removeSocial(index)">×</button></div>
              </div>
            </template>

            <template v-else-if="selected === 'career'">
              <section class="space-y-3"><h2 class="text-lg font-bold">Expériences professionnelles</h2><ProCollectionEditor :items="data.content.experience" :create="createCareer" :title="title" :fields="careerFields" add-label="Ajouter une expérience" /></section>
              <section class="space-y-3"><h2 class="text-lg font-bold">Formations et diplômes</h2><ProCollectionEditor :items="data.content.education" :create="createCareer" :title="title" :fields="careerFields" add-label="Ajouter une formation" /></section>
              <section class="space-y-3"><h2 class="text-lg font-bold">Compétences</h2><textarea v-model="skills" class="input min-h-28" placeholder="Une compétence par ligne" /></section>
              <section class="space-y-3"><h2 class="text-lg font-bold">Réalisations</h2><textarea v-model="achievements" class="input min-h-24" placeholder="Une réalisation par ligne" /></section>
              <section class="space-y-3"><h2 class="text-lg font-bold">Distinctions</h2><textarea v-model="distinctions" class="input min-h-24" placeholder="Une distinction par ligne" /></section>
              <section class="space-y-3"><h2 class="text-lg font-bold">Certifications</h2><textarea v-model="certifications" class="input min-h-24" placeholder="Une certification par ligne" /></section>
              <section class="space-y-3"><h2 class="text-lg font-bold">Projets</h2><ProCollectionEditor :items="data.content.projects" :create="createProject" :title="title" :fields="projectFields" add-label="Ajouter un projet" /></section>
            </template>

            <template v-else-if="selected === 'services'">
              <section class="space-y-3"><h2 class="text-lg font-bold">Services et coaching</h2><ProCollectionEditor :items="data.content.services" :create="createService" :title="title" :fields="serviceFields" add-label="Ajouter un service" /></section>
              <section class="space-y-3"><h2 class="text-lg font-bold">Offres professionnelles</h2><ProCollectionEditor :items="data.content.offers" :create="createService" :title="title" :fields="serviceFields" add-label="Ajouter une offre" /></section>
              <section class="space-y-3"><h2 class="text-lg font-bold">Activités</h2><ProCollectionEditor :items="data.content.activities" :create="createService" :title="title" :fields="serviceFields" add-label="Ajouter une activité" /></section>
            </template>

            <template v-else-if="selected === 'content'">
              <section class="space-y-3"><h2 class="text-lg font-bold">Blog et actualités</h2><ProCollectionEditor :items="data.content.articles" :create="createArticle" :title="title" :fields="articleFields" add-label="Écrire un article" /></section>
              <section class="space-y-3"><h2 class="text-lg font-bold">Livres et publications</h2><ProCollectionEditor :items="data.content.books" :create="createBook" :title="title" :fields="bookFields" add-label="Ajouter un ouvrage" /></section>
              <section class="space-y-3"><h2 class="text-lg font-bold">Émissions</h2><ProCollectionEditor :items="data.content.shows" :create="createShow" :title="title" :fields="showFields" add-label="Ajouter une émission" /></section>
              <section class="space-y-3"><h2 class="text-lg font-bold">Galerie photos</h2><ProCollectionEditor :items="data.content.photos" :create="createPhoto" :title="title" :fields="photoFields" add-label="Ajouter une photo" /></section>
              <section class="space-y-3"><h2 class="text-lg font-bold">Vidéothèque</h2><ProCollectionEditor :items="data.content.videos" :create="createVideo" :title="title" :fields="videoFields" add-label="Ajouter une vidéo" /></section>
              <section class="space-y-3"><h2 class="text-lg font-bold">Citations</h2><ProCollectionEditor :items="data.content.quotes" :create="createQuote" :title="title" :fields="quoteFields" add-label="Ajouter une citation" /></section>
              <section class="space-y-3"><h2 class="text-lg font-bold">Témoignages</h2><p class="text-sm text-zinc-500">Seuls les témoignages validés sont visibles publiquement.</p><ProCollectionEditor :items="data.content.testimonials" :create="createTestimonial" :title="title" :fields="testimonialFields" add-label="Ajouter un témoignage" /></section>
            </template>

            <template v-else-if="selected === 'cv'">
              <section class="space-y-3">
                <div><h2 class="text-lg font-bold">CV professionnel</h2><p class="text-sm text-zinc-500">Générez votre CV PDF à partir de votre profil, de votre parcours et des informations déjà saisies.</p></div>
                <button type="button" class="btn btn-primary" :disabled="cvBusy" @click="createAndDownloadProCv">
                  <LoaderCircle v-if="cvBusy" class="size-4 animate-spin" />
                  <span v-else>Créer et ajouter mon CV PDF</span>
                </button>
                <p v-if="cvMessage" class="text-sm" :class="cvMessage.includes('échoué') || cvMessage.includes('Ajoutez') ? 'text-red-600' : 'text-emerald-700'" role="status">{{ cvMessage }}</p>
                <label class="block space-y-1.5"><span class="label">Lien externe du CV (facultatif)</span><input v-model="data.content.cvUrl" class="input" type="url" placeholder="https://..." /></label>
              </section>
              <section class="space-y-3"><h2 class="text-lg font-bold">Langues</h2><ProCollectionEditor :items="data.content.languages" :create="createLanguage" :title="title" :fields="languageFields" add-label="Ajouter une langue" /></section>
              <section class="space-y-3"><h2 class="text-lg font-bold">Références professionnelles</h2><ProCollectionEditor :items="data.content.references" :create="createReference" :title="title" :fields="referenceFields" add-label="Ajouter une référence" /></section>
              <section class="space-y-3"><h2 class="text-lg font-bold">Documents téléchargeables</h2><ProCollectionEditor :items="data.content.documents" :create="createDocument" :title="title" :fields="documentFields" add-label="Ajouter un document" /></section>
              <section class="space-y-3"><h2 class="text-lg font-bold">Valeurs et vision</h2><textarea v-model="values" class="input min-h-24" placeholder="Une valeur par ligne" /></section>
              <section class="space-y-3"><h2 class="text-lg font-bold">Engagements professionnels et associatifs</h2><textarea v-model="commitments" class="input min-h-24" placeholder="Un engagement par ligne" /></section>
              <section class="space-y-3"><h2 class="text-lg font-bold">Partenariats et collaborations</h2><ProCollectionEditor :items="data.content.partnerships" :create="createPartner" :title="title" :fields="partnerFields" add-label="Ajouter un partenaire" /></section>
            </template>

            <template v-else-if="selected === 'sections'">
              <h2 class="text-lg font-bold">Rubriques publiques</h2>
              <p class="text-sm text-zinc-500">Masquer une rubrique ne supprime pas son contenu.</p>
              <div class="mt-4 space-y-2">
                <div v-for="(section, index) in data.content.sections" :key="section.id" class="flex items-center gap-2 rounded-md border border-zinc-200 px-3 py-2">
                  <label class="flex min-w-0 flex-1 items-center gap-3"><input v-model="section.enabled" type="checkbox" class="size-4 shrink-0 accent-brand-600" /><span class="truncate font-semibold">{{ section.label }}</span></label>
                  <button type="button" class="btn btn-ghost !px-2" :disabled="index === 0" aria-label="Monter la rubrique" @click="moveSection(index, -1)">↑</button>
                  <button type="button" class="btn btn-ghost !px-2" :disabled="index === data.content.sections.length - 1" aria-label="Descendre la rubrique" @click="moveSection(index, 1)">↓</button>
                </div>
              </div>
            </template>

            <template v-else-if="selected === 'design'">
              <h2 class="text-lg font-bold">Identité graphique</h2>
              <div class="grid gap-4 sm:grid-cols-2">
                <label class="space-y-1.5"><span class="label">Univers</span><select v-model="data.content.settings.theme" class="input"><option value="editorial">Éditorial</option><option value="executive">Exécutif</option><option value="creator">Créatif</option><option value="academic">Académique</option></select></label>
                <label class="space-y-1.5"><span class="label">Disposition</span><select v-model="data.content.settings.layout" class="input"><option value="immersive">Immersive</option><option value="structured">Structurée</option><option value="split">Deux colonnes</option></select></label>
                <label class="space-y-1.5"><span class="label">Couleur principale</span><input v-model="data.content.settings.primary" type="color" class="h-11 w-full rounded-md border border-zinc-200 p-1" /></label>
                <label class="space-y-1.5"><span class="label">Couleur d'accent</span><input v-model="data.content.settings.accent" type="color" class="h-11 w-full rounded-md border border-zinc-200 p-1" /></label>
                <label class="space-y-1.5"><span class="label">Fond</span><input v-model="data.content.settings.background" type="color" class="h-11 w-full rounded-md border border-zinc-200 p-1" /></label>
                <label class="space-y-1.5"><span class="label">Texte</span><input v-model="data.content.settings.text" type="color" class="h-11 w-full rounded-md border border-zinc-200 p-1" /></label>
                <label class="space-y-1.5"><span class="label">Titres</span><select v-model="data.content.settings.headingFont" class="input"><option>Saira</option><option>Playfair Display</option><option>DM Sans</option><option>Space Grotesk</option></select></label>
                <label class="space-y-1.5"><span class="label">Corps de texte</span><select v-model="data.content.settings.bodyFont" class="input"><option>DM Sans</option><option>Muli</option><option>Source Sans 3</option><option>Manrope</option></select></label>
              </div>
            </template>

            <template v-else>
              <h2 class="text-lg font-bold">Calendrier et événements</h2>
              <ProCollectionEditor :items="data.content.events" :create="createEvent" :title="title" :fields="eventFields" add-label="Ajouter un événement" />
            </template>
          </div>
        </section>

        <section class="min-h-[70dvh] flex-col rounded-lg border border-zinc-200 bg-white p-3 sm:p-4" :class="showPreview ? 'flex' : 'hidden lg:flex'">
          <div class="mb-3 flex justify-center"><div class="inline-flex rounded-md border border-zinc-200 bg-white p-1"><button v-for="mode in ['desktop','mobile'] as const" :key="mode" type="button" class="btn !px-3 !py-1.5" :class="previewMode === mode ? 'bg-zinc-900 text-white' : 'text-zinc-500'" @click="previewMode = mode"><component :is="mode === 'desktop' ? Monitor : Smartphone" class="size-4" />{{ mode === 'desktop' ? 'Ordinateur' : 'Téléphone' }}</button></div></div>
          <div class="min-h-0 flex-1 overflow-hidden rounded-md border border-zinc-200 bg-white">
            <SitePreview v-if="previewMode === 'desktop'" :html="html" interactive class="h-full" />
            <div v-else class="mx-auto h-full w-[400px] max-w-full overflow-hidden rounded-[2rem] border-[9px] border-zinc-900 bg-white"><SitePreview :html="html" :width="380" interactive class="h-full" /></div>
          </div>
          <a v-if="publicUrl" :href="publicUrl" target="_blank" rel="noopener" class="btn btn-outline mt-3"><ExternalLink class="size-4" /> Ouvrir le site public</a>
        </section>
      </div>
      <p v-if="message" class="alert fixed inset-x-4 bottom-4 z-40 shadow-lg sm:left-auto sm:w-96">{{ message }}</p>
    </div>

    <Modal v-model="showPaymentDialog" title="Publier votre portfolio FOLIO PRO">
      <div class="space-y-4">
        <p class="text-zinc-600">Votre portfolio est prêt à être publié. Un paiement unique de <strong class="text-zinc-950">5 000 FCFA</strong> active FOLIO PRO et autorise sa mise en ligne.</p>
        <ul class="space-y-1 text-sm text-zinc-600">
          <li>Paiement unique</li>
          <li>Aucun abonnement</li>
          <li>Aucun renouvellement automatique</li>
        </ul>
        <p class="text-sm text-zinc-500">Votre brouillon reste enregistré si le paiement est annulé ou échoue.</p>
        <div class="flex flex-wrap justify-end gap-2 pt-2">
          <button type="button" class="btn btn-outline" @click="showPaymentDialog = false">Continuer la modification</button>
          <button type="button" class="btn btn-primary" :disabled="activationBusy" @click="payAndPublish"><LoaderCircle v-if="activationBusy" class="size-4 animate-spin" /> Payer et publier mon portfolio</button>
        </div>
      </div>
    </Modal>
  </div>
</template>