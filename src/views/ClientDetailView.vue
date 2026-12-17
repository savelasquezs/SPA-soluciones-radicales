<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Ellipsis, Mail, Map, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-vue-next'

import BaseButton from '@/components/base/BaseButton.vue'
import BaseDialog from '@/components/base/BaseDialog.vue'
import ConfirmDialog from '@/components/base/ConfirmDialog.vue'
import EmptyState from '@/components/base/EmptyState.vue'
import ErrorState from '@/components/base/ErrorState.vue'
import LoadingSkeleton from '@/components/base/LoadingSkeleton.vue'
import StatusBadge from '@/components/base/StatusBadge.vue'
import WhatsAppPhoneLink from '@/components/base/WhatsAppPhoneLink.vue'
import { useClientSetup } from '@/composables/useClientSetup'
import { useFileSaveProgress } from '@/composables/useFileSaveProgress'
import ClientForm from '@/components/domain/clients/ClientForm.vue'
import FirstServicePrompt from '@/components/domain/clients/FirstServicePrompt.vue'
import ContextualServiceHistory from '@/components/domain/services/ContextualServiceHistory.vue'
import SiteForm from '@/components/domain/clients/SiteForm.vue'
import { ApiClientError } from '@/services/apiService'
import { listAreaTemplates } from '@/services/areaTemplatesService'
import { getClient, getSite } from '@/services/clientsService'
import { deleteMasterFile, getMasterFileUrl, uploadMasterFile } from '@/services/filesService'
import { useClientsStore } from '@/stores/clients'
import { useNotificationsStore } from '@/stores/notifications'
import type { AreaTemplateRecord, ClientInput, ClientRecord, SiteInput, SiteRecord } from '@/types/domain'

const route = useRoute()
const router = useRouter()
const store = useClientsStore()
const notifications = useNotificationsStore()
const {
  phaseLabel: savePhaseLabel,
  onUploadPhase,
  markSaving,
  reset: resetSaveProgress,
} = useFileSaveProgress()
const clientId = computed(() => String(route.params.id))
const client = computed(() => store.clientsById[clientId.value] ?? null)
const sites = computed(() => store.sitesForClient(clientId.value))
const setup = useClientSetup(clientId)
const { checkpoint, busy: setupBusy } = setup
const guidedSite = computed(() => client.value?.activo && client.value.tipoCliente === 'NEGOCIO' && setup.step.value === 'sede')
const guidedService = computed(() => client.value?.activo && client.value.tipoCliente === 'RESIDENCIAL' && setup.step.value === 'servicio')
const canResume = computed(() => {
  const saved = checkpoint.value
  if (!saved || !client.value?.activo) return false
  if (client.value.tipoCliente === 'RESIDENCIAL') return saved.step === 'servicio' && !saved.siteId
  return saved.siteId ? sites.value.some(site => site.id === saved.siteId && site.activo) : saved.step === 'sede'
})
const loading = ref(true)
const loadError = ref<string | null>(null)
const tab = ref<'sites' | 'history'>(route.query.tab === 'history' ? 'history' : 'sites')
const clientFormOpen = ref(false)
const siteFormOpen = ref(false)
const siteFormMode = ref<'create' | 'edit'>('create')
const editingSiteId = ref<string | null>(null)
const saving = ref(false)
const deleteSiteTarget = ref<SiteRecord | null>(null)
const dependencySiteTarget = ref<SiteRecord | null>(null)
const deleteClientTarget = ref(false)
const dependencyClientTarget = ref(false)
const clientForm = ref<ClientInput>(blankClient())
const siteForm = ref<SiteInput>(blankSite())
const sitePlanFile = ref<File | null>(null)
const siteTemplates = ref<AreaTemplateRecord[]>([])
const siteTemplatesLoading = ref(false)
let templateRequest = 0
let loadRequest = 0
let pendingPlanPath: string | null = null

watch(clientId, () => void load(), { immediate: true })
watch(() => route.query.tab, value => {
  tab.value = value === 'history' || client.value?.tipoCliente === 'RESIDENCIAL' ? 'history' : 'sites'
})
watch([guidedSite, loading], ([guided, pending]) => {
  if (!guided || pending || loadError.value) return
  if (sites.value.length) void reconcileFirstSite(sites.value)
  else prepareSiteCreate(route.query.vehiculos === '1')
})

