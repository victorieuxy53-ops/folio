<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { getConfiguredAdSlot } from '../../shared/advertising'
import { advertisingConfig } from '../lib/advertising'
import { advertisingConsent } from '../lib/consent'

const props = defineProps<{ slot: string; format?: 'auto' | 'horizontal' | 'rectangle' }>()
const unavailable = ref(false)
const configuredSlot = computed(() => getConfiguredAdSlot(advertisingConfig, 'home'))
const show = computed(() => !!configuredSlot.value && configuredSlot.value === props.slot && advertisingConsent.value === 'granted' && !unavailable.value)
let intersectionObserver: IntersectionObserver | undefined
let fillObserver: MutationObserver | undefined

function pushAd() {
  const adsbygoogle = (window as unknown as { adsbygoogle?: unknown[] }).adsbygoogle ?? []
  adsbygoogle.push({})
  ;(window as unknown as { adsbygoogle: unknown[] }).adsbygoogle = adsbygoogle
  const ad = document.querySelector<HTMLElement>('ins.adsbygoogle')
  if (!ad) return
  if (ad.dataset.adStatus === 'unfilled') {
    unavailable.value = true
    return
  }
  fillObserver = new MutationObserver(() => {
    if (ad.dataset.adStatus === 'unfilled') {
      unavailable.value = true
      fillObserver?.disconnect()
    }
  })
  fillObserver.observe(ad, { attributes: true, attributeFilter: ['data-ad-status'] })
}

function loadScript() {
  if (!show.value) return
  if (document.querySelector('script[data-folio-adsense]')) {
    pushAd()
    return
  }

  const script = document.createElement('script')
  script.async = true
  script.crossOrigin = 'anonymous'
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(advertisingConfig.client)}`
  script.dataset.folioAdsense = 'true'
  script.onload = pushAd
  script.onerror = () => { unavailable.value = true }
  document.head.appendChild(script)
}

function observeSlot() {
  const ad = document.querySelector('ins.adsbygoogle')
  if (!ad) return
  if (!('IntersectionObserver' in window)) {
    loadScript()
    return
  }
  intersectionObserver?.disconnect()
  intersectionObserver = new IntersectionObserver((entries) => {
    if (entries.some((entry) => entry.isIntersecting)) {
      intersectionObserver?.disconnect()
      loadScript()
    }
  }, { rootMargin: '200px' })
  intersectionObserver.observe(ad)
}

onMounted(() => { if (show.value) observeSlot() })
onBeforeUnmount(() => {
  intersectionObserver?.disconnect()
  fillObserver?.disconnect()
})
watch(show, (visible) => {
  if (visible) observeSlot()
  else intersectionObserver?.disconnect()
}, { flush: 'post' })
</script>

<template>
  <aside v-if="show" class="mx-auto my-6 max-w-5xl px-4 sm:px-6" aria-label="Publicité">
    <ins
      class="adsbygoogle block min-h-[90px] overflow-hidden"
      style="display:block"
      :data-ad-client="advertisingConfig.client"
      :data-ad-slot="configuredSlot"
      :data-ad-format="props.format ?? 'auto'"
      :data-full-width-responsive="true"
    ></ins>
  </aside>
</template>
