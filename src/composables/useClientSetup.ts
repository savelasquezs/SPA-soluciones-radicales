import { computed, ref, watch, type Ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { loadClientSetup, saveClientSetup, type ClientSetupCheckpoint } from '@/services/draftService'
import { useAuthStore } from '@/stores/auth'
import { useNotificationsStore } from '@/stores/notifications'

export function clientSetupLocation(id: string, next: ClientSetupCheckpoint) {
  const query = {
    configurar: next.step,
    vehiculos: next.step === 'sede' && next.manejaVehiculos ? '1' : undefined,
  }
  return next.siteId
    ? { name: 'site-detail', params: { id, siteId: next.siteId }, query }
    : { name: 'client-detail', params: { id }, query }
}

export function useClientSetup(clientId: Readonly<Ref<string>>) {
  const route = useRoute()
  const router = useRouter()
  const auth = useAuthStore()
  const notifications = useNotificationsStore()
  const checkpoint = ref<ClientSetupCheckpoint | null>(null)
  const step = computed(() => route.query.configurar)
  const busy = ref(false)

  watch([clientId, () => auth.profile?.id], async ([id, actorId], _, onCleanup) => {
    let stale = false
    onCleanup(() => { stale = true })
    checkpoint.value = null
    if (!id || !actorId) return
    const saved = await loadClientSetup(actorId, id).catch(() => null)
    if (!stale) checkpoint.value = saved
  }, { immediate: true })

  const clientLocation = () => ({ name: 'client-detail', params: { id: clientId.value } })

  async function go(next: ClientSetupCheckpoint): Promise<void> {
    if (busy.value) return
    busy.value = true
    try {
      await remember(next)
      const target = clientSetupLocation(clientId.value, next)
      if (route.query.configurar) await router.replace(target)
      else await router.push(target)
    } finally { busy.value = false }
  }

  async function pause(current: ClientSetupCheckpoint): Promise<void> {
    if (busy.value) return
    busy.value = true
    try {
      await remember(current)
      await router.replace(clientLocation())
    } finally { busy.value = false }
  }

  async function finish(siteId?: string, history = false): Promise<void> {
    if (busy.value) return
    busy.value = true
    try {
      await remember(null)
      const query = history ? { tab: 'history' } : {}
      await router.replace(siteId
        ? { name: 'site-detail', params: { id: clientId.value, siteId }, query }
        : { ...clientLocation(), query })
    } finally { busy.value = false }
  }

  async function remember(next: ClientSetupCheckpoint | null): Promise<void> {
    checkpoint.value = next
    const actorId = auth.profile?.id
    if (!actorId) return
    try { await saveClientSetup(actorId, clientId.value, next) }
    catch { notifications.show('No se pudo guardar el avance de la guía en este navegador.', 'warning') }
  }

  return { checkpoint, step, busy, go, pause, finish }
}