async function load(): Promise<void> {
  const request = ++loadRequest
  loading.value = true
  loadError.value = null
  try {
    const loaded = await store.ensureClient(clientId.value)
    if (request !== loadRequest) return
    await (loaded.tipoCliente === 'NEGOCIO' ? store.loadSites(loaded.id, guidedSite.value) : Promise.resolve())
    if (request === loadRequest) tab.value = loaded.tipoCliente === 'RESIDENCIAL' || route.query.tab === 'history' ? 'history' : 'sites'
  } catch (error) {
    if (request === loadRequest) loadError.value = message(error, 'No fue posible cargar el Cliente')
  } finally {
    if (request === loadRequest) loading.value = false
  }
}

function changeTab(next: 'sites' | 'history'): void {
  tab.value = next
  void router.replace({ query:{ ...route.query,tab:next === 'history' ? 'history' : undefined } })
}

function openClientEdit(): void {
  if (!client.value) return
  clientForm.value = toClientInput(client.value)
  clientFormOpen.value = true
}

function prepareSiteCreate(manejaVehiculos = false): void {
  void loadSiteTemplates()
  siteFormMode.value = 'create'
  editingSiteId.value = null
  siteForm.value = { ...blankSite(), manejaVehiculos }
  sitePlanFile.value = null
  pendingPlanPath = null
}

function openSiteCreate(): void {
  prepareSiteCreate()
  siteFormOpen.value = true
}

async function reconcileFirstSite(currentSites: SiteRecord[]): Promise<boolean> {
  if (!currentSites.length) return false
  if (currentSites.length === 1 && currentSites[0]?.activo) {
    await setup.go({ step: 'areas', siteId: currentSites[0].id })
  } else {
    notifications.show('El cliente ya tiene sedes. Puedes gestionarlas desde su ficha.', 'info')
    await setup.finish()
  }
  return true
}

async function loadSiteTemplates(): Promise<void> {
  const request = ++templateRequest
  siteTemplatesLoading.value = true
  siteTemplates.value = []
  try {
    const data = await listAreaTemplates(clientId.value, true)
    if (request === templateRequest) siteTemplates.value = data
  } catch (error) {
    if (request === templateRequest) notifications.show(message(error, 'No se pudieron cargar las plantillas de áreas.'), 'error')
  } finally {
    if (request === templateRequest) siteTemplatesLoading.value = false
  }
}

function openSiteEdit(site: SiteRecord): void {
  siteFormMode.value = 'edit'
  editingSiteId.value = site.id
  siteForm.value = toSiteInput(site)
  sitePlanFile.value = null
  siteFormOpen.value = true
}

async function saveClient(): Promise<void> {
  const current = client.value
  if (!current || saving.value) return
  saving.value = true
  resetSaveProgress()
  try {
    markSaving()
    await store.updateClient(current.id, { ...clientForm.value })
    clientFormOpen.value = false
    notifications.show('Cliente actualizado correctamente.', 'success')
  } catch (error) {
    if (error instanceof ApiClientError && error.code === 'VERSION_CONFLICT') store.upsertClient(await getClient(current.id))
    notifications.show(message(error, 'No fue posible actualizar el Cliente'), 'error')
  } finally {
    saving.value = false
    resetSaveProgress()
  }
}

