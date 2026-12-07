<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Check, Copy, LoaderCircle, Wallet } from '@lucide/vue'
import AppBar from '../../../components/AppBar.vue'
import Field from '../../../components/Field.vue'
import { ambassadorService } from '../AmbassadorService'
import { fcfa, shortDate } from '../../../lib/format'
import { consumePendingAmbassadorApplication, clearPendingAmbassadorApplication } from '../pendingApplication'

const loading = ref(true)
const error = ref('')
const ambassador = ref<any>(null)
const stats = ref<any>(null)
const commissions = ref<any[]>([])
const withdrawals = ref<any[]>([])
const amount = ref<number>(0)
const mobileMoney = ref('')
const busy = ref(false)
const copied = ref(false)

async function load() {
  loading.value = true
  error.value = ''
  try {
    if (consumePendingAmbassadorApplication()) {
      try {
        await ambassadorService.apply()
      } catch (e) {
        clearPendingAmbassadorApplication()
        throw e
      }
    }
    const data = await ambassadorService.getDashboard()
    ambassador.value = (data as any).ambassador
    stats.value = (data as any).stats
    commissions.value = (data as any).commissions ?? []
    withdrawals.value = (data as any).withdrawals ?? []
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Chargement impossible.'
  } finally {
    loading.value = false
  }
}

async function apply() {
  busy.value = true
  error.value = ''
  try {
    await ambassadorService.apply()
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Candidature impossible.'
  } finally {
    busy.value = false
  }
}

async function copyLink() {
  if (!ambassador.value?.code) return
  await navigator.clipboard.writeText(`${location.origin}/r/${ambassador.value.code}`)
  copied.value = true
  setTimeout(() => copied.value = false, 1800)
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
        <h1 class="text-2xl font-extrabold sm:text-3xl">Folio Ambassadeurs</h1>
        <p class="mt-1 text-zinc-500">Recommandez Folio et suivez vos commissions.</p>
      </div>

      <div v-if="loading" class="grid place-items-center py-24"><LoaderCircle class="size-8 animate-spin text-brand-600" /></div>
      <div v-else>
        <div v-if="error" class="alert mb-5">{{ error }}</div>

        <section v-if="!ambassador" class="card p-6 text-center sm:p-10">
          <Wallet class="mx-auto size-10 text-brand-600" />
          <h2 class="mt-4 text-xl font-bold">Devenir ambassadeur</h2>
          <p class="mx-auto mt-2 max-w-lg text-sm text-zinc-500">Postulez pour recevoir un code et un lien personnel.</p>
          <button class="btn btn-primary mt-6" :disabled="busy" @click="apply">
            <LoaderCircle v-if="busy" class="size-4 animate-spin" /> Envoyer ma candidature
          </button>
        </section>

        <template v-else>
          <div v-if="ambassador.status === 'pending'" class="card mb-6 p-6 text-center">
            <h2 class="font-bold">Candidature en attente de validation</h2>
            <p class="mt-1 text-sm text-zinc-500">Code provisoire : <strong>{{ ambassador.code }}</strong></p>
          </div>
          <div v-if="ambassador.status === 'disabled'" class="alert mb-6">Votre compte ambassadeur est désactivé.</div>

          <section v-if="stats" class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <article class="card p-5"><p class="text-sm text-zinc-500">Personnes recommandées</p><p class="mt-1 text-2xl font-bold">{{ stats.referrals }}</p></article>
            <article class="card p-5"><p class="text-sm text-zinc-500">Ventes réalisées</p><p class="mt-1 text-2xl font-bold">{{ stats.sales }}</p></article>
            <article class="card p-5"><p class="text-sm text-zinc-500">Ventes en attente</p><p class="mt-1 text-2xl font-bold">{{ stats.pending }}</p></article>
            <article class="card p-5"><p class="text-sm text-zinc-500">Commissions générées</p><p class="mt-1 text-2xl font-bold">{{ fcfa(stats.commissions) }}</p></article>
            <article class="card p-5"><p class="text-sm text-zinc-500">Commissions disponibles</p><p class="mt-1 text-2xl font-bold text-emerald-700">{{ fcfa(stats.available) }}</p></article>
            <article class="card p-5"><p class="text-sm text-zinc-500">Commissions retirées</p><p class="mt-1 text-2xl font-bold">{{ fcfa(stats.paid) }}</p></article>
          </section>

          <section v-if="ambassador.status === 'active'" class="mt-6 grid gap-6 lg:grid-cols-[1fr_22rem]">
            <div class="card p-5">
              <h2 class="font-bold">Votre lien personnel</h2>
              <div class="mt-3 flex gap-2">
                <input :value="link" readonly class="input min-w-0 flex-1" />
                <button class="btn btn-outline" :title="copied ? 'Copié' : 'Copier'" @click="copyLink">
                  <Check v-if="copied" class="size-4" /><Copy v-else class="size-4" /><span class="hidden sm:inline">{{ copied ? 'Copié' : 'Copier' }}</span>
                </button>
              </div>
              <p class="mt-2 text-xs text-zinc-500">Code : <strong>{{ ambassador.code }}</strong></p>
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

          <section class="mt-6 grid gap-6 lg:grid-cols-2">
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
