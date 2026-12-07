<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { Check, Camera, ChevronDown, MessageSquareText, X } from 'lucide-vue-next'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseIconButton from '@/components/base/BaseIconButton.vue'
import BaseTextarea from '@/components/base/BaseTextarea.vue'
import StatusBadge from '@/components/base/StatusBadge.vue'
import EvidenceLightbox from '@/components/base/EvidenceLightbox.vue'
import { useTechnicianEvidenceGallery } from '@/composables/useTechnicianEvidenceGallery'
import type { EvidenceReference } from '@/types/siteInsights'
import TechnicianEvidencePicker from '@/components/domain/services/TechnicianEvidencePicker.vue'
import type { MipEvaluation, TechnicianCriterion, TechnicianCriterionEvaluationMutation } from '@/types/technicianServices'

const props = defineProps<{
  actorId?: string
  draftFiles?: File[]
  draftPaths?: string[]
  serviceId?: string
  protectedPaths?: string[]
  criterion: TechnicianCriterion
  mutation: TechnicianCriterionEvaluationMutation | null
  editable: boolean
  syncing: boolean
  draftText?: string
  validationError?: string
}>()
const emit = defineEmits<{
  save: [evaluation: MipEvaluation | null, observation: string, files: File[], retainedEvidenceStoragePaths: string[], done: (saved: boolean) => void]
  draft: [evaluation: MipEvaluation | null, observation: string, files: File[], retainedEvidenceStoragePaths?: string[]]
  retry: []
  useRemote: []
}>()
const options: Array<{ value: MipEvaluation; short: string; label: string }> = [
  { value: 'C', short: 'C', label: 'Cumple' },
  { value: 'CP', short: 'CP', label: 'Cumple parcialmente' },
  { value: 'NC', short: 'NC', label: 'No cumple' },
  { value: 'NA', short: 'NA', label: 'No aplica' },
]
const draftEvaluation = ref<MipEvaluation | null>(props.criterion.evaluacion)
const draftObservation = ref(props.draftText ?? props.criterion.observacion ?? '')
const detailsOpen = ref(Boolean(props.draftText !== undefined || props.draftFiles?.length || props.draftPaths))
const detailsId = computed(() => `criterion-details-${props.criterion.id}`)
const photos = ref<File[]>(props.draftFiles ?? [])
const pendingSave = ref(false)
const saveFailed = ref(false)
const busy = computed(() => props.syncing || pendingSave.value)
const locked = computed(() => !props.editable || busy.value || props.mutation?.status === 'CONFLICT')
const retainedEvidenceStoragePaths = ref([...(props.draftPaths ?? props.criterion.evidenciasStoragePaths)])
const evidenceCount = computed(() => retainedEvidenceStoragePaths.value.length + (props.criterion.evidenciasLocalIds?.length ?? 0) + photos.value.length)
const observationMissing = computed(() => evidenceCount.value > 0 && !draftObservation.value.trim())
const pathsChanged = computed(() => retainedEvidenceStoragePaths.value.length !== props.criterion.evidenciasStoragePaths.length
  || retainedEvidenceStoragePaths.value.some(path => !props.criterion.evidenciasStoragePaths.includes(path)))
const detailsChanged = computed(() => pathsChanged.value || photos.value.length > 0
  || draftObservation.value.trim() !== (props.criterion.observacion ?? ''))

watch(() => props.criterion, (criterion, previous) => {
  draftEvaluation.value = criterion.evaluacion
  if (criterion.id !== previous.id || draftObservation.value === (previous.observacion ?? '') || draftObservation.value === (criterion.observacion ?? '')) {
    draftObservation.value = props.draftText ?? criterion.observacion ?? ''
  }
  retainedEvidenceStoragePaths.value = [...(props.draftPaths ?? criterion.evidenciasStoragePaths)]
  if (criterion.id !== previous.id || (pendingSave.value && criterion.evidenciasLocalIds?.some(id => !previous.evidenciasLocalIds?.includes(id)))) photos.value = []
})

function save(collapse = false): void {
  if (locked.value || observationMissing.value) return
  saveFailed.value = false
  const files = [...photos.value]
  pendingSave.value = true
  emit('save', draftEvaluation.value, draftObservation.value, files, [...retainedEvidenceStoragePaths.value], async saved => {
    pendingSave.value = false
    saveFailed.value = !saved
    if (!saved || !collapse) return
    detailsOpen.value = false
    await nextTick()
    document.getElementById(`${detailsId.value}-toggle`)?.focus({ preventScroll: true })
  })
}

watch(() => props.draftText, (text, previous) => {
  if (text !== undefined && (!draftEvaluation.value || draftObservation.value === (previous ?? props.criterion.observacion ?? ''))) {
    draftObservation.value = text
  }
})

function choose(value: MipEvaluation): void {
  if (locked.value || value === draftEvaluation.value) return
  draftEvaluation.value = value
  if (value === 'CP' || value === 'NC' || detailsChanged.value || observationMissing.value) detailsOpen.value = true
  recordDraft()
  if (!detailsChanged.value && !observationMissing.value) save()
}

