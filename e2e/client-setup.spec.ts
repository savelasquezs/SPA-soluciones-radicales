import { expect, test, type Page } from '@playwright/test'
import type { AreaRecord, ClientRecord, SiteRecord, VehicleRecord } from '../src/types/domain'
import type { ServiceInput, ServiceSite } from '../src/types/adminServices'

const uuid = (number: number) => `32000000-0000-4000-8000-${String(number).padStart(12, '0')}`
const ids = { admin: uuid(1), client: uuid(2), site: uuid(3), template: uuid(4), technician: uuid(5), other: uuid(6), otherClient: uuid(7) }
const otherSite: ServiceSite = {
  id: ids.other, clientId: ids.otherClient, clienteNombre: 'Cliente anterior', nombre: 'Otra sede', direccion: 'Calle 1',
  tipoSede: 'NEGOCIO', valorServicio: 100000, periodicidadMeses: 1, duracionServicioMinutos: 120, manejaRefuerzo: false,
  contacto: { nombre: 'Marta', celular: '+573001234567', correos: [] },
}

async function setup(page: Page, siteFailure?: 'validation' | 'lost-response') {
  let client: ClientRecord | null = null
  let site: SiteRecord | null = null
  let planned: ServiceInput | null = null
  let clientPosts = 0
  const sitePosts: Record<string, unknown>[] = []
  const areas: AreaRecord[] = []
  const vehicles: VehicleRecord[] = []
  const templateAreas = [{ nombre: 'Cocina', esExterna: false }, { nombre: 'Patio', esExterna: true }]
  const date = '2026-10-22T12:00:00.000Z'

  await page.route('**/get-session', route => route.fulfill({ json: {
    session: { id: 'session', userId: 'e2e-user', token: 'e2e-token', expiresAt: '2099-01-01T00:00:00.000Z', createdAt: date, updatedAt: date },
    user: { id: 'e2e-user', name: 'Admin de prueba', email: 'admin@example.test', emailVerified: true, createdAt: date, updatedAt: date },
  } }))
  await page.route('https://api.example.test/api/**', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname
    const method = request.method()
    const send = (value: unknown, status = 200) => route.fulfill({ status, json: value })
    if (method === 'OPTIONS') return route.fulfill({ status: 204 })
    if (path === '/api/session') return send({
      id: ids.admin, nombreCompleto: 'Admin de prueba', correoGoogle: 'admin@example.test',
      esAdmin: true, esTecnico: false, rolActivo: 'ADMINISTRADOR', requiereSeleccionRol: false,
    })
    if (path === '/api/clients') {
      if (method === 'GET') return send(client ? [client] : [])
      clientPosts++
      client = { ...request.postDataJSON(), id: ids.client, version: 1, sedesCount: 0 }
      return send(client, 201)
    }
    if (path === `/api/clients/${ids.client}`) return send(client)
    if (path === `/api/clients/${ids.client}/sites`) {
      if (method === 'GET') return send(site ? [site] : [])
      const input = request.postDataJSON()
      sitePosts.push(input)
      if (siteFailure === 'validation' && sitePosts.length === 1) return send({ error: 'No se pudo guardar la sede de prueba.' }, 422)
      if (site && input.firstSiteOnly) return send({ code: 'FIRST_SITE_ALREADY_EXISTS', error: 'El cliente ya tiene una sede.' }, 409)
      if (input.areaTemplateId) {
        areas.push(...templateAreas.map((area, index) => ({
          ...area, id: uuid(20 + index), siteId: ids.site, activo: true, version: 1, dispositivosCount: 0,
        })))
      }
      site = { ...input, id: ids.site, clientId: ids.client, tipoSede: 'NEGOCIO', version: 1, areasCount: areas.length }
      if (client) client.sedesCount = 1
      if (siteFailure === 'lost-response' && sitePosts.length === 1) return route.abort('failed')
      return send(site, 201)
    }
    if (path === '/api/area-templates') return send([{
      id: ids.template, nombre: 'Restaurante estándar', alcance: 'GLOBAL', activo: true, version: 1, areas: templateAreas,
    }])
    if (path === `/api/sites/${ids.site}`) return send(site)
    if (path === `/api/sites/${ids.site}/areas`) {
      if (method === 'GET') return send(areas)
      const area = { ...request.postDataJSON(), id: uuid(20 + areas.length), siteId: ids.site, version: 1, dispositivosCount: 0 }
      areas.push(area)
      return send(area, 201)
    }
    if (path === `/api/sites/${ids.site}/vehicles`) {
      if (method === 'GET') return send(vehicles)
      const vehicle = { ...request.postDataJSON(), id: uuid(30 + vehicles.length), siteId: ids.site, version: 1 }
      vehicles.push(vehicle)
      return send(vehicle, 201)
    }
    if (path === '/api/admin/services/workspace') {
      const sedes = [otherSite]
      if (client?.tipoCliente === 'RESIDENCIAL' || (client && site)) {
        sedes.push({
          id: ids.site, clientId: ids.client, clienteNombre: client.nombre, nombre: site?.nombre ?? client.nombre,
          direccion: site?.direccion ?? client.residenciaDireccion ?? '', tipoSede: client.tipoCliente,
          valorServicio: site?.valorServicio ?? client.residenciaValorServicio, periodicidadMeses: site?.periodicidadMeses ?? null,
          duracionServicioMinutos: site?.duracionServicioMinutos ?? null, manejaRefuerzo: false,
          contacto: { nombre: client.nombre, celular: '+573001234567', correos: [] },
        })
      }
      return send({
        sedes, productos: [], tecnicos: [{
          id: ids.technician, nombreCompleto: 'Técnico de prueba', correoGoogle: 'tecnico@example.test',
          activo: true, tieneCertificado: false, certificadoFechaVencimiento: null,
        }],
      })
    }
    if (path.startsWith('/api/admin/services/commands/')) return send({ result: null })
    if (path === '/api/admin/services' && method === 'POST') {
      planned = request.postDataJSON().input
      return send({ services: [], upcoming: null, pendingCount: 0 }, 201)
    }
    if (path === '/api/admin/services/context') {
      const total = planned && (url.searchParams.get('siteId') === ids.site || url.searchParams.get('clientId') === ids.client) ? 1 : 0
      return send({ items: [], total, page: 1, pageSize: 20 })
    }
    return send({ error: 'Endpoint de prueba no previsto' }, 404)
  })

  return { sitePosts, areas, vehicles, clientPosts: () => clientPosts, planned: () => planned }
}

