export const PRO_DESIGN = {
  background: '#ffffff',
  text: '#121212',
  heading: '#232323',
  primary: '#173d58',
  accent: '#c8a96b',
  bodyFont: 'Muli',
  headingFont: 'Saira',
} as const

export interface ProProfile {
  firstName: string
  lastName: string
  title: string
  shortBio: string
  biography: string
  photo: string
  logo: string
  banner: string
  email: string
  phone: string
  whatsapp: string
  location: string
  address: string
  website: string
  socials: { label: string; url: string }[]
}

export interface ProSectionSettings {
  id: 'home' | 'about' | 'services' | 'career' | 'projects' | 'events' | 'articles' | 'books' | 'media' | 'gallery' | 'videos' | 'testimonials' | 'contact'
  label: string
  enabled: boolean
}

export interface ProDesignSettings {
  theme: 'editorial' | 'executive' | 'creator' | 'academic'
  layout: 'immersive' | 'structured' | 'split'
  background: string
  text: string
  primary: string
  accent: string
  headingFont: 'Saira' | 'Playfair Display' | 'DM Sans' | 'Space Grotesk'
  bodyFont: 'DM Sans' | 'Muli' | 'Source Sans 3' | 'Manrope'
}

export interface ProPartner {
  name: string
  role: string
  link: string
  logo: string
}

export interface ProReference {
  name: string
  role: string
  email: string
  phone: string
}

export interface ProLanguage {
  name: string
  level: string
}

export interface ProDocument {
  title: string
  url: string
  publishedAt: string
}

export interface ProCareerItem {
  title: string
  organization: string
  location: string
  startDate: string
  endDate: string
  description: string
}

export interface ProService {
  title: string
  description: string
  link: string
}

export interface ProProject {
  title: string
  category: string
  description: string
  image: string
  link: string
}

export interface ProArticle {
  title: string
  slug: string
  category: string
  cover: string
  summary: string
  body: string
  publishedAt: string
  published: boolean
}

export interface ProBook {
  title: string
  cover: string
  description: string
  publishedAt: string
  link: string
}

export interface ProMedia {
  title: string
  description: string
  image: string
  link: string
  publishedAt: string
}

export interface ProPhoto {
  album: string
  caption: string
  image: string
}

export interface ProVideo {
  title: string
  description: string
  url: string
  thumbnail: string
}

export interface ProQuote {
  text: string
  author: string
  date: string
}

export interface ProTestimonial {
  name: string
  photo: string
  role: string
  message: string
  approved: boolean
}

export interface ProEvent {
  title: string
  description: string
  date: string
  time: string
  location: string
  image: string
  registrationUrl: string
}

export interface ProContent {
  settings: ProDesignSettings
  sections: ProSectionSettings[]
  profile: ProProfile
  education: ProCareerItem[]
  experience: ProCareerItem[]
  skills: string[]
  achievements: string[]
  distinctions: string[]
  certifications: string[]
  services: ProService[]
  offers: ProService[]
  activities: ProService[]
  projects: ProProject[]
  articles: ProArticle[]
  books: ProBook[]
  shows: ProMedia[]
  photos: ProPhoto[]
  videos: ProVideo[]
  quotes: ProQuote[]
  testimonials: ProTestimonial[]
  events: ProEvent[]
  languages: ProLanguage[]
  references: ProReference[]
  documents: ProDocument[]
  values: string[]
  commitments: string[]
  partnerships: ProPartner[]
  cvUrl: string
  welcomeMessage: string
}

export interface ProPortfolioRow {
  id: string
  user_id: string
  slug: string
  content: ProContent
  url: string | null
  published_at: string | null
  created_at: string
  updated_at: string
}