function updateObservation(value: string): void {
  draftObservation.value = value
  recordDraft()
}

function recordDraft(): void {
  saveFailed.value = false
  emit('draft', draftEvaluation.value, draftObservation.value, photos.value, pathsChanged.value ? retainedEvidenceStoragePaths.value : undefined)
}

function updatePhotos(value: File[]): void {
  photos.value = value
  recordDraft()
}

watch(() => props.draftFiles, files => { photos.value = files ?? [] })
watch(() => props.draftPaths, paths => {
  retainedEvidenceStoragePaths.value = [...(paths ?? props.criterion.evidenciasStoragePaths)]
})
const gallery = useTechnicianEvidenceGallery(() => props.serviceId ?? '', () => props.actorId)
const { open, index: photoIndex, state, url, photos: galleryPhotos } = gallery
function showStoredPhoto(index: number, local = false): void {
  const references: EvidenceReference[] = props.criterion.evidenciasStoragePaths.map((_, position) => ({
    kind: 'CRITERION', recordId: props.criterion.id, index: position, label: props.criterion.nombre, date: '',
  }))
  references.push(...(props.criterion.evidenciasLocalIds ?? []).map(id => ({ kind: 'CRITERION' as const, recordId: 'local:' + id, index: 0, label: props.criterion.nombre, date: '' })))
  gallery.show(references, local ? props.criterion.evidenciasStoragePaths.length + index : props.criterion.evidenciasStoragePaths.indexOf(retainedEvidenceStoragePaths.value[index]!))
}

function removeStoredPhoto(index: number): void {
  if (locked.value || props.protectedPaths?.includes(retainedEvidenceStoragePaths.value[index]!)) return
  retainedEvidenceStoragePaths.value = retainedEvidenceStoragePaths.value.filter((_, current) => current !== index)
  recordDraft()
}
</script>

<template>
  <article class="criterion-card" :class="{ 'criterion-card--invalid': validationError }">
    <header><h3>{{ criterion.nombre }}</h3><StatusBadge v-if="mutation?.status === 'CONFLICT'" tone="warning">Conflicto</StatusBadge><StatusBadge v-else-if="mutation" tone="warning">{{ mutation.status === 'SENDING' ? 'Sincronizando' : 'Guardado local' }}</StatusBadge><span v-else-if="criterion.evaluacion" class="criterion-saved" role="status" aria-label="Guardado"><Check :size="19" aria-hidden="true" /></span><StatusBadge v-else tone="neutral">Pendiente</StatusBadge></header>
    <div class="criterion-options" role="group" :aria-label="`Evaluación de ${criterion.nombre}`">
      <button v-for="option in options" :key="option.value" type="button" :aria-label="option.label" :title="option.label" :aria-pressed="draftEvaluation === option.value" :disabled="!editable || busy || mutation?.status === 'CONFLICT'" @click="choose(option.value)"><strong>{{ option.short }}</strong></button>
    </div>
    <p v-if="(draftEvaluation === 'CP' || draftEvaluation === 'NC') && !draftObservation.trim() && !evidenceCount" class="criterion-hint">Se recomienda agregar una observación o foto (opcional).</p>
    <p v-if="validationError" class="criterion-validation" role="alert">{{ validationError }}</p>
    <BaseButton :id="`${detailsId}-toggle`" class="criterion-details-toggle" size="compact" variant="ghost"
      :aria-expanded="detailsOpen" :aria-controls="detailsId" :disabled="pendingSave" @click="detailsOpen = !detailsOpen">
      Fotos y observación <ChevronDown :size="16" aria-hidden="true" :class="{ 'criterion-details-chevron--open': detailsOpen }" />
    </BaseButton>
    <div v-show="detailsOpen" :id="detailsId" class="criterion-details">
      <template v-if="detailsOpen">
        <BaseTextarea :model-value="draftObservation" :name="`criterion-observation-${criterion.id}`" label="Observación"
          :required="evidenceCount > 0" :error="editable && observationMissing ? 'Escribe una observación para guardar las fotos.' : undefined"
          :rows="2" maxlength="2000" :disabled="locked" @update:model-value="updateObservation">
          <template #label><span class="criterion-field-label"><MessageSquareText :size="17" aria-hidden="true" />Observación<Check v-if="draftObservation.trim()" class="criterion-observation-check" :size="17" aria-hidden="true" /></span></template>
        </BaseTextarea>
        <TechnicianEvidencePicker :model-value="photos" :name="`criterion-evidence-${criterion.id}`" label="Fotos del criterio"
          :max="Math.max(0, 5 - retainedEvidenceStoragePaths.length - (criterion.evidenciasLocalIds?.length ?? 0))"
          :disabled="locked" :show-selection-count="false" @update:model-value="updatePhotos">
          <template #label><span class="criterion-field-label"><Camera :size="17" aria-hidden="true" />Fotos del criterio <span class="criterion-photo-count">{{ evidenceCount }}/5</span></span></template>
        </TechnicianEvidencePicker>
        <ul v-if="retainedEvidenceStoragePaths.length" class="criterion-stored-photos">
          <li v-for="(_, index) in retainedEvidenceStoragePaths" :key="retainedEvidenceStoragePaths[index]"><BaseButton size="compact" variant="ghost" @click="showStoredPhoto(index)">Ver foto {{ index + 1 }}</BaseButton><BaseIconButton label="Quitar foto guardada" size="small" :disabled="locked || protectedPaths?.includes(retainedEvidenceStoragePaths[index]!)" @click="removeStoredPhoto(index)"><X :size="17" /></BaseIconButton></li>
        </ul>
        <div v-if="criterion.evidenciasLocalIds?.length" class="criterion-tools"><BaseButton v-for="(id, position) in criterion.evidenciasLocalIds" :key="id" size="compact" variant="ghost" @click="showStoredPhoto(position, true)">Ver foto local {{ position + 1 }}</BaseButton></div>
        <p v-if="saveFailed && mutation?.status !== 'CONFLICT'" class="criterion-validation" role="alert">No se pudieron guardar los cambios. Inténtalo de nuevo.</p>
        <BaseButton v-if="editable && (detailsChanged || draftEvaluation !== criterion.evaluacion || pendingSave || saveFailed)"
          class="criterion-details-save" :loading="pendingSave" :disabled="locked || observationMissing" @click="save(true)">Guardar</BaseButton>
      </template>
    </div>
    <slot />
    <EvidenceLightbox :open="open" :index="photoIndex" :total="galleryPhotos.length" :state="state" :url="url" :title="criterion.nombre" caption="Evidencia del criterio" @close="gallery.close" @select="gallery.select" @retry="gallery.retry" @image-error="gallery.imageFailed" />
    <div v-if="mutation?.status === 'CONFLICT'" class="criterion-conflict">
      <p>{{ mutation.error ?? 'La respuesta cambió. Elige cuál versión conservar.' }}</p>
      <div v-if="mutation.conflict" class="criterion-actions"><BaseButton variant="secondary" :disabled="syncing" @click="emit('useRemote')">Usar respuesta sincronizada</BaseButton><BaseButton :loading="syncing" @click="emit('retry')">Reintentar mi respuesta</BaseButton></div>
    </div>
  </article>
