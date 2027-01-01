<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Check, Copy, LoaderCircle } from '@lucide/vue'
import AppBar from '../../../components/AppBar.vue'
import Field from '../../../components/Field.vue'
import { ambassadorService } from '../AmbassadorService'
import { fcfa, shortDate } from '../../../lib/format'

const loading = ref(true)
const error = ref('')
const ambassador = ref<any>(null)
const stats = ref<any>(null)
const commissions = ref<any[]>([])
const withdrawals = ref<any[]>([])
const notifications = ref<any[]>([])
const amount = ref<number>(0)
const mobileMoney = ref('')
const busy = ref(false)
const applying = ref(false)
const copied = ref(false)

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await ambassadorService.getDashboard()
    ambassador.value = (data as any).ambassador
    stats.value = (data as any).stats
    commissions.value = (data as any).commissions ?? []
    withdrawals.value = (data as any).withdrawals ?? []
    notifications.value = (data as any).notifications ?? []
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Chargement impossible.'
  } finally {
    loading.value = false
  }
}

async function apply() {
  applying.value = true
  error.value = ''
  try {
    await ambassadorService.apply()
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Envoi de la candidature impossible.'
  } finally {
    applying.value = false
  }
}

async function copyLink() {
  if (!ambassador.value?.code) return
  await navigator.clipboard.writeText(`${location.origin}/r/${ambassador.value.code}`)
  copied.value = true
  setTimeout(() => copied.value = false, 1800)
}

function shareWhatsapp() {
  if (!link.value) return
  window.open(`https://wa.me/?text=${encodeURIComponent(`Découvrez Folio et créez votre portfolio professionnel : ${link.value}`)}`, '_blank', 'noopener,noreferrer')
}

