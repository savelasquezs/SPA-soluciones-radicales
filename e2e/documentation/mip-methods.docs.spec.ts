import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { expect, test, type Page } from '@playwright/test'
import {
  clearCaption,
  demoClick,
  demoType,
  installRecordingUi,
  loadAudioTimings,
  loadNarration,
  pointAt,
  segmentDuration,
  segmentText,
  showCaption,
  showIntro,
  showOutro,
  type SceneClock,
} from './video-helpers'

import type { MipCatalogItem, MipCatalogKind, MipCriterion, MipProduct, MipProductInput, MipRecord } from '../../src/types/mipCatalogs'

const narration = loadNarration(new URL('./mip-methods.narration.json', import.meta.url))
const audioTimings = loadAudioTimings()

const id = '10000000-0000-4000-8000-000000000001'
const method: MipCatalogItem = { id: '20000000-0000-4000-8000-000000000001', clave: 'ASPERSION', nombre: 'Aspersión', clasificacion: null, categoriaProducto: null, activo: true, version: 1 }
const pest: MipCatalogItem = { id: '30000000-0000-4000-8000-000000000001', clave: 'CUCARACHA', nombre: 'Cucaracha', clasificacion: 'RASTREROS', categoriaProducto: 'INSECTOS_RASTREROS', activo: true, version: 1 }
const fly: MipCatalogItem = { ...pest, id: '30000000-0000-4000-8000-000000000002', clave: 'MOSCA', nombre: 'Mosca doméstica', clasificacion: 'VOLADORES', categoriaProducto: 'INSECTOS_VOLADORES' }
const product: MipProduct = { id, nombre: 'Producto de prueba', principioActivo: 'Composición de prueba', dosisAplicacion: 'Según ficha de prueba', registroSanitario: null, gradoToxicologico: null, fabricante: null, antidoto: null, fichaTecnicaStoragePath: null, categorias: ['INSECTOS_RASTREROS'], metodos: [method], plagas: [fly], activo: true, version: 1 }
const trap: MipCatalogItem = { id: '40000000-0000-4000-8000-000000000001', clave: 'TRAMPA_ADHESIVA', nombre: 'Trampa adhesiva', clasificacion: 'RASTREROS', categoriaProducto: null, activo: true, version: 1 }
const criterion: MipCriterion = { id: '50000000-0000-4000-8000-000000000001', nombre: 'Mantenimiento de zonas verdes', soloAreaExterna: true, activo: true }
const profile = { id, nombreCompleto: 'Admin de prueba', correoGoogle: 'admin@example.test', esAdmin: true, esTecnico: false, rolActivo: 'ADMINISTRADOR', requiereSeleccionRol: false }

async function setupDemo(page: Page, options: { conflict?: boolean; unavailable?: boolean; technician?: boolean } = {}) {
  const calls: { path: string; method: string }[] = []
  const records: Record<MipCatalogKind, MipRecord[]> = { products: [structuredClone(product)], traps: [structuredClone(trap)], pests: [structuredClone(pest), structuredClone(fly)], methods: [structuredClone(method)], criteria: [structuredClone(criterion)] }
  let conflict = options.conflict ?? false
  await page.addInitScript(() => localStorage.setItem('theme', 'dark'))
  await page.route('**/get-session', async route => route.fulfill({ json: {
    session: { id: 'session', userId: 'auth-1', token: 'e2e-token', expiresAt: '2099-01-01T00:00:00.000Z', createdAt: '2026-10-04T00:00:00.000Z', updatedAt: '2026-10-04T00:00:00.000Z' },
    user: { id: 'auth-1', name: 'Admin de prueba', email: 'admin@example.test', emailVerified: true, createdAt: '2026-10-04T00:00:00.000Z', updatedAt: '2026-10-04T00:00:00.000Z' },
  } }))
  await page.route('https://api.example.test/api/**', async route => {
    const url = new URL(route.request().url()), verb = route.request().method(), path = url.pathname
    if (verb === 'OPTIONS') return route.fulfill({ status: 204 })
    calls.push({ path, method: verb })
    if (path === '/api/session') return route.fulfill({ json: options.technician ? { ...profile, esTecnico: true, rolActivo: 'TECNICO' } : profile })
    if (path === '/api/mip/options') return route.fulfill({ json: { methods: records.methods, pests: records.pests } })
    const match = path.match(/^\/api\/mip\/(products|traps|pests|methods|criteria)(?:\/([^/]+))?(?:\/(state))?$/)
    if (!match) return route.fulfill({ status: 404, json: { error: `Unhandled test path: ${path}` } })
    const kind = match[1] as MipCatalogKind, targetId = match[2]
    if (verb === 'GET') {
      if (options.unavailable && !targetId) return route.fulfill({ status: 503, json: { error: 'Servicio temporalmente no disponible' } })
      if (targetId) return route.fulfill({ json: records[kind].find(row => row.id === targetId) })
      return route.fulfill({ json: records[kind].filter(row => row.activo === (url.searchParams.get('active') !== 'false')) })
    }
    if (conflict && verb === 'PATCH' && !match[3]) { conflict = false; return route.fulfill({ status: 409, json: { error: 'El registro cambió en otra sesión. Tus datos se conservan.', code: 'VERSION_CONFLICT' } }) }
    const body = route.request().postDataJSON() as MipProductInput & { nombre: string; soloAreaExterna?: boolean; activo?: boolean; version?: number }
    const previous = records[kind].find(row => row.id === targetId)
    if (verb === 'DELETE') { records[kind] = records[kind].filter(row => row.id !== targetId); return route.fulfill({ status: 204 }) }
    let result: MipRecord
    if (match[3]) {
      result = kind === 'criteria'
        ? { ...(previous as MipCriterion), activo: body.activo! }
        : { ...previous!, activo: body.activo!, version: ('version' in previous! ? previous!.version : 0) + 1 }
    } else if (kind === 'products') {
      result = { ...product, ...body, id: targetId ?? '10000000-0000-4000-8000-000000000099', activo: previous?.activo ?? true, version: ('version' in (previous ?? {}) ? (previous as MipProduct).version : 0) + 1, metodos: records.methods.filter(row => body.metodoIds.includes(row.id)) as MipCatalogItem[], plagas: records.pests.filter(row => body.plagaIds.includes(row.id)) as MipCatalogItem[] }
    } else if (kind === 'criteria') {
      result = { ...(previous as MipCriterion | undefined ?? criterion), ...body, id: targetId ?? '50000000-0000-4000-8000-000000000099', activo: previous?.activo ?? true } as MipCriterion
    } else {
      result = { ...(kind === 'methods' ? method : trap), ...(previous ?? {}), ...body, id: targetId ?? '40000000-0000-4000-8000-000000000099', activo: previous?.activo ?? true, version: ('version' in (previous ?? {}) ? (previous as MipCatalogItem).version : 0) + 1 }
    }
    records[kind] = [...records[kind].filter(row => row.id !== result.id), result]
    return route.fulfill({ status: verb === 'POST' ? 201 : 200, json: result })
  })
  return { calls, records }
}

