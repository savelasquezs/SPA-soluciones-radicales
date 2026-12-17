<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import BaseButton from '@/components/base/BaseButton.vue'
import StatusPanel from '@/components/base/StatusPanel.vue'
import { fetchContextServices } from '@/services/adminServicesService'

const props = defineProps<{ clientId: string; siteId?: string; busy: boolean }>()
const emit = defineEmits<{ pause: []; finish: [history: boolean] }>()
const router = useRouter()
const attempt = ref(0)
const state = ref<'loading' | 'ready' | 'existing' | 'error'>('loading')

watch(() => [props.clientId, props.siteId, attempt.value], async (_, __, onCleanup) => {
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  state.value = 'loading'
  try {
    const result = await fetchContextServices({
      ...(props.siteId ? { siteId: props.siteId } : { clientId: props.clientId }),
      from: '', to: '', tab: 'agenda', estado: '', tipo: 'PRINCIPAL', tecnicoId: '', query: '', page: 1, pageSize: 1,
    }, controller.signal)
    if (!controller.signal.aborted) state.value = result.total ? 'existing' : 'ready'
  } catch {
    if (!controller.signal.aborted) state.value = 'error'
  }
}, { immediate: true })

function schedule(): void {
  void router.push({
    name: 'admin-service-new',
    query: { primeraVisita: '1', clientId: props.clientId, sedeId: props.siteId },
  })
}
</script>

<template>
  <StatusPanel v-if="state === 'loading'" compact busy title="Consultando servicios" />
  <StatusPanel v-else compact :title="state === 'existing' ? 'Ya hay un servicio registrado' : 'Primer servicio'"
    :tone="state === 'error' ? 'danger' : 'neutral'"
    :message="state === 'error' ? 'No pudimos consultar los servicios.' : undefined">
    <div class="first-service-actions">
      <BaseButton v-if="state === 'ready'" size="compact" :disabled="busy" @click="schedule">Programar primer servicio</BaseButton>
      <BaseButton v-else-if="state === 'existing'" size="compact" :disabled="busy" @click="emit('finish', true)">Ver historial de servicios</BaseButton>
      <BaseButton v-else size="compact" :disabled="busy" @click="attempt++">Reintentar</BaseButton>
      <BaseButton size="compact" variant="secondary" :disabled="busy" @click="emit('pause')">Salir</BaseButton>
      <BaseButton v-if="state !== 'existing'" size="compact" variant="ghost" :disabled="busy" @click="emit('finish', false)">Finalizar sin agendar</BaseButton>
    </div>
  </StatusPanel>
</template>

<style scoped>
.first-service-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 0.5rem; }
</style>