async function saveSite(): Promise<void> {
  if (saving.value) return
  saving.value = true
  resetSaveProgress()
  const previous = editingSiteId.value ? store.sitesById[editingSiteId.value] ?? null : null
  const firstSiteOnly = guidedSite.value === true
  const id = clientId.value
  let uploadedPath: string | null = null
  let saved: SiteRecord | null = null
  let submitted = false
  try {
    let input = { ...siteForm.value }
    if (sitePlanFile.value) {
      uploadedPath = pendingPlanPath ?? await uploadMasterFile('SITE_PLAN', sitePlanFile.value, onUploadPhase)
      input = { ...input, planoStoragePath: uploadedPath }
    }
    markSaving()
    submitted = true
    saved = siteFormMode.value === 'create'
      ? await store.createSite(id, input, firstSiteOnly)
      : await store.updateSite(editingSiteId.value!, input)
    siteFormOpen.value = false
    sitePlanFile.value = null
    pendingPlanPath = null
    if (previous?.planoStoragePath && previous.planoStoragePath !== saved.planoStoragePath) {
      void deleteMasterFile(previous.planoStoragePath).catch(() =>
        notifications.show('La Sede se guardó, pero no fue posible limpiar el plano anterior.', 'warning'))
    }
    notifications.show(siteFormMode.value === 'create' ? 'Sede creada correctamente.' : 'Sede actualizada correctamente.', 'success')
  } catch (error) {
    const uncertain = submitted && (!(error instanceof ApiClientError) || error.status === 0 || error.status >= 500)
    if (firstSiteOnly && (uncertain || error instanceof ApiClientError && error.code === 'FIRST_SITE_ALREADY_EXISTS')) {
      const currentSites = await store.loadSites(id, true).catch(() => [])
      if (uploadedPath && currentSites.length && !currentSites.some(site => site.planoStoragePath === uploadedPath)) {
        await deleteMasterFile(uploadedPath).catch(() => undefined)
      }
      if (route.name === 'client-detail' && id === clientId.value && guidedSite.value && await reconcileFirstSite(currentSites)) return
      pendingPlanPath = uploadedPath
    } else if (uploadedPath && uploadedPath !== pendingPlanPath) {
      await deleteMasterFile(uploadedPath).catch(() => undefined)
    }
    if (error instanceof ApiClientError && error.code === 'VERSION_CONFLICT' && editingSiteId.value) {
      store.upsertSite(await getSite(editingSiteId.value))
    }
    notifications.show(message(error, 'No fue posible guardar la Sede'), 'error')
  } finally {
    saving.value = false
    resetSaveProgress()
  }
  if (firstSiteOnly && saved && route.name === 'client-detail' && id === clientId.value && guidedSite.value) {
    await setup.go({ step: 'areas', siteId: saved.id })
  }
}

async function removeSite(): Promise<void> {
  const site = deleteSiteTarget.value
  if (!site) return
  saving.value = true
  try {
    await store.removeSite(site)
    deleteSiteTarget.value = null
    notifications.show('Sede eliminada correctamente.', 'success')
  } catch (error) {
    deleteSiteTarget.value = null
    if (error instanceof ApiClientError && error.code === 'DEPENDENCIES') dependencySiteTarget.value = site
    else notifications.show(message(error, 'No fue posible eliminar la Sede'), 'error')
  } finally {
    saving.value = false
  }
}

async function setSiteActive(site: SiteRecord, active: boolean): Promise<void> {
  saving.value = true
  try {
    await store.updateSite(site.id, { ...toSiteInput(site), activo: active })
    dependencySiteTarget.value = null
    notifications.show(active ? 'Sede reactivada.' : 'Sede desactivada sin borrar su historial.', 'success')
  } catch (error) {
    notifications.show(message(error, 'No fue posible actualizar la Sede'), 'error')
  } finally {
    saving.value = false
  }
}

async function removeClient(): Promise<void> {
  const current = client.value
  if (!current || saving.value) return
  saving.value = true
  try {
    await store.removeClient(current.id, current.version)
    deleteClientTarget.value = false
    notifications.show('Cliente eliminado correctamente.', 'success')
    await router.push('/clientes')
  } catch (error) {
    deleteClientTarget.value = false
    if (error instanceof ApiClientError && error.code === 'DEPENDENCIES') dependencyClientTarget.value = true
    else notifications.show(message(error, 'No fue posible eliminar el Cliente'), 'error')
  } finally {
    saving.value = false
  }
}

async function setClientActive(active: boolean): Promise<void> {
  const current = client.value
  if (!current || saving.value) return
  saving.value = true
  try {
    await store.updateClient(current.id, { ...toClientInput(current), activo: active })
    dependencyClientTarget.value = false
    notifications.show(active ? 'Cliente reactivado correctamente.' : 'Cliente desactivado sin borrar su historial.', 'success')
  } catch (error) {
    notifications.show(message(error, 'No fue posible actualizar el Cliente'), 'error')
  } finally {
    saving.value = false
  }
}

function selectSiteFile(kind: 'plan', file: File | null): void {
  if (kind === 'plan') {
    sitePlanFile.value = file
    pendingPlanPath = null
  }
}

async function openPrivateFile(storagePath: string): Promise<void> {
  const popup = window.open('', '_blank')
  try {
    const url = await getMasterFileUrl(storagePath)
    if (popup) popup.location.href = url
    else window.location.href = url
  } catch (error) {
    popup?.close()
    notifications.show(message(error, 'No fue posible abrir el archivo privado'), 'error')
  }
}

function openPlan(storagePath: string | null): void {
  if (storagePath) void openPrivateFile(storagePath)
}

