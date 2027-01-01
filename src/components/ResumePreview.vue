<script setup lang="ts">
import type { Content } from '../../shared/portfolio'
defineProps<{ content: Content }>()
</script>

<template>
  <article class="mx-auto min-h-[842px] w-[595px] max-w-full bg-white px-14 py-12 text-[12px] leading-5 text-zinc-900 shadow-sm" aria-label="Aperçu du CV">
    <header class="text-center">
      <h1 class="text-[22px] font-bold leading-tight text-zinc-950">{{ content.name || 'Nom professionnel' }}</h1>
      <p class="mt-1 text-[13px] font-semibold">{{ content.headline || content.resume.domain || 'Titre professionnel' }}</p>
      <p class="mt-2 text-[10px] text-zinc-600">
        {{ [content.location, content.email, content.phone, content.socials.linkedin].filter(Boolean).join('  |  ') }}
      </p>
    </header>

    <section v-if="content.resume.careerObjective || content.bio" class="mt-7">
      <h2 class="border-b border-zinc-700 pb-1 text-[11px] font-bold uppercase tracking-wide">Profil professionnel</h2>
      <p class="mt-2 whitespace-pre-line">{{ content.resume.careerObjective || content.bio }}</p>
    </section>

    <section v-if="content.resume.experiences.length || content.experiences.length" class="mt-6">
      <h2 class="border-b border-zinc-700 pb-1 text-[11px] font-bold uppercase tracking-wide">Expérience professionnelle</h2>
      <template v-if="content.resume.experiences.length">
        <div v-for="(item, i) in content.resume.experiences" :key="i" class="mt-3">
          <div class="flex items-start justify-between gap-4">
            <p class="font-bold">{{ item.title || 'Poste' }}</p>
            <p class="shrink-0 text-[10px]">{{ [item.startDate, item.endDate || 'Aujourd’hui'].filter(Boolean).join(' - ') }}</p>
          </div>
          <p class="font-semibold">{{ [item.organization, item.location].filter(Boolean).join(' | ') }}</p>
          <p v-if="item.description" class="mt-1 whitespace-pre-line">{{ item.description }}</p>
          <ul v-if="item.achievements.some(Boolean)" class="mt-1 list-disc pl-5">
            <li v-for="achievement in item.achievements.filter(Boolean)" :key="achievement">{{ achievement }}</li>
          </ul>
        </div>
      </template>
      <template v-else>
        <div v-for="(item, i) in content.experiences" :key="i" class="mt-3">
          <p class="font-bold">{{ item.role }}</p>
          <p class="font-semibold">{{ [item.org, item.period].filter(Boolean).join(' | ') }}</p>
          <p v-if="item.text" class="mt-1 whitespace-pre-line">{{ item.text }}</p>
        </div>
      </template>
    </section>

    <section v-if="content.resume.education.length || content.education.length" class="mt-6">
      <h2 class="border-b border-zinc-700 pb-1 text-[11px] font-bold uppercase tracking-wide">Formation</h2>
      <template v-if="content.resume.education.length">
        <div v-for="(item, i) in content.resume.education" :key="i" class="mt-3">
          <p class="font-bold">{{ item.title }}</p>
          <p>{{ [item.organization, item.location, item.startDate, item.endDate].filter(Boolean).join(' | ') }}</p>
          <p v-if="item.description" class="mt-1">{{ item.description }}</p>
        </div>
      </template>
      <template v-else>
        <div v-for="(item, i) in content.education" :key="i" class="mt-3">
          <p class="font-bold">{{ item.role }}</p>
          <p>{{ [item.org, item.period].filter(Boolean).join(' | ') }}</p>
        </div>
      </template>
    </section>

    <section v-if="content.resume.technicalSkills.length || content.resume.softSkills.length || content.resume.tools.length || content.skills.length" class="mt-6">
      <h2 class="border-b border-zinc-700 pb-1 text-[11px] font-bold uppercase tracking-wide">Compétences</h2>
      <p v-if="content.resume.technicalSkills.length" class="mt-2"><strong>Compétences techniques :</strong> {{ content.resume.technicalSkills.filter(Boolean).join(', ') }}</p>
      <p v-if="content.resume.softSkills.length"><strong>Compétences comportementales :</strong> {{ content.resume.softSkills.filter(Boolean).join(', ') }}</p>
      <p v-if="content.resume.tools.length"><strong>Outils et logiciels :</strong> {{ content.resume.tools.filter(Boolean).join(', ') }}</p>
      <p v-if="!content.resume.technicalSkills.length && !content.resume.softSkills.length && !content.resume.tools.length" class="mt-2">{{ content.skills.join(', ') }}</p>
    </section>

    <section v-if="content.resume.languages.length" class="mt-6">
      <h2 class="border-b border-zinc-700 pb-1 text-[11px] font-bold uppercase tracking-wide">Langues</h2>
      <p class="mt-2">{{ content.resume.languages.filter((item) => item.name).map((item) => `${item.name}${item.level ? ` (${item.level})` : ''}`).join('  |  ') }}</p>
    </section>

    <section v-if="content.resume.certifications.length" class="mt-6">
      <h2 class="border-b border-zinc-700 pb-1 text-[11px] font-bold uppercase tracking-wide">Certifications</h2>
      <ul class="mt-2 list-disc pl-5"><li v-for="item in content.resume.certifications.filter(Boolean)" :key="item">{{ item }}</li></ul>
    </section>
  </article>
</template>
