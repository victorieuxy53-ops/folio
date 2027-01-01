<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { LoaderCircle } from '@lucide/vue'
import AppBar from '../../../components/AppBar.vue'
import MfaGate from '../../../components/MfaGate.vue'
import { isAdmin } from '../../../lib/auth'
import { ambassadorService } from '../AmbassadorService'
import { fcfa } from '../../../lib/format'

const verified = ref(false)
const loading = ref(true)
const error = ref('')
const ambassadors = ref<any[]>([])
const withdrawals = ref<any[]>([])
const settings = ref({ commission_rate_bps: 3000, active_ambassadors_limit: 10 })
const rate = ref(30)
const limit = ref(10)

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await ambassadorService.adminList() as any
    ambassadors.value = data.ambassadors ?? []
    withdrawals.value = data.withdrawals ?? []
    settings.value = data.settings ?? settings.value
    rate.value = Number(settings.value.commission_rate_bps) / 100
    limit.value = Number(settings.value.active_ambassadors_limit)
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Chargement impossible.'
  } finally {
    loading.value = false
  }
}

async function setStatus(row: any, status: 'active' | 'disabled' | 'rejected') {
  try {
    await ambassadorService.setAmbassadorStatus(row.id, status)
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Modification impossible.'
  }
}

async function setWithdrawal(row: any, status: 'approved' | 'rejected' | 'paid') {
  try {
    await ambassadorService.processWithdrawal(row.id, status)
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Traitement impossible.'
  }
}

async function saveSettings() {
  try {
    await ambassadorService.saveSettings(Math.round(rate.value * 100), limit.value)
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Paramètres invalides.'
  }
}

function onVerified() {
  verified.value = true
  load()
}

onMounted(() => {
  if (!isAdmin.value) loading.value = false
})
</script>

<template>
  <div class="min-h-dvh">
    <AppBar />
    <div v-if="!isAdmin" class="grid place-items-center px-4 py-16">
      <div class="card max-w-sm p-6 text-center"><h1 class="text-xl font-bold">Accès réservé</h1></div>
    </div>
    <MfaGate v-else-if="!verified" @ready="onVerified" />
    <main v-else class="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 class="mb-6 text-2xl font-extrabold">Administration — Ambassadeurs</h1>
      <p v-if="error" class="alert mb-5">{{ error }}</p>
      <div v-if="loading" class="grid place-items-center py-16"><LoaderCircle class="size-8 animate-spin text-brand-600" /></div>
      <template v-else>
        <section class="card mb-6 p-5">
          <h2 class="font-bold">Configuration</h2>
          <div class="mt-4 flex flex-wrap items-end gap-3">
            <label class="text-sm text-zinc-600">Taux (%)<input v-model.number="rate" type="number" min="0" max="100" step="0.1" class="input mt-1 w-28" /></label>
            <label class="text-sm text-zinc-600">Ambassadeurs actifs max<input v-model.number="limit" type="number" min="1" max="100" class="input mt-1 w-28" /></label>
            <button class="btn btn-primary" @click="saveSettings">Enregistrer</button>
          </div>
        </section>

        <section class="card mb-6 overflow-hidden">
          <h2 class="border-b border-zinc-100 px-5 py-4 font-bold">Ambassadeurs</h2>
          <p v-if="!ambassadors.length" class="p-5 text-sm text-zinc-500">Aucun ambassadeur.</p>
          <div v-for="row in ambassadors" :key="row.id" class="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 px-5 py-4">
            <div>
              <p class="font-medium">{{ row.profiles?.full_name || row.profiles?.email || row.user_id }}</p>
              <p class="text-xs text-zinc-500">{{ row.code }} · {{ row.status }}</p>
              <p v-if="row.status === 'active' && row.affiliate_link" class="mt-1 break-all text-xs text-zinc-500">Lien : {{ row.affiliate_link }}</p>
              <p v-if="row.stats" class="mt-1 text-xs text-zinc-500">
                {{ row.stats.visitors }} visiteurs · {{ row.stats.signups }} inscriptions · {{ row.stats.paidCustomers }} clients payants · {{ row.stats.conversionRate }} % conversion
              </p>
            </div>
            <div class="flex flex-wrap gap-2">
              <button v-if="row.status !== 'active'" class="btn btn-primary" @click="setStatus(row, 'active')">Accepter</button>
              <button v-if="row.status === 'pending'" class="btn btn-danger" @click="setStatus(row, 'rejected')">Refuser</button>
              <button v-if="row.status !== 'disabled' && row.status !== 'rejected'" class="btn btn-outline" @click="setStatus(row, 'disabled')">Désactiver</button>
            </div>
          </div>
        </section>

        <section class="card overflow-hidden">
          <h2 class="border-b border-zinc-100 px-5 py-4 font-bold">Demandes de retrait</h2>
          <p v-if="!withdrawals.length" class="p-5 text-sm text-zinc-500">Aucune demande.</p>
          <div v-for="row in withdrawals" :key="row.id" class="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 px-5 py-4">
            <div><p class="font-medium">{{ fcfa(row.amount) }} · {{ row.mobile_money }}</p><p class="text-xs text-zinc-500">{{ row.status }} · {{ row.ambassadors?.code }}</p></div>
            <div class="flex gap-2">
              <button v-if="row.status === 'pending'" class="btn btn-outline" @click="setWithdrawal(row, 'approved')">Approuver</button>
              <button v-if="row.status === 'pending'" class="btn btn-danger" @click="setWithdrawal(row, 'rejected')">Refuser</button>
              <button v-if="row.status === 'approved'" class="btn btn-primary" @click="setWithdrawal(row, 'paid')">Marquer payé</button>
            </div>
          </div>
        </section>
      </template>
    </main>
  </div>
</template>