function blankClient(): ClientInput {
  return { tipoCliente: 'NEGOCIO', nombre: '', nit: null, correos: [], activo: true, vigenciaCertificadoMeses: 12, residenciaDireccion: null, residenciaCelular: null, residenciaValorServicio: null }
}

function blankSite(): SiteInput {
  return { nombre: '', direccion: '', correos: [], heredaCorreosCliente: true, contactoPrincipalNombre: '', contactoPrincipalCorreo: null, contactoPrincipalCelular: '', valorServicio: 0, periodicidadMeses: 1, manejaRefuerzo: false, planoStoragePath: null, manejaVehiculos: false, generaCertificadoVehiculo: false, vigenciaCertificadoVehiculoMeses: null, duracionServicioMinutos: 120, activo: true }
}

function toClientInput(record: ClientRecord): ClientInput {
  return { tipoCliente: record.tipoCliente, nombre: record.nombre, nit: record.nit, correos: [...record.correos], activo: record.activo, vigenciaCertificadoMeses: record.vigenciaCertificadoMeses, residenciaDireccion: record.residenciaDireccion, residenciaCelular: record.residenciaCelular, residenciaValorServicio: record.residenciaValorServicio, version: record.version }
}

function toSiteInput(site: SiteRecord): SiteInput {
  return { nombre: site.nombre, direccion: site.direccion, correos: [...site.correos], heredaCorreosCliente: site.heredaCorreosCliente, contactoPrincipalNombre: site.contactoPrincipalNombre, contactoPrincipalCorreo: site.contactoPrincipalCorreo, contactoPrincipalCelular: site.contactoPrincipalCelular, valorServicio: site.valorServicio, periodicidadMeses: site.periodicidadMeses, manejaRefuerzo: site.manejaRefuerzo, planoStoragePath: site.planoStoragePath, manejaVehiculos: site.manejaVehiculos, generaCertificadoVehiculo: site.generaCertificadoVehiculo, vigenciaCertificadoVehiculoMeses: site.vigenciaCertificadoVehiculoMeses, duracionServicioMinutos: site.duracionServicioMinutos, activo: site.activo, version: site.version }
}