</template>

<style scoped>
 .criterion-card--invalid { border-color:var(--danger); }
.criterion-validation { margin:0; color:var(--danger); font-size:0.78rem; }
.criterion-hint { margin:0; font-size:0.77rem; color:var(--text-secondary); }
.criterion-card { display:grid; gap:0.65rem; border:1px solid var(--border); border-radius:var(--radius); padding:0.7rem; }
header { display:flex; align-items:flex-start; justify-content:space-between; gap:0.75rem; }
h3, p { margin:0; }
h3 { font-size:0.95rem; overflow-wrap:anywhere; }
.criterion-options { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:0.4rem; }
.criterion-options button { display:grid; min-height:44px; min-width:0; place-content:center; border:1px solid var(--border-strong); border-radius:var(--radius-sm); background:var(--surface); color:var(--text); cursor:pointer; }
.criterion-options button[aria-pressed='true'] { border-color:var(--accent); background:var(--accent-subtle); }
.criterion-options button:disabled { cursor:not-allowed; opacity:0.65; }
.criterion-saved { display:grid; width:28px; height:28px; place-items:center; color:var(--success); }
.criterion-tools { display:flex; flex-wrap:wrap; gap:0.35rem; }
.criterion-details-toggle.base-button { justify-content:space-between; text-align:left; }
.criterion-details-chevron--open { transform:rotate(180deg); }
.criterion-details { display:grid; min-width:0; gap:0.8rem; }
.criterion-field-label { display:inline-flex; align-items:center; gap:0.4rem; }
.criterion-observation-check { color:var(--success); }
.criterion-photo-count { color:var(--text-secondary); font-variant-numeric:tabular-nums; }
.criterion-details-save { justify-self:end; }
.criterion-stored-photos { display:grid; gap:0.35rem; margin:0; padding:0; list-style:none; }
.criterion-stored-photos li { display:flex; min-height:44px; align-items:center; justify-content:space-between; gap:0.5rem; border-radius:var(--radius-sm); background:var(--surface-raised); padding:0.25rem 0.35rem 0.25rem 0.65rem; font-size:0.8125rem; }
.criterion-conflict { display:grid; gap:0.65rem; border-radius:var(--radius); background:var(--warning-subtle); padding:0.75rem; color:var(--warning); }
.criterion-actions { display:flex; flex-wrap:wrap; gap:0.55rem; }
@media (max-width:520px) {
  .criterion-actions { display:grid; grid-template-columns:1fr; }
  .criterion-details-save { justify-self:stretch; }
}
</style>