test('video: métodos de aplicación', async ({ page }) => {
  const { records } = await setupDemo(page)
  const startedAt = Date.now()
  const timeline: { narration: Array<{ id: string; startMs: number }> } = { narration: [] }

  async function narrate(id: string, action: (clock: SceneClock) => Promise<void>) {
    const startMs = Date.now() - startedAt
    const durationMs = segmentDuration(narration, audioTimings, id)
    const sceneStartedAt = Date.now()
    timeline.narration.push({ id, startMs })
    await showCaption(page, segmentText(narration, id))

    const clock: SceneClock = {
      durationMs,
      until: async (fraction: number) => {
        const target = sceneStartedAt + Math.max(0, Math.min(1, fraction)) * durationMs
        const remaining = target - Date.now()
        if (remaining > 0) await page.waitForTimeout(remaining)
      },
    }

    await action(clock)
    const minimumEnd = sceneStartedAt + durationMs + 180
    const remaining = minimumEnd - Date.now()
    if (remaining > 0) await page.waitForTimeout(remaining)
    await clearCaption(page)
    await page.waitForTimeout(110)
  }

  await showIntro(page, narration)
  await narrate('intro', async clock => { await clock.until(1) })
  await page.goto('/configuracion')
  await expect(page.getByRole('heading', { name: 'Configuración', exact: true })).toBeVisible()
  await installRecordingUi(page)
  await narrate('catalog', async clock => {
    await clock.until(0.28)
    await demoClick(page.getByRole('link', { name: /Catálogos MIP/ }))
    await expect(page.getByRole('heading', { name: 'Productos', exact: true })).toBeVisible()
  })
  const methods = page.getByRole('dialog', { name: 'Métodos de aplicación', exact: true })
  await narrate('methods', async clock => {
    await clock.until(0.38)
    await demoClick(page.getByRole('button', { name: 'Métodos de aplicación', exact: true }))
    await expect(methods.getByRole('button', { name: 'Aspersión', exact: true })).toBeVisible()
  })
  await narrate('list', async clock => {
    await pointAt(methods.getByRole('button', { name: 'Activos', exact: true }), 450)
    await clock.until(0.30)
    await pointAt(methods.getByRole('button', { name: 'Inactivos', exact: true }), 450)
    await clock.until(0.65)
    await pointAt(methods.getByRole('button', { name: 'Aspersión', exact: true }), 450)
  })
  const create = page.getByRole('dialog', { name: 'Nuevo método', exact: true })
  await narrate('new', async clock => {
    await clock.until(0.26)
    await demoClick(methods.getByRole('button', { name: 'Nuevo método', exact: true }))
    await expect(create).toBeVisible()
  })
  await narrate('name', async clock => {
    await clock.until(0.25)
    await demoType(create.getByRole('textbox', { name: 'Nombre', exact: true }), 'Método de demostración')
  })
  await narrate('create', async clock => {
    await clock.until(0.28)
    await demoClick(create.getByRole('button', { name: 'Crear método', exact: true }))
    await expect(create).toBeHidden()
  })
  await narrate('created', async clock => {
    const row = methods.getByRole('button', { name: 'Método de demostración', exact: true })
    await expect(row).toBeVisible()
    await clock.until(0.35)
    await pointAt(row, 550)
  })
  const edit = page.getByRole('dialog', { name: 'Editar método', exact: true })
  await narrate('edit', async clock => {
    await clock.until(0.32)
    await demoClick(methods.getByRole('button', { name: 'Editar Método de demostración', exact: true }))
    await expect(edit).toBeVisible()
  })
  await narrate('rename', async clock => {
    await clock.until(0.18)
    await demoType(edit.getByRole('textbox', { name: 'Nombre', exact: true }), 'Aplicación de demostración')
  })
  const updated = methods.getByRole('button', { name: 'Aplicación de demostración', exact: true })
  await narrate('save', async clock => {
    await clock.until(0.25)
    await demoClick(edit.getByRole('button', { name: 'Guardar cambios', exact: true }))
    await expect(edit).toBeHidden()
    await expect(updated).toBeVisible()
  })
  const off = page.getByRole('dialog', { name: 'Desactivar método', exact: true })
  await narrate('deactivate', async clock => {
    await clock.until(0.30)
    await demoClick(methods.getByRole('button', { name: 'Desactivar Aplicación de demostración', exact: true }))
    await expect(off).toBeVisible()
  })
  await narrate('confirm-off', async clock => {
    await clock.until(0.32)
    await demoClick(off.getByRole('button', { name: 'Desactivar', exact: true }))
    await expect(off).toBeHidden()
    await expect(updated).toBeHidden()
  })
  await narrate('inactive', async clock => {
    await clock.until(0.25)
    await demoClick(methods.getByRole('button', { name: 'Inactivos', exact: true }))
    await expect(updated).toBeVisible()
    await pointAt(updated, 400)
  })
  const on = page.getByRole('dialog', { name: 'Reactivar método', exact: true })
  await narrate('reactivate', async clock => {
    await clock.until(0.3)
    await demoClick(methods.getByRole('button', { name: 'Reactivar Aplicación de demostración', exact: true }))
    await expect(on).toBeVisible()
  })
  await narrate('confirm-on', async clock => {
    await clock.until(0.22)
    await demoClick(on.getByRole('button', { name: 'Reactivar', exact: true }))
    await expect(on).toBeHidden()
    await clock.until(0.60)
    await demoClick(methods.getByRole('button', { name: 'Activos', exact: true }))
    await expect(updated).toBeVisible()
  })
  await narrate('delete-rule', async clock => {
    await clock.until(0.22)
    await pointAt(methods.getByRole('button', { name: 'Eliminar Aplicación de demostración', exact: true }), 650)
  })
  await narrate('return', async clock => {
    await clock.until(0.32)
    await demoClick(methods.getByRole('button', { name: 'Cerrar', exact: true }))
    await expect(methods).toBeHidden()
  })
  const productDialog = page.getByRole('dialog', { name: 'Editar producto', exact: true })
  await narrate('product', async clock => {
    await clock.until(0.25)
    await demoClick(page.getByRole('button', { name: 'Editar Producto de prueba', exact: true }))
    await expect(productDialog).toBeVisible()
  })
  const picker = productDialog.getByRole('button', { name: 'Métodos de aplicación', exact: true })
  await narrate('picker', async clock => {
    await clock.until(0.22)
    await demoClick(picker)
    await expect(productDialog.getByRole('listbox', { name: 'Métodos de aplicación' })).toBeVisible()
  })
  await narrate('select', async clock => {
    await clock.until(0.28)
    await demoClick(productDialog.getByRole('option', { name: 'Aplicación de demostración', exact: true }))
    await expect(productDialog.getByRole('option', { name: 'Aspersión', exact: true })).toHaveAttribute('aria-selected', 'true')
    await expect(productDialog.getByRole('option', { name: 'Aplicación de demostración', exact: true })).toHaveAttribute('aria-selected', 'true')
  })
  await narrate('save-product', async clock => {
    await clock.until(0.12)
    await demoClick(picker)
    await clock.until(0.5)
    await demoClick(productDialog.getByRole('button', { name: 'Guardar cambios', exact: true }))
    await expect(productDialog).toBeHidden()
  })
  await narrate('result', async clock => {
    const cell = page.getByRole('cell', { name: /Aplicación de demostración.*Aspersión|Aspersión.*Aplicación de demostración/ })
    await expect(cell).toBeVisible()
    await clock.until(0.28)
    await pointAt(cell, 550)
    expect((records.products[0] as MipProduct).metodos.map(m => m.nombre)).toEqual(expect.arrayContaining(['Aspersión', 'Aplicación de demostración']))
  })
  await showOutro(page)
  await narrate('outro', async clock => {
    await clock.until(1)
  })
  await page.waitForTimeout(650)

  mkdirSync(resolve(process.cwd(), 'docs-media'), { recursive: true })
  writeFileSync(
    resolve(process.cwd(), 'docs-media/timeline.json'),
    JSON.stringify({ ...timeline, durationMs: Date.now() - startedAt }, null, 2) + '\n',
  )
})
