<script setup lang="ts">
import { ref } from 'vue'
import { Download, LoaderCircle, LockKeyhole, ShieldCheck } from '@lucide/vue'
import type { Content } from '../../../shared/portfolio'
import { emptyResumeEntry, emptyResumeProject } from '../../../shared/portfolio'
import { supabase } from '../../lib/supabase'
import { isPrimaryAdmin, session } from '../../lib/auth'
import { createResumePdf, downloadResumePdf } from '../../lib/resumePdf'
import Field from '../Field.vue'
import ListEditor from '../ListEditor.vue'
import TagInput from '../TagInput.vue'

const props = defineProps<{ content: Content; portfolioId: string }>()
const busy = ref(false)
const error = ref('')

async function savePrivatePdf() {
  if (!session.value) return
  busy.value = true
  error.value = ''
  try {
    const blob = await createResumePdf(props.content)
    if (isPrimaryAdmin.value) {
      const token = session.value.access_token
      const form = new FormData()
      form.set('portfolioId', props.portfolioId)
      form.set('file', blob, 'cv.pdf')
      const response = await fetch('/api/admin-resume', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      })
      const result = await response.json() as { path?: string; error?: string }
      if (!response.ok || !result.path) throw new Error(result.error || 'Impossible d’enregistrer le CV privé.')
      props.content.resume.draftPdfPath = result.path
      return
    }
    const path = `${session.value.user.id}/${crypto.randomUUID()}.pdf`
    const { error: uploadError } = await supabase.storage.from('resume-private').upload(path, blob, { contentType: 'application/pdf', upsert: false })
    if (uploadError) throw uploadError
    props.content.resume.draftPdfPath = path
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Impossible de créer ou d’enregistrer votre CV privé.'
  } finally {
    busy.value = false
  }
}

async function download() {
  await downloadResumePdf(props.content)
}
</script>

