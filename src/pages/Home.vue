<script setup lang="ts">
import { computed } from 'vue'
import { ArrowRight, Check, LogIn, Palette, PenLine, Rocket, UserPlus } from '@lucide/vue'
import { PALETTES, PROJECT_PREFIX, SAMPLE, TEMPLATES, type FontId, type PortfolioData, type TemplateId } from '../../shared/portfolio'
import { renderPortfolio } from '../../shared/render'
import { session } from '../lib/auth'
import { openCookiePreferences } from '../lib/consent'
import Logo from '../components/Logo.vue'
import SitePreview from '../components/SitePreview.vue'
import AdSlot from '../components/AdSlot.vue'
import { getConfiguredAdSlot } from '../../shared/advertising'
import { advertisingConfig } from '../lib/advertising'

// Un style distinct par modèle pour montrer la variété.
const LOOKS: Record<TemplateId, { palette: number; font: FontId }> = {
  vitrine: { palette: 1, font: 'doux' },
  minimal: { palette: 0, font: 'editorial' },
  sidebar: { palette: 7, font: 'moderne' },
  bold: { palette: 5, font: 'geometrique' },
  bento: { palette: 6, font: 'elegant' },
  terminal: { palette: 2, font: 'code' },
}
const demo = (template: TemplateId): string => {
  const { palette, font } = LOOKS[template]
  const { bg, text, accent } = PALETTES[palette] ?? PALETTES[0]
  const data: PortfolioData = { slug: 'aicha-diallo', template, theme: { bg, text, accent, font }, content: SAMPLE }
  return renderPortfolio(data)
}
const gallery = TEMPLATES.map((t) => ({ ...t, html: demo(t.id) }))
const start = computed(() => (session.value ? '/app' : '/auth?mode=signup'))
const standardStart = computed(() => (session.value ? '/app' : '/auth?mode=signup&next=/app'))
const proStart = computed(() => (session.value ? '/app/pro' : '/auth?mode=signup&next=/app/pro'))
const adSlot = getConfiguredAdSlot(advertisingConfig, 'home')

const steps = [
  { icon: UserPlus, title: 'Créez votre compte', text: 'Inscription gratuite en 30 secondes, avec votre e-mail.' },
  { icon: PenLine, title: 'Remplissez, personnalisez', text: 'Vos infos, vos projets, votre style. L’aperçu se met à jour en direct.' },
  { icon: Rocket, title: 'Publiez', text: 'Publiez votre portfolio et votre CV STANDARD après un paiement unique de 2 000 FCFA.' },
]
const faq = [
  { q: 'Dois-je savoir coder ?', a: 'Non. Vous remplissez un formulaire simple, vous choisissez un style, et nous nous occupons de tout le reste.' },
  { q: 'Quand dois-je payer ?', a: 'La création STANDARD et PRO est gratuite. Vous payez uniquement lorsque vous souhaitez publier : 2 000 FCFA pour STANDARD et 5 000 FCFA pour FOLIO PRO, en paiement unique.' },
  { q: 'Quels moyens de paiement sont acceptés ?', a: 'La publication STANDARD et PRO se règlent par Mobile Money ou carte bancaire via la plateforme sécurisée SasPay.' },
  { q: 'Quelle sera l’adresse de mon site ?', a: `Vous la choisissez à la création, sous la forme ${PROJECT_PREFIX}-votre-nom.vercel.app. Elle s’affiche dès la publication, prête à partager.` },
  { q: 'Puis-je modifier mon portfolio après publication ?', a: 'Oui, autant de fois que vous le souhaitez. Un clic sur « Mettre à jour » suffit, sans frais supplémentaires.' },
  { q: 'Mon portfolio ressemblera-t-il à celui des autres ?', a: 'Non. Mise en page, couleurs et typographie se combinent librement : chaque portfolio démarre même avec un style différent.' },
]
</script>

