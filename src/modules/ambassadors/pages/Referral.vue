<script setup lang="ts">
import { onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { captureReferral, clearReferral } from '../referral'
import { session } from '../../../lib/auth'

const route = useRoute()
const router = useRouter()

onMounted(async () => {
  try {
    await captureReferral(typeof route.params.code === 'string' ? route.params.code : '')
  } catch {}
  if (session.value) {
    clearReferral()
    await router.replace('/app')
    return
  }
  await router.replace('/auth?mode=signup&next=/app')
})
</script>

<template>
  <div class="grid min-h-dvh place-items-center"><p class="text-sm text-zinc-500">Préparation de votre recommandation…</p></div>
</template>