<template>
  <div class="space-y-8">
    <section class="space-y-4">
      <div>
        <h3 class="font-semibold">Profil professionnel</h3>
        <p class="mt-1 text-sm text-zinc-600">Les nom, titre, photo, ville, téléphone, e-mail et liens viennent déjà du profil.</p>
      </div>
      <Field label="Objectif de carrière" hint="Présentez la fonction recherchée, sans promesse ni information inventée.">
        <textarea v-model="content.resume.careerObjective" rows="4" class="input resize-y" placeholder="Ex. : Obtenir un poste de responsable commercial à forte dimension régionale." />
      </Field>
      <Field label="Domaine d’expertise">
        <input v-model="content.resume.domain" class="input" placeholder="Ex. : Gestion de projet, finance, développement web" />
      </Field>
    </section>

    <section class="space-y-3">
      <div><h3 class="font-semibold">Expériences professionnelles</h3><p class="text-sm text-zinc-600">Classez les expériences de la plus récente à la plus ancienne.</p></div>
      <ListEditor :items="content.resume.experiences" :create="emptyResumeEntry" add-label="Ajouter une expérience" :title="(item, i) => item.title || `Expérience ${i + 1}`">
        <template #default="{ item }">
          <div class="grid gap-3 sm:grid-cols-2">
            <Field label="Entreprise"><input v-model="item.organization" class="input" placeholder="Ex. : MTN Côte d’Ivoire" /></Field>
            <Field label="Poste"><input v-model="item.title" class="input" placeholder="Ex. : Chargée de communication" /></Field>
            <Field label="Début"><input v-model="item.startDate" class="input" placeholder="Ex. : 03/2023" /></Field>
            <Field label="Fin"><input v-model="item.endDate" class="input" placeholder="Ex. : 08/2025 ou vide = aujourd’hui" /></Field>
            <Field label="Ville / pays" class="sm:col-span-2"><input v-model="item.location" class="input" placeholder="Ex. : Abidjan, Côte d’Ivoire" /></Field>
            <Field label="Missions et responsabilités" class="sm:col-span-2"><textarea v-model="item.description" rows="3" class="input resize-y" placeholder="Décrivez les missions réellement confiées." /></Field>
            <div class="sm:col-span-2"><span class="label">Réalisations chiffrées</span><TagInput v-model="item.achievements" placeholder="Ex. : +24 % de ventes en 12 mois" /><p class="mt-1 text-xs text-zinc-500">Conseil : ajoutez un chiffre réel, une portée ou un résultat vérifiable.</p></div>
          </div>
        </template>
      </ListEditor>
    </section>

    <section class="space-y-3">
      <div><h3 class="font-semibold">Formations</h3><p class="text-sm text-zinc-600">Du diplôme le plus récent au plus ancien.</p></div>
      <ListEditor :items="content.resume.education" :create="emptyResumeEntry" add-label="Ajouter une formation" :title="(item, i) => item.title || `Formation ${i + 1}`">
        <template #default="{ item }">
          <div class="grid gap-3 sm:grid-cols-2">
            <Field label="Établissement"><input v-model="item.organization" class="input" placeholder="Ex. : Université de Lomé" /></Field>
            <Field label="Diplôme"><input v-model="item.title" class="input" placeholder="Ex. : Master en gestion" /></Field>
            <Field label="Début"><input v-model="item.startDate" class="input" placeholder="Ex. : 2021" /></Field>
            <Field label="Fin"><input v-model="item.endDate" class="input" placeholder="Ex. : 2023" /></Field>
            <Field label="Ville / pays" class="sm:col-span-2"><input v-model="item.location" class="input" /></Field>
            <Field label="Description facultative" class="sm-col-span-2"><textarea v-model="item.description" rows="2" class="input resize-y" /></Field>
          </div>
        </template>
      </ListEditor>
    </section>

    <section class="space-y-4">
      <h3 class="font-semibold">Compétences</h3>
      <div><span class="label">Compétences techniques</span><TagInput v-model="content.resume.technicalSkills" placeholder="Ex. : SQL, analyse de données" /></div>
      <div><span class="label">Compétences comportementales</span><TagInput v-model="content.resume.softSkills" placeholder="Ex. : Leadership, négociation" /></div>
      <div><span class="label">Outils et logiciels</span><TagInput v-model="content.resume.tools" placeholder="Ex. : Excel, Figma, SAP" /></div>
    </section>

    <section class="space-y-3">
      <h3 class="font-semibold">Langues</h3>
      <ListEditor :items="content.resume.languages" :create="() => ({ name: '', level: '' })" add-label="Ajouter une langue" :title="(item, i) => item.name || `Langue ${i + 1}`">
        <template #default="{ item }">
          <div class="grid gap-3 sm:grid-cols-2"><Field label="Langue"><input v-model="item.name" class="input" placeholder="Ex. : Français" /></Field><Field label="Niveau"><input v-model="item.level" class="input" placeholder="Ex. : Courant, C1, natif" /></Field></div>
        </template>
      </ListEditor>
    </section>

    <section class="space-y-4">
      <h3 class="font-semibold">Informations complémentaires</h3>
      <div><span class="label">Certifications</span><TagInput v-model="content.resume.certifications" placeholder="Ex. : PMP, Google UX" /></div>
      <div><span class="label">Réalisations personnelles</span><TagInput v-model="content.resume.achievements" placeholder="Ex. : Prix, publication, classement" /></div>
      <div><span class="label">Bénévolat</span><TagInput v-model="content.resume.volunteer" placeholder="Ex. : Responsable bénévoles" /></div>
      <div><span class="label">Références professionnelles</span><TagInput v-model="content.resume.references" placeholder="Nom, poste et organisation uniquement si autorisé" /></div>
    </section>

    <section class="space-y-3">
      <h3 class="font-semibold">Projets professionnels</h3>
      <ListEditor :items="content.resume.projects" :create="emptyResumeProject" add-label="Ajouter un projet" :title="(item, i) => item.title || `Projet ${i + 1}`">
        <template #default="{ item }">
          <div class="grid gap-3 sm:grid-cols-2">
            <Field label="Projet"><input v-model="item.title" class="input" /></Field>
            <Field label="Organisation"><input v-model="item.organization" class="input" /></Field>
            <Field label="Période"><input v-model="item.period" class="input" /></Field>
            <Field label="Lien"><input v-model="item.url" class="input" placeholder="https://…" /></Field>
            <Field label="Description" class="sm:col-span-2"><textarea v-model="item.description" rows="3" class="input resize-y" /></Field>
          </div>
        </template>
      </ListEditor>
    </section>

    <section class="card space-y-4 p-4">
      <div class="flex items-start gap-3"><LockKeyhole class="mt-0.5 size-5 shrink-0 text-zinc-500" /><div><p class="font-semibold">Confidentialité du CV</p><p class="text-sm text-zinc-500">Autorisez séparément la publication du CV dans votre portfolio.</p></div></div>
      <label class="flex cursor-pointer items-center gap-3"><input v-model="content.resume.public" type="checkbox" class="size-4 accent-brand-600" /><span class="text-sm font-medium">Publier mon CV dans le portfolio public</span></label>
      <button type="button" class="btn btn-outline w-full" :disabled="busy" @click="savePrivatePdf"><LoaderCircle v-if="busy" class="size-4 animate-spin" /><ShieldCheck v-else class="size-4" /> Générer et enregistrer le PDF privé</button>
      <button type="button" class="btn btn-primary w-full" @click="download"><Download class="size-4" /> {{ isPrimaryAdmin ? 'Télécharger le CV en PDF' : 'Télécharger mon CV en PDF' }}</button>
      <p v-if="error" class="text-sm text-red-600">{{ error }}</p>
    </section>
  </div>
</template>