function shareFacebook() {
  if (!link.value) return
  window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link.value)}`, '_blank', 'noopener,noreferrer')
}

async function withdraw() {
  busy.value = true
  error.value = ''
  try {
    await ambassadorService.requestWithdrawal(amount.value, mobileMoney.value)
    amount.value = 0
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Demande impossible.'
  } finally {
    busy.value = false
  }
}

const link = computed(() => ambassador.value?.code ? `${location.origin}/r/${ambassador.value.code}` : '')

onMounted(load)
</script>

<template>
  <div class="min-h-dvh">
    <AppBar />
    <main class="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div class="mb-8">
        <h1 class="text-2xl font-extrabold sm:text-3xl">MON LIEN AMBASSADEUR</h1>
        <p class="mt-1 text-zinc-500">Votre lien, vos performances, vos gains et vos retraits.</p>
      </div>

      <div v-if="loading" class="grid place-items-center py-24"><LoaderCircle class="size-8 animate-spin text-brand-600" /></div>
      <div v-else>
        <div v-if="error" class="alert mb-5">{{ error }}</div>

        <section v-if="!ambassador" class="card p-6 text-center sm:p-10">
          <h2 class="text-xl font-bold">Devenir ambassadeur FOLIO</h2>
          <p class="mx-auto mt-2 max-w-lg text-sm text-zinc-500">La candidature est volontaire. Votre lien personnel sera créé après validation de votre demande.</p>
          <button type="button" class="btn btn-primary mt-5" :disabled="applying" @click="apply"><LoaderCircle v-if="applying" class="size-4 animate-spin" /> Envoyer ma candidature</button>
        </section>

        <template v-else>
          <div v-if="ambassador.status === 'pending'" class="card mb-6 p-6 text-center">
            <h2 class="font-bold">Candidature en attente de validation</h2>
            <p class="mt-1 text-sm text-zinc-500">Votre lien sera disponible après approbation.</p>
          </div>
          <div v-if="ambassador.status === 'rejected'" class="card mb-6 p-6 text-center">
            <h2 class="font-bold">Candidature non retenue</h2>
            <p class="mt-1 text-sm text-zinc-500">Vous pouvez soumettre une nouvelle candidature volontaire.</p>
            <button type="button" class="btn btn-outline mt-4" :disabled="applying" @click="apply"><LoaderCircle v-if="applying" class="size-4 animate-spin" /> Soumettre une nouvelle candidature</button>
          </div>
          <div v-if="ambassador.status === 'disabled'" class="alert mb-6">Votre compte ambassadeur est désactivé.</div>

          <section v-if="notifications.length" class="card mb-6 p-5">
            <h2 class="font-bold">Notifications</h2>
            <div v-for="notification in notifications" :key="notification.id" class="mt-3 border-t border-zinc-100 pt-3">
              <p class="font-medium">{{ notification.title }}</p>
              <p class="mt-1 text-sm text-zinc-500">{{ notification.message }}</p>
            </div>
          </section>

          <section v-if="ambassador.status === 'active'" class="card mb-6 p-6">
            <h2 class="text-lg font-bold">COMMENT GAGNER AVEC FOLIO ?</h2>
            <ol class="mt-4 grid gap-3 sm:grid-cols-2">
              <li class="rounded-lg border border-zinc-200 p-4 text-sm"><strong>1.</strong> Partagez votre lien personnel.</li>
              <li class="rounded-lg border border-zinc-200 p-4 text-sm"><strong>2.</strong> Une personne découvre et rejoint Folio.</li>
              <li class="rounded-lg border border-zinc-200 p-4 text-sm"><strong>3.</strong> Elle crée son compte via votre lien.</li>
              <li class="rounded-lg border border-zinc-200 p-4 text-sm"><strong>4.</strong> Elle souscrit à une offre et paie.</li>
              <li class="rounded-lg border border-zinc-200 p-4 text-sm"><strong>5.</strong> Votre commission de 30 % est calculée après confirmation.</li>
              <li class="rounded-lg border border-zinc-200 p-4 text-sm"><strong>6.</strong> Vous consultez vos gains et demandez un retrait.</li>
            </ol>
          </section>

          <section v-if="stats && ambassador.status === 'active'" class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <article class="card p-5"><p class="text-sm text-zinc-500">Visiteurs</p><p class="mt-1 text-2xl font-bold">{{ stats.visitors }}</p></article>
            <article class="card p-5"><p class="text-sm text-zinc-500">Inscriptions</p><p class="mt-1 text-2xl font-bold">{{ stats.signups }}</p></article>
            <article class="card p-5"><p class="text-sm text-zinc-500">Clients ayant payé</p><p class="mt-1 text-2xl font-bold">{{ stats.paidCustomers }}</p></article>
            <article class="card p-5"><p class="text-sm text-zinc-500">Taux de conversion</p><p class="mt-1 text-2xl font-bold">{{ stats.conversionRate }} %</p></article>
            <article class="card p-5"><p class="text-sm text-zinc-500">Commissions en attente</p><p class="mt-1 text-2xl font-bold">{{ fcfa(stats.pendingAmount) }}</p></article>
            <article class="card p-5"><p class="text-sm text-zinc-500">Commissions confirmées</p><p class="mt-1 text-2xl font-bold">{{ fcfa(stats.confirmed) }}</p></article>
            <article class="card p-5"><p class="text-sm text-zinc-500">Solde disponible</p><p class="mt-1 text-2xl font-bold text-emerald-700">{{ fcfa(stats.available) }}</p></article>
            <article class="card p-5"><p class="text-sm text-zinc-500">Total retiré</p><p class="mt-1 text-2xl font-bold">{{ fcfa(stats.withdrawn) }}</p></article>
          </section>

          <section v-if="ambassador.status === 'active'" class="mt-6 grid gap-6 lg:grid-cols-[1fr_22rem]">
            <div class="card p-5">
              <h2 class="font-bold">Mon lien personnel actif</h2>
              <div class="mt-3 flex gap-2">
                <input :value="link" readonly class="input min-w-0 flex-1" />
                <button class="btn btn-outline" :title="copied ? 'Copié' : 'Copier'" @click="copyLink">
                  <Check v-if="copied" class="size-4" /><Copy v-else class="size-4" /><span class="hidden sm:inline">{{ copied ? 'Copié' : 'Copier' }}</span>
                </button>
              </div>
              <p class="mt-2 text-xs text-zinc-500">Code : <strong>{{ ambassador.code }}</strong></p>
              <p class="mt-1 text-xs font-semibold text-emerald-700">Lien actif</p>
              <div class="mt-3 flex flex-wrap gap-2">
                <button type="button" class="btn btn-outline" @click="shareWhatsapp">Partager sur WhatsApp</button>
                <button type="button" class="btn btn-outline" @click="shareFacebook">Partager sur Facebook</button>
              </div>
            </div>

            <form class="card p-5" @submit.prevent="withdraw">
              <h2 class="font-bold">Demander un retrait</h2>
              <Field class="mt-4" label="Montant (FCFA)">
                <input v-model.number="amount" type="number" min="100" class="input" required />
              </Field>
              <Field class="mt-3" label="Numéro Mobile Money">
                <input v-model="mobileMoney" class="input" autocomplete="tel" required />
              </Field>
              <button class="btn btn-primary mt-4 w-full" :disabled="busy">Demander le retrait</button>
            </form>
          </section>

          <section v-if="ambassador.status === 'active'" class="mt-6 grid gap-6 lg:grid-cols-2">
            <div class="card overflow-hidden">
              <h2 class="border-b border-zinc-100 px-5 py-4 font-bold">Historique des ventes</h2>
              <p v-if="!commissions.length" class="p-5 text-sm text-zinc-500">Aucune vente enregistrée.</p>
              <div v-for="row in commissions" :key="row.id" class="flex justify-between border-t border-zinc-100 px-5 py-3 text-sm">
                <div><p class="font-medium">{{ fcfa(row.commission_amount) }}</p><p class="text-xs text-zinc-500">{{ shortDate(row.created_at) }}</p></div>
                <span class="text-xs capitalize text-zinc-500">{{ row.status }}</span>
              </div>
            </div>
            <div class="card overflow-hidden">
              <h2 class="border-b border-zinc-100 px-5 py-4 font-bold">Historique des retraits</h2>
              <p v-if="!withdrawals.length" class="p-5 text-sm text-zinc-500">Aucune demande.</p>
              <div v-for="row in withdrawals" :key="row.id" class="flex justify-between border-t border-zinc-100 px-5 py-3 text-sm">
                <div><p class="font-medium">{{ fcfa(row.amount) }}</p><p class="text-xs text-zinc-500">{{ shortDate(row.requested_at) }}</p></div>
                <span class="text-xs capitalize text-zinc-500">{{ row.status }}</span>
              </div>
            </div>
          </section>
        </template>
      </div>
    </main>
  </div>
</template>