export const emptyProContent = (): ProContent => ({
  settings: {
    theme: 'editorial', layout: 'immersive', background: '#ffffff', text: '#121212',
    primary: '#173d58', accent: '#c8a96b', headingFont: 'Saira', bodyFont: 'DM Sans',
  },
  sections: [
    { id: 'home', label: 'Accueil', enabled: true }, { id: 'about', label: 'À propos', enabled: true },
    { id: 'services', label: 'Activités et expertises', enabled: true }, { id: 'career', label: 'Parcours', enabled: true },
    { id: 'projects', label: 'Projets', enabled: true }, { id: 'events', label: 'Événements', enabled: true },
    { id: 'articles', label: 'Actualités', enabled: true }, { id: 'books', label: 'Livres', enabled: true },
    { id: 'media', label: 'Médias', enabled: true }, { id: 'gallery', label: 'Galerie', enabled: true },
    { id: 'videos', label: 'Vidéos', enabled: true }, { id: 'testimonials', label: 'Témoignages', enabled: true },
    { id: 'contact', label: 'Contact', enabled: true },
  ],
  profile: {
    firstName: '', lastName: '', title: '', shortBio: '', biography: '', photo: '', logo: '', banner: '',
    email: '', phone: '', whatsapp: '', location: '', address: '', website: '', socials: [],
  },
  education: [], experience: [], skills: [], achievements: [], distinctions: [], certifications: [],
  services: [], offers: [], activities: [], projects: [], articles: [], books: [], shows: [],
  photos: [], videos: [], quotes: [], testimonials: [], events: [],
  languages: [], references: [], documents: [], values: [], commitments: [], partnerships: [], cvUrl: '', welcomeMessage: '',
})

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
const text = (value: unknown) => typeof value === 'string' ? value : ''
const rows = <T>(value: unknown, map: (row: Record<string, unknown>) => T): T[] =>
  Array.isArray(value) ? value.map((item) => map(record(item))) : []
const strings = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []

export function normalizeProContent(raw: unknown): ProContent {
  const source = record(raw)
  const profile = record(source.profile)
  const mapCareer = (item: Record<string, unknown>): ProCareerItem => ({
    title: text(item.title), organization: text(item.organization), location: text(item.location),
    startDate: text(item.startDate), endDate: text(item.endDate), description: text(item.description),
  })
  const mapService = (item: Record<string, unknown>): ProService => ({
    title: text(item.title), description: text(item.description), link: text(item.link),
  })

  const defaults = emptyProContent()
  const settingsSource = record(source.settings)
  const settings: ProDesignSettings = {
    theme: settingsSource.theme === 'executive' || settingsSource.theme === 'creator' || settingsSource.theme === 'academic' ? settingsSource.theme : 'editorial',
    layout: settingsSource.layout === 'structured' || settingsSource.layout === 'split' ? settingsSource.layout : 'immersive',
    background: /^#[0-9a-f]{6}$/i.test(text(settingsSource.background)) ? text(settingsSource.background) : defaults.settings.background,
    text: /^#[0-9a-f]{6}$/i.test(text(settingsSource.text)) ? text(settingsSource.text) : defaults.settings.text,
    primary: /^#[0-9a-f]{6}$/i.test(text(settingsSource.primary)) ? text(settingsSource.primary) : defaults.settings.primary,
    accent: /^#[0-9a-f]{6}$/i.test(text(settingsSource.accent)) ? text(settingsSource.accent) : defaults.settings.accent,
    headingFont: ['Saira', 'Playfair Display', 'DM Sans', 'Space Grotesk'].includes(text(settingsSource.headingFont)) ? settingsSource.headingFont as ProDesignSettings['headingFont'] : defaults.settings.headingFont,
    bodyFont: ['DM Sans', 'Muli', 'Source Sans 3', 'Manrope'].includes(text(settingsSource.bodyFont)) ? settingsSource.bodyFont as ProDesignSettings['bodyFont'] : defaults.settings.bodyFont,
  }
  const sectionIds = defaults.sections.map((item) => item.id)
  const sections = Array.isArray(source.sections)
    ? sectionIds.map((id) => {
        const found = rows(source.sections, (item) => item).find((item) => item.id === id)
        const fallback = defaults.sections.find((item) => item.id === id)!
        return found ? { id, label: text(found.label) || fallback.label, enabled: found.enabled !== false } : fallback
      })
    : defaults.sections

  return {
    settings,
    sections,
    profile: {
      firstName: text(profile.firstName), lastName: text(profile.lastName), title: text(profile.title),
      shortBio: text(profile.shortBio), biography: text(profile.biography), photo: text(profile.photo),
      logo: text(profile.logo), banner: text(profile.banner),
      email: text(profile.email), phone: text(profile.phone), whatsapp: text(profile.whatsapp),
      location: text(profile.location), address: text(profile.address), website: text(profile.website),
      socials: rows(profile.socials, (item) => ({ label: text(item.label), url: text(item.url) })),
    },
    education: rows(source.education, mapCareer),
    experience: rows(source.experience, mapCareer),
    skills: strings(source.skills), achievements: strings(source.achievements),
    distinctions: strings(source.distinctions), certifications: strings(source.certifications),
    services: rows(source.services, mapService), offers: rows(source.offers, mapService),
    activities: rows(source.activities, mapService),
    projects: rows(source.projects, (item) => ({
      title: text(item.title), category: text(item.category), description: text(item.description),
      image: text(item.image), link: text(item.link),
    })),
    articles: rows(source.articles, (item) => ({
      title: text(item.title), slug: text(item.slug), category: text(item.category), cover: text(item.cover),
      summary: text(item.summary), body: text(item.body), publishedAt: text(item.publishedAt),
      published: item.published === true,
    })),
    books: rows(source.books, (item) => ({
      title: text(item.title), cover: text(item.cover), description: text(item.description),
      publishedAt: text(item.publishedAt), link: text(item.link),
    })),
    shows: rows(source.shows, (item) => ({
      title: text(item.title), description: text(item.description), image: text(item.image),
      link: text(item.link), publishedAt: text(item.publishedAt),
    })),
    photos: rows(source.photos, (item) => ({
      album: text(item.album), caption: text(item.caption), image: text(item.image),
    })),
    videos: rows(source.videos, (item) => ({
      title: text(item.title), description: text(item.description), url: text(item.url),
      thumbnail: text(item.thumbnail),
    })),
    quotes: rows(source.quotes, (item) => ({
      text: text(item.text), author: text(item.author), date: text(item.date),
    })),
    testimonials: rows(source.testimonials, (item) => ({
      name: text(item.name), photo: text(item.photo), role: text(item.role),
      message: text(item.message), approved: item.approved === true,
    })),
    events: rows(source.events, (item) => ({
      title: text(item.title), description: text(item.description), date: text(item.date),
      time: text(item.time), location: text(item.location), image: text(item.image),
      registrationUrl: text(item.registrationUrl),
    })),
    languages: rows(source.languages, (item) => ({ name: text(item.name), level: text(item.level) })),
    references: rows(source.references, (item) => ({ name: text(item.name), role: text(item.role), email: text(item.email), phone: text(item.phone) })),
    documents: rows(source.documents, (item) => ({ title: text(item.title), url: text(item.url), publishedAt: text(item.publishedAt) })),
    values: strings(source.values), commitments: strings(source.commitments),
    partnerships: rows(source.partnerships, (item) => ({ name: text(item.name), role: text(item.role), link: text(item.link), logo: text(item.logo) })),
    cvUrl: text(source.cvUrl), welcomeMessage: text(source.welcomeMessage),
  }
}

