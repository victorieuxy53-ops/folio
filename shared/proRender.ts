import { PRO_DESIGN, type ProContent, type ProPortfolioRow } from './proPortfolio.js'

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)
const safeUrl = (value: string) => {
  const url = value.trim()
  return /^https:\/\/[^\s<>"']+$/i.test(url) ? url : ''
}
const safeLink = (value: string) => {
  const url = value.trim()
  if (/^(https:\/\/|mailto:|tel:)[^\s<>"']+$/i.test(url)) return url
  return /^[\w-]+(\.[\w-]+)+(\/[^\s<>"']*)?$/.test(url) ? `https://${url}` : ''
}
const text = (value: string) => escapeHtml(value.trim())
const paragraphs = (value: string) => value.trim().split(/\n\s*\n/).filter(Boolean)
  .map((part) => `<p>${text(part).replace(/\n/g, '<br>')}</p>`).join('')
const dateLabel = (value: string) => {
  if (!value) return ''
  const date = new Date(`${value}T00:00:00`)
  return Number.isNaN(date.getTime()) ? text(value) : escapeHtml(new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }).format(date))
}
const image = (url: string, alt: string, cls = '') => {
  const src = safeUrl(url)
  return src ? `<img class="${cls}" src="${escapeHtml(src)}" alt="${text(alt)}" loading="lazy">` : ''
}
const sectionHeading = (eyebrow: string, title: string) =>
  `<header class="section-heading"><p>${text(eyebrow)}</p><h2>${text(title)}</h2><i aria-hidden="true"></i></header>`
const section = (id: string, eyebrow: string, title: string, body: string) =>
  body ? `<section class="content-section" id="${id}">${sectionHeading(eyebrow, title)}<div class="section-inner">${body}</div></section>` : ''

const careerCards = (items: ProContent['experience']) => items.map((item) =>
  `<article class="timeline-item"><p class="meta">${[item.startDate, item.endDate].filter(Boolean).map(dateLabel).join(' - ')}</p><h3>${text(item.title)}</h3><p class="organization">${text(item.organization)}${item.location ? ` · ${text(item.location)}` : ''}</p>${paragraphs(item.description)}</article>`,
).join('')

const serviceCards = (items: ProContent['services']) => items.map((item) => {
  const href = safeLink(item.link)
  return `<article class="feature-item"><span class="number">${String(items.indexOf(item) + 1).padStart(2, '0')}</span><h3>${text(item.title)}</h3>${paragraphs(item.description)}${href ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener">En savoir plus <b aria-hidden="true">↗</b></a>` : ''}</article>`
}).join('')

const projectCards = (items: ProContent['projects']) => items.map((item) => {
  const href = safeLink(item.link)
  return `<article class="project-item">${item.image ? image(item.image, item.title, 'project-image') : '<div class="project-image project-placeholder" aria-hidden="true"></div>'}<div class="project-copy"><p class="meta">${text(item.category)}</p><h3>${text(item.title)}</h3>${paragraphs(item.description)}${href ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener">Découvrir ↗</a>` : ''}</div></article>`
}).join('')

const articleCards = (items: ProContent['articles']) => items.filter((item) => item.published).map((item) => {
  const id = `article-${item.slug.replace(/[^a-z0-9-]/gi, '')}`
  return `<article class="article-item" id="${id}" data-search="${text(`${item.title} ${item.category} ${item.summary}`)}">${item.cover ? image(item.cover, item.title, 'article-cover') : ''}<div class="article-copy"><p class="meta">${text(item.category)}${item.publishedAt ? ` · ${dateLabel(item.publishedAt)}` : ''}</p><h3>${text(item.title)}</h3>${paragraphs(item.summary)}<div class="article-actions"><details><summary>Lire l’article</summary><div class="article-body">${paragraphs(item.body)}</div></details><button type="button" data-share-title="${text(item.title)}" aria-label="Partager ${text(item.title)}">Partager</button></div></div></article>`
}).join('')

const bookCards = (items: ProContent['books']) => items.map((item) => {
  const href = safeLink(item.link)
  return `<article class="book-item">${item.cover ? image(item.cover, item.title, 'book-cover') : '<div class="book-cover book-placeholder" aria-hidden="true"></div>'}<div><p class="meta">${dateLabel(item.publishedAt)}</p><h3>${text(item.title)}</h3>${paragraphs(item.description)}${href ? `<a class="button-link" href="${escapeHtml(href)}" target="_blank" rel="noopener">Consulter / commander ↗</a>` : ''}</div></article>`
}).join('')

const mediaCards = (items: ProContent['shows']) => items.map((item) => {
  const href = safeLink(item.link)
  return `<article class="media-item">${item.image ? image(item.image, item.title, 'media-image') : ''}<div><p class="meta">${dateLabel(item.publishedAt)}</p><h3>${text(item.title)}</h3>${paragraphs(item.description)}${href ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener">Voir le contenu ↗</a>` : ''}</div></article>`
}).join('')

const photoCards = (items: ProContent['photos']) => items.map((item) => {
  const src = safeUrl(item.image)
  return src ? `<a class="photo-item" href="${escapeHtml(src)}" data-lightbox="${escapeHtml(src)}" aria-label="Agrandir ${text(item.caption || item.album)}">${image(src, item.caption || item.album, '')}<span>${text(item.caption || item.album)}</span></a>` : ''
}).join('')

const youtubeId = (value: string) => {
  try {
    const url = new URL(value)
    if (url.hostname.endsWith('youtu.be')) return url.pathname.slice(1).split('/')[0] ?? ''
    if (url.hostname.includes('youtube.com')) return url.searchParams.get('v') ?? url.pathname.split('/').filter(Boolean).at(-1) ?? ''
  } catch { return '' }
  return ''
}
const vimeoId = (value: string) => {
  try {
    const url = new URL(value)
    return url.hostname.includes('vimeo.com') ? url.pathname.split('/').filter(Boolean).at(-1) ?? '' : ''
  } catch { return '' }
}
const videoCards = (items: ProContent['videos']) => items.map((item) => {
  const youtube = youtubeId(item.url)
  const vimeo = vimeoId(item.url)
  const embed = youtube && /^[\w-]{6,20}$/.test(youtube) ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(youtube)}`
    : vimeo && /^\d{5,15}$/.test(vimeo) ? `https://player.vimeo.com/video/${encodeURIComponent(vimeo)}` : ''
  const href = safeLink(item.url)
  const thumbnail = safeUrl(item.thumbnail)
  return `<article class="video-item">${embed ? `<iframe src="${embed}" title="${text(item.title)}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>` : thumbnail ? image(thumbnail, item.title, 'video-thumb') : ''}<div><h3>${text(item.title)}</h3>${paragraphs(item.description)}${!embed && href ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener">Regarder la vidéo ↗</a>` : ''}</div></article>`
}).join('')

const eventCards = (items: ProContent['events']) => [...items].sort((a, b) => a.date.localeCompare(b.date)).map((item) => {
  const href = safeLink(item.registrationUrl)
  return `<article class="event-item">${item.image ? image(item.image, item.title, 'event-image') : ''}<div class="event-date"><strong>${text(item.date.slice(8, 10) || '—')}</strong><span>${text(item.date.slice(0, 7))}</span></div><div><h3>${text(item.title)}</h3><p class="meta">${dateLabel(item.date)}${item.time ? ` · ${text(item.time)}` : ''}${item.location ? ` · ${text(item.location)}` : ''}</p>${paragraphs(item.description)}${href ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener">S’inscrire ↗</a>` : ''}</div></article>`
}).join('')

const quoteCards = (items: ProContent['quotes']) => items.map((item) =>
  `<blockquote class="quote-item"><span aria-hidden="true">“</span><p>${text(item.text)}</p><footer>${text(item.author)}${item.date ? ` · ${dateLabel(item.date)}` : ''}</footer></blockquote>`,
).join('')

const testimonialCards = (items: ProContent['testimonials']) => items.filter((item) => item.approved).map((item) =>
  `<figure class="testimonial-item">${item.photo ? image(item.photo, item.name, 'testimonial-avatar') : ''}<blockquote>${paragraphs(item.message)}</blockquote><figcaption><strong>${text(item.name)}</strong>${item.role ? `<span>${text(item.role)}</span>` : ''}</figcaption></figure>`,
).join('')

const sectionEnabled = (content: ProContent, id: ProContent['sections'][number]['id']) =>
  content.sections.find((section) => section.id === id)?.enabled !== false

function navigation(name: string, content: ProContent, routes = false) {
  const href = (section: string) => routes ? (section === 'home' ? '/' : `/${section}/`) : `#${section}`
  const links: [string, string, boolean][] = [
    ['about', 'À propos', sectionEnabled(content, 'about')],
    ['coaching', 'Activités', sectionEnabled(content, 'services') && content.services.length + content.offers.length + content.activities.length > 0],
    ['career', 'Parcours', sectionEnabled(content, 'career')],
    ['engagements', 'Projets', sectionEnabled(content, 'projects')],
    ['calendar', 'Événements', sectionEnabled(content, 'events') && content.events.length > 0],
    ['blog', 'Actualités', sectionEnabled(content, 'articles') && content.articles.some((article) => article.published)],
  ]
  const resources: [string, string, boolean][] = [
    ['books', 'Livres', sectionEnabled(content, 'books') && content.books.length > 0],
    ['shows', 'Émissions', sectionEnabled(content, 'media') && content.shows.length > 0],
    ['gallery', 'Galerie', sectionEnabled(content, 'gallery') && content.photos.length > 0],
    ['videos', 'Vidéos', sectionEnabled(content, 'videos') && content.videos.length > 0],
    ['quotes', 'Citations', content.quotes.length > 0],
    ['testimonials', 'Témoignages', sectionEnabled(content, 'testimonials') && content.testimonials.some((item) => item.approved)],
  ]
  const resourceLinks = resources.filter(([, , visible]) => visible)
    .map(([id, label]) => `<a href="#${id}">${label}</a>`).join('')
  const hasContact = !!(content.profile.email || content.profile.phone || content.profile.location
    || safeLink(content.profile.website) || content.profile.socials.some((social) => safeLink(social.url)))
  const enabledLinks = links.filter(([, , visible]) => visible)
  const routeResources = resources.map(([id, label, visible]) => {
    const route = id === 'books' ? 'livres' : id === 'shows' ? 'medias' : id === 'gallery' ? 'galerie' : id === 'videos' ? 'videos' : id === 'quotes' ? 'medias' : id === 'testimonials' ? 'temoignages' : id
    return [id, label, visible, route] as [string, string, boolean, string]
  })
  const resourceMarkup = routes
    ? routeResources.filter(([, , visible]) => visible).map(([, label, , route]) => `<a href="/${route}/">${label}</a>`).join('')
    : resourceLinks
  const routeLinks: [string, string, string][] = routes
    ? enabledLinks.map(([id, label]) => [id, label, id === 'coaching' ? 'activites' : id === 'career' ? 'parcours' : id === 'engagements' ? 'projets' : id === 'calendar' ? 'evenements' : id === 'blog' ? 'actualites' : id === 'about' ? 'a-propos' : id])
    : enabledLinks.map(([id, label]) => [id, label, id])
  return `<header class="site-header"><a class="brand" href="${href('home')}" aria-label="Accueil ${text(name)}"><span>${text(name)}</span></a><button class="menu-toggle" type="button" aria-label="Ouvrir le menu" aria-expanded="false"><i></i><i></i><i></i></button><nav class="site-nav" aria-label="Navigation principale">${sectionEnabled(content, 'home') ? `<a href="${href('home')}">Accueil</a>` : ''}${routeLinks.map(([id, label, route]) => `<a href="${routes ? `/${route}/` : `#${id}`}">${label}</a>`).join('')}${resourceMarkup ? `<details><summary>Ressources</summary><div class="submenu">${resourceMarkup}</div></details>` : ''}${hasContact && sectionEnabled(content, 'contact') ? `<a class="nav-contact" href="${routes ? '/contact/' : '#contact'}">Contact</a>` : ''}</nav></header>`
}

function baseStyle() {
  const { background, text: foreground, heading, primary, accent, bodyFont, headingFont } = PRO_DESIGN
  return `<style>
@import url('https://fonts.googleapis.com/css2?family=Muli:wght@300;400;600;700&family=Saira:wght@600;700;800&display=swap');
:root{--paper:${background};--ink:${foreground};--heading:${heading};--blue:${primary};--lavender:${accent};--muted:#6f7074;--line:#e8e8eb;--body:'${bodyFont}',Arial,sans-serif;--display:'${headingFont}',Arial,sans-serif}*{box-sizing:border-box}html{scroll-behavior:smooth;scroll-padding-top:84px}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.7 var(--body);overflow-x:hidden}h1,h2,h3{margin:0;color:var(--heading);font-family:var(--display);line-height:1.12}p{margin:0 0 1em}a{color:inherit;text-underline-offset:4px}img{display:block;max-width:100%}button,input{font:inherit}.site-header{position:fixed;z-index:20;inset:0 0 auto;height:80px;display:flex;align-items:center;padding:0 max(24px,calc((100% - 1160px)/2));background:var(--blue);color:#fff;box-shadow:0 2px 8px #001f5230}.brand{display:flex;align-items:center;margin-right:auto;color:#fff;text-decoration:none;font:700 22px/1 var(--display)}.menu-toggle{display:none;border:0;background:transparent;color:#fff;width:48px;height:48px;align-content:center;gap:5px;cursor:pointer}.menu-toggle i{display:block;width:29px;height:3px;background:#fff}.site-nav{display:flex;align-items:center;gap:4px}.site-nav>a,.site-nav summary{display:block;padding:12px 10px;color:#fff;text-decoration:none;font-size:14px;font-weight:700;cursor:pointer;white-space:nowrap}.site-nav>a:hover,.site-nav summary:hover{color:#f4e970}.site-nav details{position:relative}.submenu{position:absolute;top:100%;left:0;min-width:200px;padding:8px;background:#fff;box-shadow:0 10px 30px #1112}.submenu a{display:block;padding:8px 12px;color:var(--ink);text-decoration:none;font-size:14px}.submenu a:hover{background:#f4f6fc;color:var(--blue)}.hero{position:relative;display:grid;min-height:620px;height:min(760px,100svh);margin-top:80px;overflow:hidden;background:#092f63;color:#fff}.hero-slide{position:absolute;inset:0;background-position:center;background-size:cover;opacity:0;transition:opacity .8s ease}.hero-slide.active{opacity:1}.hero-slide:after{content:'';position:absolute;inset:0;background:linear-gradient(90deg,#071b43c9,#06234e74 52%,#06182a28)}.hero-slide img{width:100%;height:100%;object-fit:cover}.hero-copy{position:relative;z-index:1;align-self:center;width:min(1120px,calc(100% - 64px));margin:auto;padding:50px 0}.hero-copy .eyebrow{color:#ffdf42;font-size:17px;font-weight:700;text-transform:uppercase}.hero-copy h1{max-width:800px;color:#fff;font-size:64px;font-weight:800;text-transform:uppercase}.hero-copy .summary{max-width:650px;margin-top:24px;font-size:20px}.hero-arrows{position:absolute;z-index:2;inset:50% 3.5% auto;display:flex;justify-content:space-between;pointer-events:none}.hero-arrows button{width:48px;height:48px;border:0;background:#071728b8;color:#fff;font-size:28px;cursor:pointer;pointer-events:auto}.content-section{padding:94px 24px 100px}.section-inner{width:min(1120px,100%);margin:auto}.section-heading{margin:0 auto 55px;text-align:center}.section-heading>p{margin:0 0 14px;color:var(--blue);font-weight:800;font-size:15px;line-height:1.3;text-transform:uppercase}.section-heading h2{font-size:48px;font-weight:800}.section-heading i{position:relative;display:block;width:118px;height:5px;margin:28px auto 0;background:var(--accent)}.section-heading i:after{position:absolute;right:-4px;top:-4px;width:13px;height:13px;border-radius:50%;background:var(--blue);content:''}.about-grid{display:grid;grid-template-columns:minmax(260px,.85fr) minmax(0,1.15fr);gap:62px;align-items:center}.about-photo{max-height:520px;width:100%;object-fit:cover}.about-copy h3{margin-bottom:20px;font-size:30px}.about-copy p{color:#444}.profile-facts{display:flex;flex-wrap:wrap;gap:10px 24px;margin-top:22px;color:var(--blue);font-weight:700}.service-grid,.project-grid,.article-grid,.media-grid,.video-grid,.quote-grid,.testimonial-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:25px}.feature-item{padding:28px 26px;border-top:3px solid var(--blue);background:#f8f9fb}.number{display:block;margin-bottom:25px;color:var(--blue);font:700 28px var(--display)}.feature-item h3,.project-item h3,.article-item h3,.book-item h3,.media-item h3,.video-item h3,.event-item h3{margin:0 0 12px;font-size:23px}.feature-item p,.project-item p,.article-item p,.book-item p,.media-item p,.video-item p,.event-item p{color:#56575c}.feature-item a,.project-item a,.media-item a,.video-item a,.event-item a{color:var(--blue);font-weight:700}.career-grid{display:grid;grid-template-columns:1fr 1fr;gap:55px}.career-grid h3{margin-bottom:30px;font-size:28px}.timeline-item{position:relative;margin:0 0 30px;padding:0 0 6px 24px;border-left:2px solid var(--line)}.timeline-item:before{position:absolute;top:4px;left:-7px;width:12px;height:12px;border:2px solid var(--blue);border-radius:50%;background:#fff;content:''}.timeline-item h3{font-size:21px}.meta{margin:0 0 8px;color:var(--blue)!important;font-size:13px;font-weight:700;text-transform:uppercase}.organization{color:var(--blue)!important;font-weight:700}.text-list{display:flex;flex-wrap:wrap;gap:10px;padding:0;list-style:none}.text-list li{padding:8px 14px;background:#f2f4f8;font-weight:600}.project-item,.article-item,.media-item,.book-item,.video-item,.testimonial-item{overflow:hidden;border:1px solid var(--line);background:#fff}.project-image,.article-cover,.media-image{width:100%;height:230px;object-fit:cover}.project-placeholder{background:linear-gradient(135deg,#0861ee,#c9b2e8)}.project-copy,.article-copy,.media-item>div,.video-item>div{padding:22px}.article-item details{margin-top:16px}.article-item summary{color:var(--blue);font-weight:700;cursor:pointer}.article-body{padding-top:18px}.book-item{display:grid;grid-template-columns:minmax(120px,.7fr) 1.3fr;gap:24px;padding:20px}.book-cover{width:100%;height:235px;object-fit:contain;object-position:center;background:#f5f5f7}.book-placeholder{background:linear-gradient(135deg,#0861ee,#d0b9ee)}.book-item h3{font-size:22px}.button-link{display:inline-block;margin-top:8px;padding:10px 16px;background:var(--blue);color:#fff;text-decoration:none;font-weight:700}.event-list{display:grid;gap:16px}.event-item{display:grid;grid-template-columns:130px 110px minmax(0,1fr);gap:22px;align-items:center;padding:18px 0;border-bottom:1px solid var(--line)}.event-image{width:130px;height:100px;object-fit:cover}.event-date{display:grid;place-content:center;min-height:76px;background:#f3f5f9;text-align:center;color:var(--blue)}.event-date strong{font:800 28px var(--display)}.event-date span{font-size:12px}.photo-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.photo-item{position:relative;display:block;aspect-ratio:1;overflow:hidden;background:#f0f1f3;cursor:zoom-in}.photo-item img{width:100%;height:100%;object-fit:cover;transition:transform .55s}.photo-item:hover img{transform:scale(1.05)}.photo-item span{position:absolute;inset:auto 0 0;padding:26px 12px 12px;background:linear-gradient(transparent,#000b);color:#fff;font-size:13px}.video-item iframe,.video-thumb{width:100%;aspect-ratio:16/9;border:0;object-fit:cover;background:#111}.quote-item{position:relative;margin:0;padding:28px;background:#f8f7fa;border-bottom:3px solid var(--accent)}.quote-item>span{display:block;height:32px;color:var(--blue);font:700 52px/1 var(--display)}.quote-item p{font-size:18px;font-weight:600}.quote-item footer{color:var(--muted);font-size:13px}.testimonial-item{padding:28px}.testimonial-avatar{width:64px;height:64px;border-radius:50%;object-fit:cover}.testimonial-item blockquote{margin:18px 0;color:#45464b}.testimonial-item figcaption strong,.testimonial-item figcaption span{display:block}.testimonial-item figcaption span{color:var(--muted);font-size:13px}.contact-grid{display:grid;grid-template-columns:1fr 1fr;gap:40px}.contact-panel{padding:30px;background:#f5f6f8}.contact-panel h3{margin-bottom:15px;font-size:26px}.contact-links{display:grid;gap:12px}.contact-links a{color:var(--blue);font-weight:700}.site-footer{padding:36px 24px;background:#111c2e;color:#fff}.footer-inner{display:flex;justify-content:space-between;gap:24px;width:min(1120px,100%);margin:auto}.site-footer a{color:#fff}.back-top{position:fixed;right:22px;bottom:20px;z-index:8;display:grid;place-items:center;width:46px;height:46px;border:0;border-radius:50%;background:var(--blue);color:#fff;font-size:22px;opacity:0;pointer-events:none;transition:opacity .2s}.back-top.visible{opacity:1;pointer-events:auto}.lightbox{position:fixed;inset:0;z-index:40;display:none;place-items:center;padding:4vh 4vw;background:#000e}.lightbox.open{display:grid}.lightbox img{max-width:100%;max-height:92vh;object-fit:contain}.lightbox button{position:absolute;top:20px;right:20px;width:46px;height:46px;border:0;border-radius:50%;background:#fff;color:#111;font-size:24px;cursor:pointer}.fade-in{opacity:0;transform:translateY(20px);transition:opacity .7s ease,transform .7s ease}.fade-in.visible{opacity:1;transform:none}:focus-visible{outline:3px solid var(--blue);outline-offset:3px}
@media(max-width:1050px){.site-header{height:72px}.menu-toggle{display:grid}.site-nav{position:fixed;inset:72px 0 0;display:flex;flex-direction:column;align-items:stretch;gap:0;padding:20px 26px 35px;background:var(--blue);overflow:auto;visibility:hidden;opacity:0;transition:opacity .2s,visibility .2s}.menu-open .site-nav{visibility:visible;opacity:1}.site-nav>a,.site-nav summary{padding:11px 4px;font-size:17px}.site-nav details{width:100%}.submenu{position:static;box-shadow:none;background:#0754ce}.submenu a{color:#fff;padding:8px 18px}.hero{min-height:570px;height:calc(86svh - 72px);margin-top:72px}.hero-copy h1{font-size:52px}.section-heading h2{font-size:42px}}
@media(max-width:700px){body{font-size:15px}.hero{min-height:540px;height:calc(82svh - 72px)}.hero-copy{width:calc(100% - 48px)}.hero-copy h1{font-size:38px}.hero-copy .summary{font-size:17px}.hero-arrows{inset:50% 12px auto}.hero-arrows button{width:40px;height:40px}.content-section{padding:70px 20px}.section-heading{margin-bottom:38px}.section-heading h2{font-size:34px}.about-grid,.career-grid,.contact-grid{grid-template-columns:1fr;gap:28px}.about-photo{max-height:430px}.service-grid,.project-grid,.article-grid,.media-grid,.video-grid,.quote-grid,.testimonial-grid{grid-template-columns:1fr}.photo-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.event-item{grid-template-columns:75px 1fr;gap:12px}.event-image{grid-column:1/-1;width:100%;height:170px}.event-date{min-height:70px}.event-item>div:last-child{grid-column:2}.book-item{grid-template-columns:110px 1fr;gap:16px;padding:14px}.book-cover{height:175px}.book-item h3{font-size:19px}.footer-inner{flex-direction:column}.site-footer{padding:30px 20px}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}*,*:before,*:after{transition-duration:.01ms!important;animation-duration:.01ms!important;animation-iteration-count:1!important}.fade-in{opacity:1;transform:none}}
</style>`
}

function style(settings: ProContent['settings']) {
  const googleFamily = (name: string) => name.replaceAll(' ', '+')
  return `${baseStyle()}<style>
@import url('https://fonts.googleapis.com/css2?family=${googleFamily(settings.headingFont)}:wght@600;700;800&family=${googleFamily(settings.bodyFont)}:wght@400;500;600;700&display=swap');
:root{--paper:${settings.background};--ink:${settings.text};--heading:${settings.text};--blue:${settings.primary};--lavender:${settings.accent};--muted:#66727b;--line:${settings.accent}28;--body:'${settings.bodyFont}',Arial,sans-serif;--display:'${settings.headingFont}',Arial,sans-serif}
.site-header{background:color-mix(in srgb,var(--blue) 96%,#050505)}
.hero{background:var(--blue)}
.hero:after{content:'';position:absolute;inset:0;background:linear-gradient(90deg,color-mix(in srgb,var(--blue) 94%,transparent) 0%,color-mix(in srgb,var(--blue) 72%,transparent) 58%,transparent 100%)}
.hero-copy{z-index:2}.hero-copy h1{max-width:900px;font-size:68px}.hero-copy .eyebrow{color:var(--lavender);text-transform:uppercase}
.content-section:nth-of-type(even){background:color-mix(in srgb,var(--lavender) 7%,var(--paper))}
.section-heading h2{font-size:48px}.section-heading>i{background:var(--lavender)}
.timeline-item{border-left-color:var(--lavender)}
.skills-block{margin-bottom:32px}.skills-block h3{margin-bottom:16px;font-size:22px}.skills-block .text-list{display:flex;flex-wrap:wrap;gap:8px;list-style:none;padding:0}.skills-block .text-list li{margin:0;border:1px solid var(--line);border-radius:4px;background:var(--paper);padding:8px 12px;color:var(--ink);font-size:14px}
.article-tools{display:flex;align-items:center;gap:12px;margin:-18px 0 28px}.article-tools label{font-weight:700}.article-tools input{min-width:240px;border:1px solid var(--line);border-radius:4px;background:var(--paper);padding:10px 12px;color:var(--ink)}.article-actions{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}.article-actions button,.testimonial-form button{border:0;border-radius:4px;background:var(--blue);color:#fff;padding:10px 12px;font-weight:700;cursor:pointer}.testimonial-form{display:grid;gap:12px;max-width:680px;margin-top:28px;border-top:1px solid var(--line);padding-top:24px}.testimonial-form input,.testimonial-form textarea{width:100%;border:1px solid var(--line);border-radius:4px;background:var(--paper);padding:12px 14px;color:var(--ink)}.testimonial-form textarea{min-height:130px}
.contact-form{display:grid;gap:12px}.contact-form input,.contact-form textarea{width:100%;border:1px solid var(--line);border-radius:4px;background:var(--paper);padding:12px 14px;color:var(--ink)}.contact-form textarea{min-height:130px}.contact-form button{border:0;border-radius:4px;background:var(--blue);color:#fff;padding:14px 18px;font-weight:700;cursor:pointer}.contact-actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:18px}.contact-actions a{display:inline-flex;border:1px solid var(--line);border-radius:4px;padding:10px 14px;text-decoration:none;font-weight:700}.premium-grid,.cv-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px}.premium-list{display:grid;gap:10px}.premium-list span{display:block;border-bottom:1px solid var(--line);padding:12px 0}.partner-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}.partner-item{border-top:2px solid var(--lavender);padding-top:14px}.partner-item img{width:64px;height:64px;object-fit:contain}.partner-item h3{font-size:18px}.site-footer{background:var(--blue)}
@media(max-width:1050px){.hero-copy h1{font-size:52px}.partner-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:700px){.hero-copy h1{font-size:40px}.section-heading h2{font-size:34px}.premium-grid,.cv-grid{grid-template-columns:1fr}.partner-grid{grid-template-columns:1fr}}
</style>`
}

export function renderProPortfolio(row: Pick<ProPortfolioRow, 'slug' | 'content'>) {
  const content = row.content
  const profile = content.profile
  const name = [profile.firstName, profile.lastName].filter(Boolean).join(' ') || 'Portfolio professionnel'
  const fullTitle = profile.title || 'Professionnel'
  const slides = [profile.banner, profile.photo, ...content.events.map((event) => event.image), ...content.photos.map((photo) => photo.image)]
    .map(safeUrl).filter((url, index, all): url is string => !!url && all.indexOf(url) === index).slice(0, 6)
  const slideMarkup = slides.length ? slides.map((src, index) =>
    `<div class="hero-slide${index === 0 ? ' active' : ''}"${index ? ' aria-hidden="true"' : ''}>${image(src, name)}</div>`,
  ).join('') : '<div class="hero-slide active"></div>'
  const aboutPhoto = profile.photo ? image(profile.photo, name, 'about-photo') : ''
  const career = content.experience.length || content.education.length
    ? `<div class="career-grid">${content.experience.length ? `<div><h3>Expériences professionnelles</h3>${careerCards(content.experience)}</div>` : ''}${content.education.length ? `<div><h3>Formations et diplômes</h3>${careerCards(content.education)}</div>` : ''}</div>`
    : ''
  const skills = content.skills.length ? `<div class="skills-block"><h3>Compétences</h3><ul class="text-list">${content.skills.map((item) => `<li>${text(item)}</li>`).join('')}</ul></div>` : ''
  const credentials = [...content.achievements, ...content.distinctions, ...content.certifications]
  const events = eventCards(content.events)
  const contactItems = [
    profile.email ? `<a href="mailto:${escapeHtml(profile.email)}">${text(profile.email)}</a>` : '',
    profile.phone ? `<a href="tel:${escapeHtml(profile.phone.replace(/[^+\d]/g, ''))}">${text(profile.phone)}</a>` : '',
    profile.website && safeLink(profile.website) ? `<a href="${escapeHtml(safeLink(profile.website))}" target="_blank" rel="noopener">${text(profile.website)}</a>` : '',
    profile.location ? `<span>${text(profile.location)}</span>` : '',
    ...profile.socials.map((social) => safeLink(social.url) ? `<a href="${escapeHtml(safeLink(social.url))}" target="_blank" rel="noopener">${text(social.label)}</a>` : ''),
  ].filter(Boolean).join('')
  const visibleServices = [...content.services, ...content.offers, ...content.activities]
  const languageItems = content.languages.map((item) => `<span>${text(item.name)}${item.level ? ` · ${text(item.level)}` : ''}</span>`).join('')
  const referenceItems = content.references.map((item) => `<article><h3>${text(item.name)}</h3>${item.role ? `<p class="meta">${text(item.role)}</p>` : ''}${item.email ? `<a href="mailto:${escapeHtml(item.email)}">${text(item.email)}</a>` : ''}${item.phone ? `<a href="tel:${escapeHtml(item.phone.replace(/[^+\d]/g, ''))}">${text(item.phone)}</a>` : ''}</article>`).join('')
  const partnerItems = content.partnerships.map((item) => `<article class="partner-item">${item.logo ? image(item.logo, item.name) : ''}<h3>${text(item.name)}</h3>${item.role ? `<p>${text(item.role)}</p>` : ''}${safeLink(item.link) ? `<a href="${escapeHtml(safeLink(item.link))}" target="_blank" rel="noopener">Découvrir ↗</a>` : ''}</article>`).join('')
  const documentItems = content.documents.map((item) => safeLink(item.url) ? `<a href="${escapeHtml(safeLink(item.url))}" target="_blank" rel="noopener"><strong>${text(item.title)}</strong>${item.publishedAt ? `<span>${dateLabel(item.publishedAt)}</span>` : ''}</a>` : '').filter(Boolean).join('')
  const cvLink = safeLink(content.cvUrl)
  const whatsappNumber = profile.whatsapp.replace(/[^\d]/g, '')
  const contactForm = profile.email ? `<form class="contact-form" data-contact-email="${escapeHtml(profile.email)}"><input name="name" autocomplete="name" required placeholder="Votre nom"><input name="email" type="email" autocomplete="email" required placeholder="Votre adresse e-mail"><textarea name="message" required placeholder="Votre message"></textarea><button type="submit">Envoyer le message</button></form>` : ''
  const sectionOrder = content.sections.map((section) => section.id).join(',')
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="${text(profile.shortBio || fullTitle)}"><meta name="theme-color" content="${content.settings.primary}"><title>${text(name)} | ${text(fullTitle)}</title>${style(content.settings)}</head><body data-section-order="${text(sectionOrder)}">${navigation(name, content)}<main>
<section class="hero" id="home" aria-label="Présentation">${slideMarkup}<div class="hero-copy">${profile.logo ? image(profile.logo, name, 'hero-logo') : ''}<p class="eyebrow">${text(content.welcomeMessage || profile.title || 'Bienvenue')}</p><h1>${text(name)}</h1>${profile.shortBio ? `<p class="summary">${text(profile.shortBio)}</p>` : ''}${profile.email ? `<a class="button-link" href="#contact">Me contacter</a>` : ''}</div>${slides.length > 1 ? '<div class="hero-arrows"><button type="button" data-slide="-1" aria-label="Image précédente">‹</button><button type="button" data-slide="1" aria-label="Image suivante">›</button></div>' : ''}</section>
${sectionEnabled(content, 'about') ? section('about', 'À PROPOS', 'Mon parcours', `<div class="about-grid">${aboutPhoto}<div class="about-copy"><h3>${text(profile.title || name)}</h3>${paragraphs(profile.biography || profile.shortBio)}${content.values.length ? `<div class="skills-block"><h3>Valeurs et vision</h3><ul class="text-list">${content.values.map((item) => `<li>${text(item)}</li>`).join('')}</ul></div>` : ''}${content.commitments.length ? `<div class="skills-block"><h3>Engagements</h3><ul class="text-list">${content.commitments.map((item) => `<li>${text(item)}</li>`).join('')}</ul></div>` : ''}<div class="profile-facts">${profile.location ? `<span>${text(profile.location)}</span>` : ''}${profile.address ? `<span>${text(profile.address)}</span>` : ''}${profile.email ? `<a href="mailto:${escapeHtml(profile.email)}">${text(profile.email)}</a>` : ''}</div></div></div>`) : ''}
${sectionEnabled(content, 'services') ? section('coaching', 'ACCOMPAGNEMENT', 'Activités et expertises', visibleServices.length ? `<div class="service-grid">${serviceCards(visibleServices)}</div>` : '') : ''}
${sectionEnabled(content, 'career') ? section('career', 'PARCOURS', 'Vie professionnelle', `<div>${career}${languageItems ? `<div class="skills-block"><h3>Langues</h3><div class="text-list">${languageItems}</div></div>` : ''}${referenceItems ? `<div class="cv-grid">${referenceItems}</div>` : ''}${cvLink ? `<a class="button-link" href="${escapeHtml(cvLink)}" target="_blank" rel="noopener">Télécharger le CV ↗</a>` : ''}${documentItems ? `<div class="premium-list">${documentItems}</div>` : ''}</div>`) : ''}
${sectionEnabled(content, 'projects') ? section('engagements', 'DISTINCTIONS & RÉALISATIONS', 'Projets et collaborations', `${skills}${credentials.length ? `<ul class="text-list">${credentials.map((item) => `<li>${text(item)}</li>`).join('')}</ul>` : ''}${content.projects.length ? `<div class="project-grid">${projectCards(content.projects)}</div>` : ''}${partnerItems ? `<div class="partner-grid">${partnerItems}</div>` : ''}`) : ''}
${sectionEnabled(content, 'events') ? section('calendar', 'RENDEZ-VOUS', 'Calendrier et événements', events ? `<div class="event-list">${events}</div>` : '') : ''}
${sectionEnabled(content, 'articles') ? section('blog', 'ACTUALITÉS', 'Articles récents', articleCards(content.articles) ? `<div class="article-tools"><label for="article-search">Rechercher</label><input id="article-search" type="search" data-article-search placeholder="Titre, catégorie ou résumé"></div><div class="article-grid">${articleCards(content.articles)}</div>` : '') : ''}
${sectionEnabled(content, 'books') ? section('books', 'PUBLICATIONS', 'Livres et publications', bookCards(content.books) ? `<div class="article-grid">${bookCards(content.books)}</div>` : '') : ''}
${sectionEnabled(content, 'media') ? section('shows', 'MÉDIAS', 'Émissions et interviews', mediaCards(content.shows) ? `<div class="media-grid">${mediaCards(content.shows)}</div>` : '') : ''}
${sectionEnabled(content, 'gallery') ? section('gallery', 'EN IMAGES', 'Galerie photos', photoCards(content.photos) ? `<div class="photo-grid">${photoCards(content.photos)}</div>` : '') : ''}
${sectionEnabled(content, 'videos') ? section('videos', 'VIDÉOS', 'Vidéos récentes', videoCards(content.videos) ? `<div class="video-grid">${videoCards(content.videos)}</div>` : '') : ''}
${section('quotes', 'CITATIONS', 'Citations', quoteCards(content.quotes) ? `<div class="quote-grid">${quoteCards(content.quotes)}</div>` : '')}
${sectionEnabled(content, 'testimonials') ? section('testimonials', 'ILS TÉMOIGNENT', 'Témoignages', `${testimonialCards(content.testimonials) ? `<div class="testimonial-grid">${testimonialCards(content.testimonials)}</div>` : ''}${profile.email ? `<form class="testimonial-form" data-testimonial-email="${escapeHtml(profile.email)}"><h3>Proposer un témoignage</h3><input name="name" required placeholder="Votre nom"><input name="role" placeholder="Votre fonction"><textarea name="message" required placeholder="Votre témoignage"></textarea><button type="submit">Envoyer pour validation</button></form>` : ''}`) : ''}
${sectionEnabled(content, 'contact') ? section('contact', 'PRENONS CONTACT', 'Me joindre', `<div class="contact-grid"><div class="contact-panel"><h3>${text(name)}</h3><p>${text(profile.shortBio || fullTitle)}</p><div class="contact-actions">${whatsappNumber ? `<a href="https://wa.me/${whatsappNumber}" target="_blank" rel="noopener">WhatsApp</a>` : ''}${contactItems ? '' : ''}</div></div><div class="contact-panel">${contactForm || (contactItems ? `<div class="contact-links">${contactItems}</div>` : '')}</div></div>`) : ''}
</main><footer class="site-footer"><div class="footer-inner"><span>${text(name)}</span><span>${text(fullTitle)}</span><a href="#home">Retour en haut ↑</a></div></footer><button class="back-top" type="button" aria-label="Retour en haut">↑</button><div class="lightbox" role="dialog" aria-modal="true" aria-label="Photo agrandie"><button type="button" aria-label="Fermer">×</button><img alt=""></div>
<script>(()=>{const body=document.body,toggle=document.querySelector('.menu-toggle');toggle?.addEventListener('click',()=>{const open=body.classList.toggle('menu-open');toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',open?'Fermer le menu':'Ouvrir le menu')});document.querySelectorAll('.site-nav a').forEach(link=>link.addEventListener('click',()=>{body.classList.remove('menu-open');toggle?.setAttribute('aria-expanded','false')}));let active=0;const slides=[...document.querySelectorAll('.hero-slide')];const show=(step)=>{if(!slides.length)return;slides[active]?.classList.remove('active');active=(active+step+slides.length)%slides.length;slides[active]?.classList.add('active');slides.forEach((slide,index)=>slide.setAttribute('aria-hidden',String(index!==active)))};document.querySelectorAll('[data-slide]').forEach(button=>button.addEventListener('click',()=>show(Number(button.dataset.slide))));if(slides.length>1&&!matchMedia('(prefers-reduced-motion: reduce)').matches)setInterval(()=>show(1),6500);const box=document.querySelector('.lightbox'),boxImage=box?.querySelector('img');document.querySelectorAll('[data-lightbox]').forEach(link=>link.addEventListener('click',event=>{event.preventDefault();if(!box||!boxImage)return;boxImage.src=link.dataset.lightbox||'';boxImage.alt=link.getAttribute('aria-label')||'';box.classList.add('open')}));box?.addEventListener('click',event=>{if(event.target===box||event.target===box.querySelector('button'))box.classList.remove('open')});document.addEventListener('keydown',event=>{if(event.key==='Escape')box?.classList.remove('open')});const top=document.querySelector('.back-top');top?.addEventListener('click',()=>scrollTo({top:0,behavior:'smooth'}));addEventListener('scroll',()=>top?.classList.toggle('visible',scrollY>500),{passive:true});const reveal=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add('visible');reveal.unobserve(entry.target)}}),{threshold:.08});document.querySelectorAll('.content-section,.feature-item,.project-item,.article-item,.event-item').forEach(item=>{item.classList.add('fade-in');reveal.observe(item)});document.querySelectorAll('[data-contact-email]').forEach(form=>form.addEventListener('submit',event=>{event.preventDefault();const data=new FormData(form);const subject=encodeURIComponent('Message depuis '+document.title);const body=encodeURIComponent('Nom: '+String(data.get('name')||'')+'\nE-mail: '+String(data.get('email')||'')+'\n\n'+String(data.get('message')||''));location.href='mailto:'+form.getAttribute('data-contact-email')+'?subject='+subject+'&body='+body}));document.querySelectorAll('[data-testimonial-email]').forEach(form=>form.addEventListener('submit',event=>{event.preventDefault();const data=new FormData(form);const subject=encodeURIComponent('Proposition de témoignage pour '+document.title);const body=encodeURIComponent('Nom: '+String(data.get('name')||'')+'\nFonction: '+String(data.get('role')||'')+'\n\n'+String(data.get('message')||''));location.href='mailto:'+form.getAttribute('data-testimonial-email')+'?subject='+subject+'&body='+body}));const articleSearch=document.querySelector('[data-article-search]');articleSearch?.addEventListener('input',()=>{const query=articleSearch.value.toLowerCase().trim();document.querySelectorAll('[data-search]').forEach(article=>{article.style.display=!query||article.dataset.search?.toLowerCase().includes(query)?'':'none'})});document.querySelectorAll('[data-share-title]').forEach(button=>button.addEventListener('click',async()=>{const url=location.href.split('#')[0]+'#'+(button.closest('[id]')?.id||'blog');const share={title:button.dataset.shareTitle||document.title,text:button.dataset.shareTitle||'',url};try{if(navigator.share)await navigator.share(share);else{await navigator.clipboard?.writeText(url);button.textContent='Lien copié'}}catch{}}));const order=(document.body.dataset.sectionOrder||'').split(',').filter(Boolean);const main=document.querySelector('main');if(main){order.forEach(id=>{const section=document.getElementById(id);if(section)main.appendChild(section)})}}})();</script></body></html>`
  return html
}

const pageSlug = (value: string) => value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export function renderProPages(row: Pick<ProPortfolioRow, 'slug' | 'content'>): Record<string, string> {
  const content = row.content
  const profile = content.profile
  const name = [profile.firstName, profile.lastName].filter(Boolean).join(' ') || 'Portfolio professionnel'
  const fullTitle = profile.title || 'Professionnel'
  const visibleServices = [...content.services, ...content.offers, ...content.activities]
  const career = content.experience.length || content.education.length
    ? `<div class="career-grid">${content.experience.length ? `<div><h3>Expériences professionnelles</h3>${careerCards(content.experience)}</div>` : ''}${content.education.length ? `<div><h3>Formations et diplômes</h3>${careerCards(content.education)}</div>` : ''}</div>`
    : ''
  const languageItems = content.languages.map((item) => `<span>${text(item.name)}${item.level ? ` · ${text(item.level)}` : ''}</span>`).join('')
  const partnerItems = content.partnerships.map((item) => `<article class="partner-item">${item.logo ? image(item.logo, item.name) : ''}<h3>${text(item.name)}</h3>${item.role ? `<p>${text(item.role)}</p>` : ''}${safeLink(item.link) ? `<a href="${escapeHtml(safeLink(item.link))}" target="_blank" rel="noopener">Découvrir ↗</a>` : ''}</article>`).join('')
  const referenceItems = content.references.map((item) => `<article><h3>${text(item.name)}</h3>${item.role ? `<p class="meta">${text(item.role)}</p>` : ''}${item.email ? `<a href="mailto:${escapeHtml(item.email)}">${text(item.email)}</a>` : ''}${item.phone ? `<a href="tel:${escapeHtml(item.phone.replace(/[^+\d]/g, ''))}">${text(item.phone)}</a>` : ''}</article>`).join('')

  const page = (route: string, eyebrow: string, title: string, body: string) => {
    const contactItems = [
      profile.email ? `<a href="mailto:${escapeHtml(profile.email)}">${text(profile.email)}</a>` : '',
      profile.phone ? `<a href="tel:${escapeHtml(profile.phone.replace(/[^+\d]/g, ''))}">${text(profile.phone)}</a>` : '',
      profile.address ? `<span>${text(profile.address)}</span>` : '',
      profile.location ? `<span>${text(profile.location)}</span>` : '',
      profile.whatsapp ? `<a href="https://wa.me/${profile.whatsapp.replace(/[^\d]/g, '')}" target="_blank" rel="noopener">WhatsApp</a>` : '',
      ...profile.socials.map((social) => safeLink(social.url) ? `<a href="${escapeHtml(safeLink(social.url))}" target="_blank" rel="noopener">${text(social.label)}</a>` : ''),
    ].filter(Boolean).join('')
    const routeBody = route === 'contact'
      ? `<div class="contact-grid"><div class="contact-panel"><h3>${text(name)}</h3><p>${text(profile.shortBio || fullTitle)}</p></div><div class="contact-panel">${profile.email ? `<form class="contact-form" data-contact-email="${escapeHtml(profile.email)}"><input name="name" required placeholder="Votre nom"><input name="email" type="email" required placeholder="Votre adresse e-mail"><textarea name="message" required placeholder="Votre message"></textarea><button type="submit">Envoyer le message</button></form>` : `<div class="contact-links">${contactItems}</div>`}</div></div>`
      : body
    const script = `<script>(()=>{const body=document.body,toggle=document.querySelector('.menu-toggle');toggle?.addEventListener('click',()=>{const open=body.classList.toggle('menu-open');toggle.setAttribute('aria-expanded',String(open))});document.querySelectorAll('[data-contact-email]').forEach(form=>form.addEventListener('submit',event=>{event.preventDefault();const data=new FormData(form);const subject=encodeURIComponent('Message depuis '+document.title);const message=encodeURIComponent('Nom: '+String(data.get('name')||'')+'\nE-mail: '+String(data.get('email')||'')+'\n\n'+String(data.get('message')||''));location.href='mailto:'+form.getAttribute('data-contact-email')+'?subject='+subject+'&body='+message}))})();</script>`
    return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="${text(profile.shortBio || fullTitle)}"><meta name="theme-color" content="${content.settings.primary}"><title>${text(title)} | ${text(name)}</title>${style(content.settings)}<style>.inner-page{margin-top:80px;min-height:calc(100vh - 180px)}@media(max-width:1050px){.inner-page{margin-top:72px}}</style></head><body>${navigation(name, content, true)}<main><section class="content-section inner-page" id="${route}">${sectionHeading(eyebrow, title)}<div class="section-inner">${routeBody}</div></section></main><footer class="site-footer"><div class="footer-inner"><span>${text(name)}</span><span>${text(fullTitle)}</span><a href="/">Accueil</a></div></footer>${script}</body></html>`
  }

  const slides = [profile.banner, profile.photo, ...content.events.map((item) => item.image), ...content.photos.map((item) => item.image)].map(safeUrl).filter((value, index, all) => !!value && all.indexOf(value) === index).slice(0, 6)
  const slideMarkup = slides.length ? slides.map((src, index) => `<div class="hero-slide${index === 0 ? ' active' : ''}"${index ? ' aria-hidden="true"' : ''}>${image(src, name)}</div>`).join('') : '<div class="hero-slide active"></div>'
  const pages: Record<string, string> = {}

  pages['index.html'] = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="${text(profile.shortBio || fullTitle)}"><meta name="theme-color" content="${content.settings.primary}"><title>${text(name)} | ${text(fullTitle)}</title>${style(content.settings)}</head><body>${navigation(name, content, true)}<main><section class="hero" id="home" aria-label="Présentation">${slideMarkup}<div class="hero-copy">${profile.logo ? image(profile.logo, name, 'hero-logo') : ''}<p class="eyebrow">${text(content.welcomeMessage || profile.title || 'Bienvenue')}</p><h1>${text(name)}</h1>${profile.shortBio ? `<p class="summary">${text(profile.shortBio)}</p>` : ''}<a class="button-link" href="/contact/">Me contacter</a></div></section></main><footer class="site-footer"><div class="footer-inner"><span>${text(name)}</span><span>${text(fullTitle)}</span></div></footer></body></html>`
  pages['a-propos/index.html'] = page('a-propos', 'À PROPOS', 'Mon parcours', `<div class="about-grid">${profile.photo ? image(profile.photo, name, 'about-photo') : ''}<div class="about-copy"><h3>${text(profile.title || name)}</h3>${paragraphs(profile.biography || profile.shortBio)}${content.values.length ? `<div class="skills-block"><h3>Valeurs et vision</h3><ul class="text-list">${content.values.map((item) => `<li>${text(item)}</li>`).join('')}</ul></div>` : ''}${content.commitments.length ? `<div class="skills-block"><h3>Engagements</h3><ul class="text-list">${content.commitments.map((item) => `<li>${text(item)}</li>`).join('')}</ul></div>` : ''}</div></div>`)
  pages['activites/index.html'] = page('activites', 'ACTIVITÉS', 'Expertises et services', visibleServices.length ? `<div class="service-grid">${serviceCards(visibleServices)}</div>` : '')
  pages['parcours/index.html'] = page('parcours', 'PARCOURS', 'Expérience et formation', `${career}${languageItems ? `<div class="skills-block"><h3>Langues</h3><div class="text-list">${languageItems}</div></div>` : ''}${referenceItems ? `<div class="cv-grid">${referenceItems}</div>` : ''}${safeLink(content.cvUrl) ? `<a class="button-link" href="${escapeHtml(safeLink(content.cvUrl))}" target="_blank" rel="noopener">Télécharger le CV ↗</a>` : ''}`)
  pages['projets/index.html'] = page('projets', 'RÉALISATIONS', 'Projets et collaborations', `${content.projects.length ? `<div class="project-grid">${projectCards(content.projects)}</div>` : ''}${partnerItems ? `<div class="partner-grid">${partnerItems}</div>` : ''}`)
  pages['evenements/index.html'] = page('evenements', 'ÉVÉNEMENTS', 'Calendrier', content.events.length ? `<div class="event-list">${eventCards(content.events)}</div>` : '')
  pages['actualites/index.html'] = page('actualites', 'ACTUALITÉS', 'Articles récents', content.articles.some((item) => item.published) ? `<div class="article-grid">${articleCards(content.articles)}</div>` : '')
  pages['livres/index.html'] = page('livres', 'PUBLICATIONS', 'Livres et publications', content.books.length ? `<div class="article-grid">${bookCards(content.books)}</div>` : '')
  pages['medias/index.html'] = page('medias', 'MÉDIAS', 'Émissions, interviews et citations', `${content.shows.length ? `<div class="media-grid">${mediaCards(content.shows)}</div>` : ''}${content.quotes.length ? `<div class="quote-grid">${quoteCards(content.quotes)}</div>` : ''}`)
  pages['galerie/index.html'] = page('galerie', 'GALERIE', 'Photographies', content.photos.length ? `<div class="photo-grid">${photoCards(content.photos)}</div>` : '')
  pages['videos/index.html'] = page('videos', 'VIDÉOS', 'Vidéos récentes', content.videos.length ? `<div class="video-grid">${videoCards(content.videos)}</div>` : '')
  pages['temoignages/index.html'] = page('temoignages', 'TÉMOIGNAGES', 'Ils témoignent', testimonialCards(content.testimonials) ? `<div class="testimonial-grid">${testimonialCards(content.testimonials)}</div>` : '')
  pages['contact/index.html'] = page('contact', 'CONTACT', 'Me joindre', '')

  content.articles.filter((item) => item.published).forEach((item) => {
    const slug = pageSlug(item.slug || item.title)
    if (slug) pages[`actualites/${slug}/index.html`] = page(`actualites/${slug}`, 'ACTUALITÉS', item.title, `${item.cover ? image(item.cover, item.title, 'article-cover') : ''}<p class="meta">${text(item.category)}${item.publishedAt ? ` · ${dateLabel(item.publishedAt)}` : ''}</p>${paragraphs(item.summary)}${paragraphs(item.body)}<p><a href="/actualites/">← Toutes les actualités</a></p>`)
  })

  return pages
}