function message(error: unknown, fallback: string): string { return error instanceof Error ? error.message : fallback }
function formatDate(value: string): string { return new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium' }).format(new Date(value)) }
</script>

<template>
  <LoadingSkeleton v-if="loading" label="Cargando Cliente" :lines="6" />
  <ErrorState v-else-if="loadError" title="No pudimos cargar el Cliente" :message="loadError"><BaseButton variant="secondary" @click="load">Reintentar</BaseButton></ErrorState>
  <div v-else-if="client" class="client-detail">
    <header class="detail-header">
      <div class="identity">
        <button class="back" :disabled="saving || setupBusy" @click="router.push('/clientes')">← Clientes</button>
        <h1>{{ client.nombre }}</h1>
        <div class="identity-badges">
          <StatusBadge tone="info">{{ client.tipoCliente === 'NEGOCIO' ? 'Negocio' : 'Casa' }}</StatusBadge>
          <StatusBadge :tone="client.activo ? 'success' : 'neutral'">{{ client.activo ? 'Activo' : 'Inactivo' }}</StatusBadge>
        </div>
      </div>
      <div v-if="!guidedSite && !guidedService" class="header-actions">
        <BaseButton v-if="canResume && checkpoint" size="compact" :disabled="setupBusy" @click="setup.go(checkpoint)">Continuar configuración</BaseButton>
        <BaseButton size="compact" variant="secondary" @click="router.push({name:'payments',query:{cliente:clientId}})">Cartera</BaseButton>
        <BaseButton size="compact" variant="secondary" @click="openClientEdit"><Pencil :size="16" />Editar</BaseButton>
        <BaseButton v-if="client.tipoCliente === 'NEGOCIO' && client.activo" size="compact" @click="openSiteCreate"><Plus :size="16" />Agregar Sede</BaseButton>
        <details class="action-menu">
          <summary aria-label="Más acciones del cliente" title="Más acciones"><Ellipsis :size="18" /></summary>
          <div class="action-menu__panel">
            <button v-if="client.activo" class="action-menu__danger" @click="deleteClientTarget = true"><Trash2 :size="16" />Eliminar / Desactivar</button>
            <button v-else @click="setClientActive(true)"><RotateCcw :size="16" />Reactivar</button>
          </div>
        </details>
      </div>
    </header>

    <section v-if="guidedSite" class="guided-site">
      <h2>Primera sede</h2>
      <SiteForm v-model="siteForm" mode="create" :saving="saving" :client-name="client.nombre"
        :area-templates="siteTemplates" :area-templates-loading="siteTemplatesLoading" @submit="saveSite"
        @invalid="notifications.show('Revisa los campos marcados.', 'error')" @file-selected="selectSiteFile" />
      <div class="header-actions">
        <BaseButton variant="secondary" :disabled="saving || setupBusy" @click="setup.pause({ step: 'sede', manejaVehiculos: siteForm.manejaVehiculos })">Salir</BaseButton>
        <BaseButton form="site-form" type="submit" :disabled="setupBusy" :loading="saving">{{ savePhaseLabel ?? 'Guardar sede y continuar' }}</BaseButton>
      </div>
    </section>

    <section v-if="!guidedSite" class="summary-card">
      <template v-if="client.tipoCliente === 'NEGOCIO'"><div><span>NIT</span><strong>{{ client.nit }}</strong></div><div><span>Sedes</span><strong>{{ client.sedesCount }}</strong></div><div><span>Vigencia certificado</span><strong>{{ client.vigenciaCertificadoMeses }} meses</strong></div></template>
      <template v-else><div><span>Celular</span><WhatsAppPhoneLink v-if="client.residenciaCelular" :phone="client.residenciaCelular" /></div><div><span>Dirección</span><strong>{{ client.residenciaDireccion }}</strong></div><div><span>Valor del servicio</span><strong>{{ client.residenciaValorServicio == null ? 'Sin configurar' : '$' + client.residenciaValorServicio.toLocaleString('es-CO') }}</strong></div></template>
    </section>

    <FirstServicePrompt v-if="guidedService" :client-id="clientId" :busy="setupBusy"
      @pause="setup.pause({ step: 'servicio' })" @finish="setup.finish(undefined, $event)" />

    <div v-if="!guidedSite && !guidedService && client.tipoCliente === 'NEGOCIO'" class="tabs" role="tablist"><button :aria-selected="tab === 'sites'" @click="changeTab('sites')">Sedes</button><button :aria-selected="tab === 'history'" @click="changeTab('history')">Historial de servicios</button></div>

    <section v-if="!guidedSite && client.tipoCliente === 'NEGOCIO' && tab === 'sites'" class="sites-grid">
      <EmptyState v-if="sites.length === 0" title="Este Cliente aún no tiene Sedes" message="Agrega la primera Sede para configurar su operación."><BaseButton size="compact" @click="openSiteCreate">Agregar Sede</BaseButton></EmptyState>
      <article v-for="site in sites" :key="site.id" class="site-card">
        <header>
          <button @click="router.push('/clientes/' + client.id + '/sedes/' + site.id)">{{ site.nombre }}</button>
          <StatusBadge :tone="site.activo ? 'success' : 'neutral'">{{ site.activo ? 'Activa' : 'Inactiva' }}</StatusBadge>
        </header>
        <p class="site-address">{{ site.direccion }}</p>
        <div class="site-meta"><span>{{ site.areasCount }} áreas</span><span>Próx. {{ site.proximoServicio ? formatDate(site.proximoServicio) : 'sin programar' }}</span></div>
        <div v-if="site.contactoPrincipalNombre || site.contactoPrincipalCelular" class="site-contact">
          <span>{{ site.contactoPrincipalNombre }}</span>
          <WhatsAppPhoneLink v-if="site.contactoPrincipalCelular" :phone="site.contactoPrincipalCelular" />
        </div>
        <div class="site-actions">
          <a v-if="site.contactoPrincipalCorreo" :href="'mailto:' + site.contactoPrincipalCorreo" aria-label="Enviar correo" title="Enviar correo"><Mail :size="17" /></a>
          <BaseButton v-if="site.planoStoragePath" size="compact" variant="ghost" @click="openPlan(site.planoStoragePath)"><Map :size="16" />Ver plano</BaseButton>
          <button class="icon-action" :aria-label="'Editar ' + site.nombre" @click="openSiteEdit(site)"><Pencil :size="17" /></button>
          <details class="action-menu">
            <summary :aria-label="'Más acciones de ' + site.nombre" title="Más acciones"><Ellipsis :size="18" /></summary>
            <div class="action-menu__panel action-menu__panel--right">
              <button v-if="site.activo" class="action-menu__danger" @click="deleteSiteTarget = site"><Trash2 :size="16" />Eliminar sede</button>
              <button v-else @click="setSiteActive(site, true)"><RotateCcw :size="16" />Reactivar sede</button>
            </div>
          </details>
        </div>
      </article>
    </section>

    <section v-else-if="!guidedSite && !guidedService" class="history-card">
      <ContextualServiceHistory :client-id="clientId" />
    </section>

    <BaseDialog :model-value="clientFormOpen" title="Editar cliente" @update:model-value="!saving && (clientFormOpen = $event)"><ClientForm v-model="clientForm" mode="edit" :saving="saving" @submit="saveClient" @invalid="notifications.show('Revisa los campos marcados.', 'error')" /><template #footer><BaseButton variant="secondary" :disabled="saving" @click="clientFormOpen = false">Cancelar</BaseButton><BaseButton type="submit" form="client-form" :loading="saving">{{ savePhaseLabel ?? 'Guardar cambios' }}</BaseButton></template></BaseDialog>
    <BaseDialog v-if="!guidedSite" :model-value="siteFormOpen" :title="siteFormMode === 'create' ? 'Crear Sede' : 'Editar Sede'" @update:model-value="!saving && (siteFormOpen = $event)"><SiteForm v-model="siteForm" :mode="siteFormMode" :saving="saving" :client-name="client.nombre" :area-templates="siteTemplates" :area-templates-loading="siteTemplatesLoading" @submit="saveSite" @invalid="notifications.show('Revisa los campos marcados.', 'error')" @file-selected="selectSiteFile" @view-plan="openPlan(siteForm.planoStoragePath)" /><template #footer><BaseButton variant="secondary" :disabled="saving" @click="siteFormOpen = false">Cancelar</BaseButton><BaseButton type="submit" form="site-form" :loading="saving">{{ savePhaseLabel ?? (siteFormMode === 'create' ? 'Crear Sede' : 'Guardar cambios') }}</BaseButton></template></BaseDialog>
    <ConfirmDialog :open="deleteClientTarget" title="Eliminar cliente" :message="`Se eliminará ${client.nombre} si no tiene historial ni dependencias.`" confirm-label="Eliminar" danger :loading="saving" @cancel="deleteClientTarget = false" @confirm="removeClient" />
    <ConfirmDialog :open="dependencyClientTarget" title="Desactivar cliente" message="El Cliente tiene historial o dependencias. Se conservará toda la información y pasará a Inactivos." confirm-label="Desactivar" danger :loading="saving" @cancel="dependencyClientTarget = false" @confirm="setClientActive(false)" />
    <ConfirmDialog :open="Boolean(deleteSiteTarget)" title="Eliminar Sede" :message="`Se eliminará ${deleteSiteTarget?.nombre ?? 'la Sede'} si no tiene dependencias.`" confirm-label="Eliminar" danger :loading="saving" @cancel="deleteSiteTarget = null" @confirm="removeSite" />
    <ConfirmDialog :open="Boolean(dependencySiteTarget)" title="Desactivar Sede" message="La Sede tiene historial o dependencias. Se conservará la información y quedará inactiva." confirm-label="Desactivar" danger :loading="saving" @cancel="dependencySiteTarget = null" @confirm="dependencySiteTarget && setSiteActive(dependencySiteTarget, false)" />
  </div>
</template>

<style scoped>
.guided-site { display: grid; gap: 1rem; padding: 1rem; border: 1px solid var(--border); border-radius: var(--radius-lg); background: var(--surface); }
.guided-site h2 { margin: 0; }
.guided-site .header-actions { justify-content: flex-end; }
.client-detail { display:grid; gap:0.75rem; min-width:0; }
.detail-header { display:flex; align-items:center; justify-content:space-between; gap:0.75rem; min-width:0; }
.identity { min-width:0; }
.identity h1 { margin:0.15rem 0 0.3rem; font-size:1.5rem; line-height:1.2; overflow-wrap:anywhere; }
.identity-badges, .header-actions, .site-actions { display:flex; align-items:center; flex-wrap:wrap; gap:0.4rem; }
.back { border:0; background:transparent; padding:0; color:var(--text-secondary); font-weight:500; cursor:pointer; }
.back:hover, .back:focus-visible { color:var(--text); text-decoration:underline; text-underline-offset:2px; }
.header-actions { justify-content:flex-end; }
.action-menu { position:relative; flex:none; }
.action-menu summary, .icon-action { display:grid; place-items:center; width:38px; height:38px; border:1px solid var(--border); border-radius:var(--radius); background:var(--surface); color:var(--text-secondary); cursor:pointer; list-style:none; }
.action-menu summary::-webkit-details-marker { display:none; }
.action-menu summary:hover, .icon-action:hover { color:var(--text); background:var(--hover); }
.action-menu__panel { position:absolute; top:calc(100% + 0.25rem); right:0; z-index:10; width:max-content; min-width:11rem; max-width:min(19rem, 85vw); padding:0.25rem; border:1px solid var(--border); border-radius:var(--radius); background:var(--surface-raised); box-shadow:var(--shadow-lg); }
.action-menu__panel button { display:flex; align-items:center; gap:0.5rem; width:100%; border:0; border-radius:var(--radius-sm); padding:0.6rem; background:transparent; color:var(--text); text-align:left; font-size:0.85rem; cursor:pointer; }
.action-menu__panel button:hover { background:var(--hover); }
.action-menu__panel .action-menu__danger { color:var(--danger); }
.summary-card { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:0.5rem; }
.summary-card > div { display:grid; min-width:0; align-content:start; gap:0.1rem; border:1px solid var(--border); border-radius:var(--radius); background:var(--surface); padding:0.55rem 0.7rem; }
.summary-card span { color:var(--text-secondary); font-size:0.72rem; }
.summary-card strong { font-size:0.88rem; overflow-wrap:anywhere; }
.tabs { display:flex; min-width:0; max-width:100%; border-bottom:1px solid var(--border); }
.tabs button { min-height:38px; border:0; border-bottom:2px solid transparent; background:transparent; padding:0.4rem 0.75rem; color:var(--text-secondary); cursor:pointer; }
.tabs button[aria-selected='true'] { border-color:var(--accent); color:var(--accent); }
.sites-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); align-items:start; gap:0.65rem; }
.site-card { min-width:0; border:1px solid var(--border); border-radius:var(--radius-lg); background:var(--surface); padding:0.7rem; }
.history-card { min-width:0; }
.site-card header { display:flex; align-items:center; justify-content:space-between; gap:0.5rem; }
.site-card header button { min-width:0; border:0; background:transparent; padding:0; color:var(--text); font-weight:600; text-align:left; cursor:pointer; overflow-wrap:anywhere; }
.site-card header button:hover, .site-card header button:focus-visible { text-decoration:underline; text-underline-offset:2px; }
.site-address { margin:0.25rem 0 0.4rem; color:var(--text-secondary); font-size:0.84rem; overflow-wrap:anywhere; }
.site-meta { display:flex; flex-wrap:wrap; gap:0.3rem 0.85rem; color:var(--text-secondary); font-size:0.8rem; }
.site-contact { display:flex; flex-wrap:wrap; align-items:center; gap:0.15rem 0.5rem; margin-top:0.4rem; font-size:0.83rem; overflow-wrap:anywhere; }
.site-actions { justify-content:flex-end; margin-top:0.4rem; }
.site-actions a { display:grid; place-items:center; min-width:38px; min-height:38px; color:var(--text-secondary); text-decoration:none; }
.site-actions a:hover, .site-actions a:focus-visible { color:var(--text); }
.pagination { display:flex; align-items:center; justify-content:flex-end; flex-wrap:wrap; gap:0.5rem; margin-top:0.75rem; }
@media (max-width:760px) {
  .detail-header { align-items:stretch; flex-direction:column; gap:0.5rem; }
  .identity h1 { font-size:1.4rem; }
  .header-actions { justify-content:flex-start; }
  .summary-card { grid-template-columns:repeat(3,minmax(0,1fr)); gap:0.35rem; }
  .summary-card > div { padding:0.55rem 0.4rem; }
  .summary-card span { font-size:0.68rem; }
  .summary-card strong { font-size:0.76rem; }
  .sites-grid { grid-template-columns:1fr; gap:0.5rem; }
  .site-card { padding:0.65rem; }
  .site-card .site-actions { margin-top:0.25rem; }
  .history-card { border:0; background:transparent; padding:0; }
  .tabs button { min-height:44px; }
  .site-actions a { min-width:44px; min-height:44px; }
  .action-menu summary, .icon-action { width:40px; height:40px; }
}
</style>