async function createBusiness(page: Page, withVehicles = false): Promise<void> {
  await page.goto('/clientes')
  await page.getByRole('button', { name: 'Nuevo cliente' }).click()
  const dialog = page.getByRole('dialog', { name: 'Nuevo cliente' })
  await dialog.getByLabel('Nombre / razón social').fill('Restaurante de prueba')
  await dialog.getByLabel('NIT').fill('900000999')
  const vehicles = dialog.getByRole('checkbox', { name: 'La primera sede maneja vehículos' })
  await expect(vehicles).not.toBeChecked()
  if (withVehicles) await vehicles.check()
  await dialog.getByRole('button', { name: 'Crear cliente' }).click()
  await expect(page.getByRole('heading', { name: 'Primera sede' })).toBeVisible()
}

async function fillSite(page: Page): Promise<void> {
  const form = page.locator('#site-form')
  await form.getByRole('textbox', { name: 'Nombre', exact: true }).fill('Sede centro')
  await form.getByRole('textbox', { name: 'Dirección', exact: true }).fill('Calle 30 # 11-23')
  await form.getByRole('textbox', { name: 'Contacto principal', exact: true }).fill('Diana')
  await form.getByRole('textbox', { name: 'Celular', exact: true }).fill('3001234567')
}

async function resumeSetupAfterReload(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Salir', exact: true }).click()
  await expect(page).toHaveURL(url => url.pathname === `/clientes/${ids.client}` && !url.searchParams.has('configurar'))
  await page.reload()
  await page.getByRole('button', { name: 'Continuar configuración' }).click()
}

