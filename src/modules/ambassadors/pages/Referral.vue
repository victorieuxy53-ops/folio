<script setup lang="ts">
import { onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { captureReferral } from '../referral'

const route = useRoute()
const router = useRouter()

onMounted(() => {
  captureReferral(typeof route.params.code === 'string' ? route.params.code : '')
  router.replace('/auth?mode=signup&next=/app')
})
</script>

<template>
  <div class="grid min-h-dvh place-items-center"><p class="text-sm text-zinc-500">Préparation de votre recommandation…</p></div>
</template>