<template>
  <div class="bg-white">
    <!-- Navigation -->
    <header class="sticky top-0 z-30 border-b border-zinc-100 bg-white/85 backdrop-blur">
      <div class="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:px-6">
        <RouterLink to="/" class="mr-auto"><Logo /></RouterLink>
        <nav class="mr-2 hidden gap-1 md:flex">
          <a href="#modeles" class="btn btn-ghost">Modèles</a>
          <a href="#tarif" class="btn btn-ghost">Tarif</a>
          <a href="#faq" class="btn btn-ghost">Questions</a>
        </nav>
        <RouterLink v-if="!session" to="/auth" class="btn btn-ghost" aria-label="Connexion">
          <LogIn class="size-4 sm:hidden" /><span class="hidden sm:inline">Connexion</span>
        </RouterLink>
        <RouterLink :to="start" class="btn btn-primary !px-3 sm:!px-4">{{ session ? 'Mon espace' : 'Commencer' }}</RouterLink>
      </div>
    </header>

    <!-- Accroche et choix des offres -->
    <section class="relative isolate overflow-hidden">
      <div class="pointer-events-none absolute -top-40 left-1/2 -z-10 h-[480px] w-[900px] -translate-x-1/2 rounded-full bg-brand-500/15 blur-3xl" />
      <div class="mx-auto grid max-w-6xl items-center gap-5 px-4 py-5 sm:gap-7 sm:px-6 sm:py-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-10 lg:py-12">
        <div>
          <span class="inline-flex items-center rounded-full border border-brand-100 bg-brand-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-brand-700 sm:px-3 sm:text-sm">
            Votre présence professionnelle en ligne
          </span>
          <h1 class="mt-2 text-[1.625rem] font-extrabold leading-[1.1] tracking-tight text-balance sm:mt-4 sm:text-4xl lg:text-5xl">
            <span class="sm:hidden">Votre portfolio <span class="text-brand-600">en ligne en 10 minutes.</span></span>
            <span class="hidden sm:inline">Votre portfolio professionnel, <span class="text-brand-600">en ligne en 10 minutes.</span></span>
          </h1>
          <p class="mt-2 max-w-xl text-xs leading-snug text-zinc-600 sm:mt-4 sm:text-base sm:leading-relaxed">
            Créez votre site professionnel, présentez vos projets et choisissez le style qui vous ressemble.
          </p>
        </div>

        <div id="tarif" class="scroll-mt-20 grid grid-cols-2 items-stretch gap-2.5 sm:gap-4">
          <article class="flex min-w-0 flex-col rounded-2xl border border-zinc-200 bg-white p-3 shadow-lg shadow-zinc-900/5 sm:p-5">
            <p class="text-xs font-bold uppercase tracking-wide text-brand-700 sm:text-sm">FOLIO STANDARD</p>
            <p class="mt-1 flex flex-wrap items-baseline gap-x-1 text-zinc-950 sm:mt-2 sm:gap-x-2">
              <span class="text-2xl font-extrabold tracking-tight sm:text-4xl">2 000</span>
              <span class="text-[11px] font-semibold text-zinc-500 sm:text-sm">FCFA</span>
            </p>
            <p class="mt-0.5 text-[10px] font-medium leading-snug text-zinc-500 sm:text-xs">Création gratuite · paiement seulement à la mise en ligne</p>
            <ul class="mt-2 flex-1 space-y-1.5 text-[10px] leading-snug text-zinc-600 sm:mt-4 sm:space-y-2.5 sm:text-sm">
              <li class="flex items-start gap-1 sm:gap-2"><Check class="mt-0.5 size-3 shrink-0 text-brand-600 sm:size-4" />Portfolio professionnel personnalisable</li>
              <li class="flex items-start gap-1 sm:gap-2"><Check class="mt-0.5 size-3 shrink-0 text-brand-600 sm:size-4" />CV PDF à créer et télécharger</li>
            </ul>
            <RouterLink :to="standardStart" class="btn btn-outline mt-3 min-h-10 w-full !px-1.5 !py-2 text-center !text-[11px] leading-tight sm:mt-5 sm:!px-3 sm:!py-3 sm:!text-sm">
              Créer mon portfolio + CV
            </RouterLink>
          </article>

          <article class="relative flex min-w-0 flex-col rounded-2xl border border-brand-400 bg-white p-3 shadow-xl shadow-brand-900/10 sm:p-5">
            <span class="absolute -top-2.5 right-2 rounded-full bg-brand-600 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white sm:right-4 sm:text-[10px]">Premium</span>
            <p class="text-xs font-bold uppercase tracking-wide text-brand-700 sm:text-sm">FOLIO PRO</p>
            <p class="mt-1 flex flex-wrap items-baseline gap-x-1 text-zinc-950 sm:mt-2 sm:gap-x-2">
              <span class="text-2xl font-extrabold tracking-tight sm:text-4xl">5 000</span>
              <span class="text-[11px] font-semibold text-zinc-500 sm:text-sm">FCFA</span>
            </p>
            <p class="mt-0.5 text-[10px] font-medium text-zinc-500 sm:text-xs">Création gratuite · paiement à la publication</p>
            <ul class="mt-2 flex-1 space-y-1.5 text-[10px] leading-snug text-zinc-600 sm:mt-4 sm:space-y-2.5 sm:text-sm">
              <li class="flex items-start gap-1 sm:gap-2"><Check class="mt-0.5 size-3 shrink-0 text-brand-600 sm:size-4" />Portfolio PRO avec rubriques premium</li>
              <li class="flex items-start gap-1 sm:gap-2"><Check class="mt-0.5 size-3 shrink-0 text-brand-600 sm:size-4" />CV téléchargeable, références et contenus</li>
            </ul>
            <RouterLink :to="proStart" class="btn btn-primary mt-3 min-h-10 w-full !px-1.5 !py-2 text-center !text-[11px] leading-tight sm:mt-5 sm:!px-3 sm:!py-3 sm:!text-sm">
              Créer mon portfolio + CV PRO
            </RouterLink>
          </article>
        </div>
      </div>
    </section>

    <!-- Étapes -->
    <section class="border-y border-zinc-100 bg-zinc-50 py-20">
      <div class="mx-auto max-w-6xl px-4 sm:px-6">
        <h2 class="text-center text-3xl font-extrabold tracking-tight">Trois étapes, c’est tout</h2>
        <p class="mt-3 text-center text-zinc-600">Personne pour vous guider ? Pas besoin : tout est expliqué à chaque étape.</p>
        <ol class="mt-12 grid gap-5 md:grid-cols-3">
          <li v-for="(s, i) in steps" :key="s.title" class="card p-6">
            <div class="flex items-center gap-3">
              <span class="grid size-11 place-items-center rounded-xl bg-brand-600 text-white"><component :is="s.icon" class="size-5" /></span>
              <span class="text-sm font-bold text-zinc-400">Étape {{ i + 1 }}</span>
            </div>
            <h3 class="mt-5 text-lg font-bold">{{ s.title }}</h3>
            <p class="mt-1.5 text-zinc-600">{{ s.text }}</p>
          </li>
        </ol>
      </div>
    </section>

    <!-- Modèles -->
    <section id="modeles" class="scroll-mt-16 py-20">
      <div class="mx-auto max-w-6xl px-4 sm:px-6">
        <h2 class="text-center text-3xl font-extrabold tracking-tight">Des styles vraiment différents</h2>
        <p class="mx-auto mt-3 max-w-2xl text-center text-zinc-600">
          {{ TEMPLATES.length }} mises en page, {{ PALETTES.length }} palettes, vos propres couleurs et 6 typographies : des centaines de combinaisons pour un portfolio qui ne ressemble qu’à vous.
        </p>
        <div class="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          <article v-for="g in gallery" :key="g.id" class="card overflow-hidden">
            <SitePreview :html="g.html" class="aspect-[16/10] border-b border-zinc-100" />
            <div class="p-5">
              <h3 class="font-bold">{{ g.name }}</h3>
              <p class="mt-1 text-sm text-zinc-600">{{ g.description }}</p>
            </div>
          </article>
          <article class="flex flex-col gap-6 rounded-2xl bg-gradient-to-br from-brand-600 to-brand-700 p-8 text-white sm:col-span-2 lg:col-span-3 lg:flex-row lg:items-center">
            <Palette class="size-10 shrink-0" />
            <div class="flex-1">
              <h3 class="text-xl font-bold">Et vos propres couleurs</h3>
              <p class="mt-2 text-brand-100">Choisissez librement le fond, le texte et la couleur d’accent. L’aperçu se met à jour instantanément.</p>
            </div>
            <RouterLink :to="start" class="btn self-start bg-white text-brand-700 hover:bg-brand-50 lg:self-center">Essayer gratuitement</RouterLink>
          </article>
        </div>
      </div>
    </section>

    <!-- FAQ -->
    <section id="faq" class="scroll-mt-16 py-20">
      <div class="mx-auto max-w-3xl px-4 sm:px-6">
        <h2 class="text-center text-3xl font-extrabold tracking-tight">Questions fréquentes</h2>
        <div class="mt-10 divide-y divide-zinc-200 border-y border-zinc-200">
          <details v-for="item in faq" :key="item.q" class="group py-5">
            <summary class="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
              {{ item.q }}
              <span class="grid size-7 shrink-0 place-items-center rounded-full bg-zinc-100 text-lg leading-none transition group-open:rotate-45">+</span>
            </summary>
            <p class="mt-3 text-zinc-600">{{ item.a }}</p>
          </details>
        </div>
      </div>
    </section>

    <AdSlot v-if="adSlot" :slot="adSlot" />

    <!-- Appel final -->
    <section class="px-4 pb-20 sm:px-6">
      <div class="mx-auto max-w-6xl rounded-3xl bg-brand-600 px-6 py-14 text-center text-white">
        <h2 class="text-3xl font-extrabold tracking-tight sm:text-4xl">Prêt à vous démarquer ?</h2>
        <p class="mt-3 text-brand-100">Votre portfolio professionnel vous attend. Commencez gratuitement.</p>
        <RouterLink :to="start" class="btn mt-8 bg-white !px-6 !py-3.5 !text-base text-brand-700 hover:bg-brand-50">
          Créer mon portfolio <ArrowRight class="size-4" />
        </RouterLink>
      </div>
    </section>

    <footer class="border-t border-zinc-100 py-8">
      <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 text-sm text-zinc-500 sm:px-6">
        <Logo />
        <nav class="flex flex-wrap gap-x-4 gap-y-2" aria-label="Informations légales">
          <RouterLink to="/a-propos">À propos</RouterLink>
          <RouterLink to="/contact">Contact</RouterLink>
          <RouterLink to="/confidentialite">Confidentialité</RouterLink>
          <RouterLink to="/cookies">Cookies</RouterLink>
          <RouterLink to="/cookies" @click="openCookiePreferences">Gérer mes cookies</RouterLink>
          <RouterLink to="/conditions">Conditions</RouterLink>
          <RouterLink to="/mentions-legales">Mentions légales</RouterLink>
        </nav>
        <p>© {{ new Date().getFullYear() }} · Portfolios professionnels en ligne</p>
      </div>
    </footer>
  </div>
</template>