test('guía Negocio desde la plantilla hasta agendar en la sede creada', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const api = await setup(page, 'validation')
  await createBusiness(page, true)
  const siteVehicles = page.getByRole('checkbox', { name: 'Maneja vehículos' })
  await expect(siteVehicles).toBeChecked()
  await resumeSetupAfterReload(page)
  await expect(siteVehicles).toBeChecked()
  await fillSite(page)
  await page.getByLabel('Plantilla de áreas').selectOption(ids.template)
  const save = page.getByRole('button', { name: 'Guardar sede y continuar' })
  await save.click()
  await expect(page.getByText('No se pudo guardar la sede de prueba.')).toBeVisible()
  await expect(page.locator('#site-name')).toHaveValue('Sede centro')
  await save.click()

  await expect(page.getByRole('button', { name: 'Cocina', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Patio', exact: true })).toBeVisible()
  for (const name of ['Bodega', 'Recepción']) {
    await page.getByRole('button', { name: 'Agregar Área' }).click()
    const dialog = page.getByRole('dialog', { name: 'Agregar Área' })
    await dialog.getByLabel('Nombre del Área').fill(name)
    await dialog.getByRole('button', { name: 'Agregar Área' }).click()
    await expect(dialog).toBeHidden()
  }
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Registra los vehículos de la sede' })).toBeVisible()
  await resumeSetupAfterReload(page)
  for (const plate of ['ABC123', 'DEF456']) {
    await page.getByRole('button', { name: 'Agregar vehículo' }).click()
    const dialog = page.getByRole('dialog', { name: 'Agregar vehículo' })
    await dialog.getByLabel('Placa').fill(plate)
    await dialog.getByRole('button', { name: 'Crear vehículo' }).click()
    await expect(dialog).toBeHidden()
  }
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await page.getByRole('button', { name: 'Programar primer servicio' }).click()
  await expect(page.locator('#servicio-sede')).toHaveValue(ids.site)
  await expect(page.locator('#servicio-cliente')).toBeDisabled()
  expect(api.planned()).toBeNull()
  await page.locator('#programacion-responsable').selectOption(ids.technician)
  await page.getByRole('button', { name: 'Agendar servicio', exact: true }).first().click()
  await expect(page).toHaveURL(new RegExp(`/sedes/${ids.site}\\?tab=history$`))
  expect(api.planned()?.sedeId).toBe(ids.site)
  expect(api.clientPosts()).toBe(1)
  expect(api.sitePosts).toHaveLength(2)
  expect(api.sitePosts[1]).toMatchObject({ firstSiteOnly: true, areaTemplateId: ids.template, manejaVehiculos: true })
  expect(api.areas.map(area => area.nombre)).toEqual(['Cocina', 'Patio', 'Bodega', 'Recepción'])
  expect(api.vehicles.map(vehicle => vehicle.placa)).toEqual(['ABC123', 'DEF456'])
  await page.goto(`/clientes/${ids.client}`)
  await expect(page.getByRole('button', { name: 'Continuar configuración' })).toHaveCount(0)
  await page.goto(`/clientes/${ids.client}/sedes/${ids.site}?configurar=servicio`)
  await expect(page.getByRole('button', { name: 'Ver historial de servicios' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Programar primer servicio' })).toHaveCount(0)
})

test('recupera la sede ya guardada y omite vehículos sin habilitar', async ({ page }) => {
  const api = await setup(page, 'lost-response')
  await createBusiness(page)
  await expect(page.getByRole('checkbox', { name: 'Maneja vehículos' })).not.toBeChecked()
  await fillSite(page)
  await page.getByRole('button', { name: 'Guardar sede y continuar' }).click()
  await page.getByRole('button', { name: 'Omitir áreas' }).click()
  await expect(page.getByRole('heading', { name: 'Primer servicio', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Registra los vehículos de la sede' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Finalizar sin agendar' }).click()
  await expect(page).toHaveURL(new RegExp(`/sedes/${ids.site}$`))
  expect(api.sitePosts).toHaveLength(1)
  expect(api.sitePosts[0]).toMatchObject({ manejaVehiculos: false })
  expect(api.planned()).toBeNull()
})

test('Casa conserva la dirección y aísla el borrador del primer servicio', async ({ page }) => {
  const api = await setup(page)
  await page.goto('/servicios/nuevo')
  await page.locator('#servicio-cliente').fill('Cliente anterior')
  await page.getByRole('option', { name: 'Cliente anterior' }).click()
  await page.locator('#servicio-observaciones').fill('Borrador general')
  await expect(page.getByText('Borrador guardado en este dispositivo')).toBeVisible()

  await page.goto('/clientes')
  await page.getByRole('button', { name: 'Nuevo cliente' }).click()
  const dialog = page.getByRole('dialog', { name: 'Nuevo cliente' })
  await dialog.getByLabel('Tipo de cliente').selectOption('RESIDENCIAL')
  await expect(dialog.getByRole('checkbox', { name: 'La primera sede maneja vehículos' })).toHaveCount(0)
  await dialog.getByRole('textbox', { name: 'Nombre', exact: true }).fill('Casa de prueba')
  await dialog.getByRole('textbox', { name: 'Celular', exact: true }).fill('3001234567')
  await dialog.getByRole('textbox', { name: 'Dirección', exact: true }).fill('Carrera 11 # 22-10')
  await dialog.getByLabel('Valor del servicio (COP)').fill('95000')
  await dialog.getByRole('button', { name: 'Crear cliente' }).click()
  await page.getByRole('button', { name: 'Programar primer servicio' }).click()

  await expect(page.getByText('Dirección de la visita: Carrera 11 # 22-10')).toBeVisible()
  await expect(page.locator('#servicio-sede')).toHaveCount(0)
  await expect(page.locator('#servicio-observaciones')).toHaveValue('')
  await expect(page.locator('#servicio-valor')).toHaveValue('95000')
  await page.locator('#servicio-observaciones').fill('Borrador residencial')
  await expect(page.getByText('Borrador guardado en este dispositivo')).toBeVisible()
  await page.reload()
  await expect(page.locator('#servicio-observaciones')).toHaveValue('Borrador residencial')
  await page.locator('#programacion-responsable').selectOption(ids.technician)
  await page.getByRole('button', { name: 'Agendar servicio', exact: true }).first().click()
  await expect(page).toHaveURL(new RegExp(`/clientes/${ids.client}\\?tab=history$`))
  expect(api.planned()).toMatchObject({ sedeId: ids.site, valorServicio: 95000 })
  expect(api.sitePosts).toHaveLength(0)
  await page.goto('/servicios/nuevo')
  await expect(page.locator('#servicio-observaciones')).toHaveValue('Borrador general')
})
