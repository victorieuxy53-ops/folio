<script setup lang="ts">
import ImageUpload from './ImageUpload.vue'
import ListEditor from './ListEditor.vue'

export interface ProEditorField {
  key: string
  label: string
  type?: 'text' | 'textarea' | 'url' | 'date' | 'image' | 'checkbox'
  hint?: string
}

const props = defineProps<{
  items: object[]
  create: () => object
  title: (item: object, index: number) => string
  fields: ProEditorField[]
  addLabel: string
}>()

function value(item: object, key: string): string | boolean {
  return (item as Record<string, string | boolean>)[key] ?? ''
}

function update(item: object, key: string, next: string | boolean) {
  (item as Record<string, string | boolean>)[key] = next
}
</script>

<template>
  <ListEditor :items="props.items" :create="props.create" :title="props.title" :add-label="props.addLabel">
    <template #default="{ item }">
      <div class="grid gap-4 sm:grid-cols-2">
        <label v-for="field in fields" :key="field.key" class="block space-y-1.5" :class="field.type === 'textarea' || field.type === 'image' ? 'sm:col-span-2' : ''">
          <span class="label">{{ field.label }}</span>
          <textarea
            v-if="field.type === 'textarea'"
            :value="String(value(item, field.key))"
            class="input min-h-24 resize-y"
            :placeholder="field.hint"
            @input="update(item, field.key, ($event.target as HTMLTextAreaElement).value)"
          />
          <ImageUpload
            v-else-if="field.type === 'image'"
            :model-value="String(value(item, field.key))"
            @update:model-value="update(item, field.key, $event)"
          />
          <span v-else-if="field.type === 'checkbox'" class="flex items-center gap-2 py-2">
            <input
              type="checkbox"
              class="size-4 accent-brand-600"
              :checked="value(item, field.key) === true"
              @change="update(item, field.key, ($event.target as HTMLInputElement).checked)"
            />
            <span class="text-sm text-zinc-600">{{ field.hint || field.label }}</span>
          </span>
          <input
            v-else
            :type="field.type || 'text'"
            :value="String(value(item, field.key))"
            class="input"
            :placeholder="field.hint"
            @input="update(item, field.key, ($event.target as HTMLInputElement).value)"
          />
        </label>
      </div>
    </template>
  </ListEditor>
</template>