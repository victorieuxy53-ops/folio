<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import Logo from '../components/Logo.vue'
import { openCookiePreferences } from '../lib/consent'

const route = useRoute()
const page = computed(() => {
  if (route.meta.kind === 'privacy') return 'Politique de confidentialité'
  if (route.meta.kind === 'cookies') return 'Cookies et consentement'
  if (route.meta.kind === 'terms') return 'Conditions générales d’utilisation'
  if (route.meta.kind === 'contact') return 'Contact'
  if (route.meta.kind === 'mentions') return 'Mentions légales'
  return 'À propos'
})
</script>

<template>
  <div class="min-h-dvh bg-white">
    <header class="border-b border-zinc-100">
      <div class="mx-auto flex h-16 max-w-5xl items-center px-4 sm:px-6">
        <RouterLink to="/"><Logo /></RouterLink>
      </div>
    </header>

    <main class="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <h1 class="text-3xl font-extrabold">{{ page }}</h1>

      <div v-if="route.meta.kind === 'about'" class="mt-8 space-y-5 leading-7 text-zinc-700">
        <p>Folio permet aux étudiants, créateurs et entrepreneurs de créer et publier un portfolio professionnel sans connaissances techniques.</p>
        <p>La plateforme propose des modèles, des outils de personnalisation, une mise en ligne, des options de partage et un espace de suivi pour les propriétaires de portfolio.</p>
        <p>Les informations juridiques, l’identité de l’éditeur et les coordonnées de l’entreprise doivent être complétées avant toute demande officielle auprès de Google AdSense.</p>
      </div>

      <div v-else-if="route.meta.kind === 'contact'" class="mt-8 space-y-5 leading-7 text-zinc-700">
        <p>Pour toute question concernant Folio, contactez l’administrateur de la plateforme.</p>
        <div class="rounded-xl border border-amber-200 bg-amber-50 p-5 text-amber-900">
          Adresse e-mail de contact non configurée. L’administrateur doit renseigner une adresse professionnelle valide avant validation AdSense.
        </div>
      </div>

      <div v-else-if="route.meta.kind === 'privacy'" class="mt-8 space-y-5 leading-7 text-zinc-700">
        <p>Folio utilise Supabase pour l’authentification, les profils, les portfolios et les données nécessaires au fonctionnement du service.</p>
        <p>Les données de compte peuvent comprendre l’adresse e-mail, le nom fourni, les contenus du portfolio et les informations nécessaires au paiement ou au programme ambassadeur.</p>
        <p>Les données publicitaires ne sont chargées qu’après activation de Google AdSense et consentement applicable. Les scripts tiers ne doivent pas être utilisés avant la configuration administrative et la mise en place du mécanisme de consentement requis.</p>
        <p>Vous pouvez demander l’accès, la correction ou la suppression des données liées à votre compte auprès de l’administrateur. Les paiements sont traités par SasPay, dont les propres conditions et politiques s’appliquent.</p>
      </div>

      <div v-else-if="route.meta.kind === 'cookies'" class="mt-8 space-y-5 leading-7 text-zinc-700">
        <p>Folio utilise les cookies ou espaces de stockage strictement nécessaires à l’authentification et aux préférences locales.</p>
        <p>Folio ne charge aucun script publicitaire tant que les annonces ne sont pas activées, configurées et que le visiteur n’a pas accepté les cookies publicitaires.</p>
        <p>Vous pouvez accepter, refuser ou personnaliser les cookies publicitaires. Votre choix est conservé sur cet appareil et peut être modifié à tout moment depuis ce lien.</p>
        <p>Avant toute diffusion, Folio devra mettre en place une plateforme de gestion du consentement certifiée par Google lorsque la réglementation ou les exigences Google le requièrent.</p>
        <button type="button" class="btn btn-outline" @click="openCookiePreferences">Gérer mes cookies</button>
      </div>

      <div v-else-if="route.meta.kind === 'terms'" class="mt-8 space-y-5 leading-7 text-zinc-700">
        <p>En utilisant Folio, l’utilisateur s’engage à fournir des informations exactes, licites et à ne pas publier de contenu portant atteinte aux droits de tiers.</p>
        <p>La création et l’aperçu d’un portfolio STANDARD sont gratuits ; sa publication coûte 2 000 FCFA en paiement unique. FOLIO PRO coûte 5 000 FCFA en paiement unique. Les paiements sont confirmés par SasPay.</p>
        <p>Le programme ambassadeur est soumis aux règles affichées dans l’espace participant. Les commissions ne sont créditées qu’après une vente réellement confirmée.</p>
        <p>Les conditions finales, politiques de remboursement, responsabilités et règles de résiliation doivent être validées avec les informations légales de l’entreprise.</p>
      </div>

      <div v-else class="mt-8 space-y-5 leading-7 text-zinc-700">
        <p>Folio est une plateforme de création et de publication de portfolios professionnels.</p>
        <div class="rounded-xl border border-amber-200 bg-amber-50 p-5 text-amber-900">
          Identité de l’éditeur, raison sociale, adresse légale, responsable de publication et coordonnées d’assistance non configurées. Ces informations doivent être fournies avant soumission à Google.
        </div>
      </div>

      <RouterLink to="/" class="btn btn-outline mt-10">Retour à l’accueil</RouterLink>
    </main>
  </div>
</template>
