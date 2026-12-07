<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Camera } from 'lucide-vue-next'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseDialog from '@/components/base/BaseDialog.vue'
import EvidenceLightbox from '@/components/base/EvidenceLightbox.vue'
import { useTechnicianEvidenceGallery } from '@/composables/useTechnicianEvidenceGallery'
import { formatTechnicianDateTime } from '@/helpers/technicianServices'
import type { EvidenceReference } from '@/types/siteInsights'
import type { FindingReview, TechnicianFinding, TechnicianFindingCreateMutation, TechnicianFindingStatusInput, TechnicianFindingStatusMutation } from '@/types/technicianServices'

const props = defineProps<{
  actorId?: string
  finding: TechnicianFinding
  currentServiceId: string
  mutation?: TechnicianFindingCreateMutation | TechnicianFindingStatusMutation | null
  editable: boolean
  saving: boolean
  focusPending?: boolean
}>()
const emit = defineEmits<{
  status: [input: TechnicianFindingStatusInput, files: File[], done: (saved: boolean, error?: string) => void]
  useRemote: []
  retry: []
}>()

const dialogOpen = ref(Boolean(props.focusPending))
const confirming = ref(false)
const viewerOpen = ref(false)
const submitting = ref(false)
const saveError = ref('')
const gallery = useTechnicianEvidenceGallery(() => props.currentServiceId, () => props.actorId)
const { open, index, state, url, photos } = gallery
const conflict = computed(() => props.mutation?.status === 'CONFLICT')
const canReview = computed(() => props.editable && !conflict.value
  && props.finding.servicioAperturaId !== props.currentServiceId && props.finding.estado !== 'CERRADO')
const previousPhotos = computed<EvidenceReference[]>(() => {
  const label = 'Fotos del hallazgo anterior'
  const date = props.finding.fechaApertura
  return [
    ...props.finding.evidenciasAperturaStoragePaths.map((_, position): EvidenceReference => ({
      kind: 'OPENING', recordId: props.finding.id, index: position, label, date,
    })),
    ...(props.finding.evidenciasAperturaLocalIds ?? []).map((id): EvidenceReference => ({
      kind: 'OPENING', recordId: `local:${id}`, index: 0, label, date,
    })),
  ]
})
const reviewLabel = computed(() => {
  const result = props.finding.resultadoSeguimiento
  return result === 'SIN_CAMBIOS' ? 'Sigue igual' : result === 'EN_PROCESO' ? 'En proceso' : ''
})

watch(() => props.focusPending, focus => { if (focus) dialogOpen.value = true })
watch(dialogOpen, open => {
  if (open) gallery.show(previousPhotos.value)
  else {
    confirming.value = false
    viewerOpen.value = false
    saveError.value = ''
    gallery.close()
  }
}, { immediate: true })

function submit(estado: FindingReview): void {
  if (!canReview.value || props.saving || submitting.value) return
  saveError.value = ''
  const confirmResolved = estado === 'CERRADO'
  if (confirmResolved && !confirming.value) {
    confirming.value = true
    return
  }
  submitting.value = true
  emit('status', { estado, observacionCierre: props.finding.observacionSeguimiento ?? '',
    ...(confirmResolved ? { confirmResolved } : {}) }, [], (saved, error) => {
    submitting.value = false
    if (saved) dialogOpen.value = false
    else {
      confirming.value = false
      saveError.value = error ?? ''
    }
  })
}
</script>

<template>
  <div class="previous-finding">
    <BaseButton size="compact" variant="ghost" aria-haspopup="dialog" :title="finding.descripcion" @click="dialogOpen = true">
      {{ conflict ? 'Revisar cambio pendiente' : 'Ver hallazgo anterior' }}
    </BaseButton>
    <small v-if="reviewLabel && !conflict">{{ reviewLabel }}</small>
    <BaseDialog v-model="dialogOpen" :title="confirming ? '¿Marcar como resuelto?' : 'Hallazgo anterior'" :close-on-escape="!submitting">
      <template v-if="confirming">
        <p>Se guardará la resolución y el hallazgo saldrá del recorrido.</p>
        <div class="previous-finding__actions">
          <BaseButton variant="secondary" :disabled="submitting" @click="confirming = false">Volver</BaseButton>
          <BaseButton :loading="saving || submitting" @click="submit('CERRADO')">Confirmar resolución</BaseButton>
        </div>
      </template>
      <template v-else>
        <p class="previous-finding__description">{{ finding.descripcion }}</p>
        <p class="previous-finding__date">{{ formatTechnicianDateTime(finding.fechaApertura) }}</p>
        <img v-if="url && state === 'AVAILABLE'" class="previous-finding__photo" :src="url" alt="Foto del hallazgo anterior" referrerpolicy="no-referrer" @error="gallery.imageFailed" />
        <BaseButton v-if="previousPhotos.length" size="compact" variant="secondary" @click="viewerOpen = true">
          <Camera :size="16" aria-hidden="true" />Ver fotos ({{ previousPhotos.length }})
        </BaseButton>
        <p v-else class="previous-finding__date">Sin fotos disponibles</p>
        <p v-if="saveError && !conflict" role="alert" class="previous-finding__conflict">{{ saveError }}</p>

        <div v-if="conflict" role="alert" class="previous-finding__conflict">
          <p>{{ mutation?.error ?? 'El cambio requiere revisión.' }}</p>
          <div class="previous-finding__actions">
            <BaseButton size="compact" variant="secondary" :disabled="saving" @click="emit('useRemote')">Usar versión sincronizada</BaseButton>
            <BaseButton size="compact" :loading="saving" @click="emit('retry')">Reintentar</BaseButton>
          </div>
        </div>
        <div v-else-if="canReview" class="previous-finding__actions" role="group" aria-label="Resultado de la revisión">
          <BaseButton variant="secondary" :disabled="saving || submitting" @click="submit('SIN_CAMBIOS')">Sigue igual</BaseButton>
          <BaseButton variant="secondary" :disabled="saving || submitting" @click="submit('EN_PROCESO')">En proceso</BaseButton>
          <BaseButton :disabled="saving || submitting" @click="submit('CERRADO')">Resuelto</BaseButton>
        </div>
      </template>
    </BaseDialog>
    <EvidenceLightbox :open="viewerOpen && open" :index="index" :total="photos.length" :state="state" :url="url"
      title="Fotos del hallazgo anterior" caption="" @close="viewerOpen = false" @select="gallery.select"
      @retry="gallery.retry" @image-error="gallery.imageFailed" />
  </div>
</template>

<style scoped>
.previous-finding { display:flex; align-items:center; gap:.35rem; flex-wrap:wrap; }
.previous-finding small, .previous-finding__date { color:var(--text-secondary); font-size:.8rem; }
.previous-finding p { margin:0 0 .6rem; }
.previous-finding__description { white-space:pre-wrap; overflow-wrap:anywhere; }
.previous-finding__photo { display:block; width:100%; max-height:30dvh; object-fit:contain; margin-bottom:.6rem; border-radius:var(--radius); }
.previous-finding__actions { display:flex; flex-wrap:wrap; gap:.5rem; margin-top:1rem; }
.previous-finding__conflict { margin-top:1rem; color:var(--warning); }
</style>