export function fromStandardContent(content: {
  name?: string
  headline?: string
  bio?: string
  avatar?: string
  email?: string
  phone?: string
  location?: string
  socials?: Record<string, string>
  skills?: string[]
  experiences?: { role?: string; org?: string; period?: string; text?: string }[]
  education?: { role?: string; org?: string; period?: string; text?: string }[]
  projects?: { title?: string; category?: string; text?: string; image?: string; url?: string }[]
}): ProContent {
  const [firstName = '', ...lastName] = (content.name ?? '').trim().split(/\s+/)
  const careerItem = (item: { role?: string; org?: string; period?: string; text?: string }): ProCareerItem => ({
    title: item.role ?? '', organization: item.org ?? '', location: '',
    startDate: item.period ?? '', endDate: '', description: item.text ?? '',
  })
  return {
    ...emptyProContent(),
    profile: {
      ...emptyProContent().profile,
      firstName, lastName: lastName.join(' '), title: content.headline ?? '',
      shortBio: content.bio ?? '', biography: content.bio ?? '', photo: content.avatar ?? '',
      email: content.email ?? '', phone: content.phone ?? '', location: content.location ?? '',
      socials: Object.entries(content.socials ?? {}).filter(([, url]) => url).map(([label, url]) => ({ label, url })),
    },
    experience: (content.experiences ?? []).map(careerItem),
    education: (content.education ?? []).map(careerItem),
    skills: [...(content.skills ?? [])],
    projects: (content.projects ?? []).map((project) => ({
      title: project.title ?? '', category: project.category ?? '', description: project.text ?? '',
      image: project.image ?? '', link: project.url ?? '',
    })),
  }
}