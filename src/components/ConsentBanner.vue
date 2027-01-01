<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { advertisingConsent, setAdvertisingConsent } from '../lib/consent'

const route = useRoute()
const visible = ref(false)
const customizing = ref(false)
const advertisingEnabled = ref(false)
const eligiblePage = computed(() => route.path === '/' || route.meta.kind === 'cookies')

watch([eligiblePage, advertisingConsent], ([eligible, consent]) => {
  if (!eligible || consent !== null) visible.value = false
  else visible.value = true
}, { immediate: true })

function choose(value: 'granted' | 'denied') {
  setAdvertisingConsent(value)
  visible.value = false
  customizing.value = false
}

function personalize() {
  advertisingEnabled.value = advertisingConsent.value === 'granted'
  customizing.value = true
}

function openPreferences() {
  if (!eligiblePage.value) return
  visible.value = true
  customizing.value = advertisingConsent.value !== null
  advertisingEnabled.value = advertisingConsent.value === 'granted'
}

onMounted(() => window.addEventListener('folio-manage-cookies', openPreferences))
onBeforeUnmount(() => window.removeEventListener('folio-manage-cookies', openPreferences))

function savePreferences() {
  choose(advertisingEnabled.value ? 'granted' : 'denied')
}
</script>

<template>
  <section
    v-if="visible"
    class="fixed inset-x-2 bottom-2 z-[70] mx-auto max-w-2xl rounded-xl border border-zinc-200 bg-white p-3 shadow-xl sm:inset-x-3 sm:bottom-6 sm:p-5"
    role="dialog"
    aria-labelledby="cookie-title"
    aria-describedby="cookie-description"
  >
    <h2 id="cookie-title" class="text-sm font-bold sm:text-base">Vos préférences en matière de cookies</h2>
    <p id="cookie-description" class="mt-1 text-xs leading-4 text-zinc-600 sm:text-sm sm:leading-6">
      <span class="sm:hidden">Choisissez vos préférences pour les cookies publicitaires.</span>
      <span class="hidden sm:inline">Folio utilise le stockage nécessaire au fonctionnement du service. Avec votre accord, des cookies publicitaires pourront être utilisés si les annonces sont activées.</span>
    </p>

    <label v-if="customizing" class="mt-3 flex items-start gap-3 rounded-lg border border-zinc-200 p-3 text-sm sm:mt-4">
      <input v-model="advertisingEnabled" type="checkbox" class="mt-1 size-4 accent-brand-600">
      <span><strong class="block">Publicité</strong>Autoriser les cookies et traceurs publicitaires.</span>
    </label>

    <div class="mt-2 grid grid-cols-2 gap-1.5 sm:mt-4 sm:flex sm:flex-wrap sm:gap-2">
      <template v-if="customizing">
        <button type="button" class="btn btn-primary w-full justify-center !px-2 !py-2 text-xs sm:w-auto sm:!px-4 sm:!py-2 sm:text-sm" @click="savePreferences">Enregistrer mes choix</button>
        <button type="button" class="btn btn-outline w-full justify-center !px-2 !py-2 text-xs sm:w-auto sm:!px-4 sm:!py-2 sm:text-sm" @click="choose('denied')">Tout refuser</button>
      </template>
      <template v-else>
        <button type="button" class="btn btn-primary w-full justify-center !px-2 !py-2 text-xs sm:w-auto sm:!px-4 sm:!py-2 sm:text-sm" @click="choose('granted')">Accepter</button>
        <button type="button" class="btn btn-outline w-full justify-center !px-2 !py-2 text-xs sm:w-auto sm:!px-4 sm:!py-2 sm:text-sm" @click="choose('denied')">Refuser</button>
        <button type="button" class="btn btn-ghost w-full justify-center !px-2 !py-2 text-xs sm:w-auto sm:!px-4 sm:!py-2 sm:text-sm" @click="personalize">Personnaliser</button>
      </template>
      <RouterLink to="/cookies" class="btn btn-ghost w-full justify-center !px-2 !py-2 text-xs sm:w-auto sm:!px-4 sm:!py-2 sm:text-sm">En savoir plus</RouterLink>
    </div>
  </section>
</template>
