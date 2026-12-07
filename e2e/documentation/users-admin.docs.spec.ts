import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test, type Page, type Locator } from '@playwright/test'
import type { UserRecord, UserInput } from '../../src/types/domain'
import { clearCaption, demoClick, demoType, installRecordingUi, loadAudioTimings, loadNarration, moveCursor, pointAt, segmentDuration, segmentText, showCaption, showIntro, showOutro, type SceneClock } from './video-helpers'

const narration = loadNarration(new URL('./users-admin.narration.json', import.meta.url))
const timings = loadAudioTimings()
const demoDate = '2026-12-07T15:00:00.000Z'
const uuid = (n: number) => '51000000-0000-4000-8000-' + String(n).padStart(12, '0')
const profile = { id: uuid(1), nombreCompleto: 'Administración Demo', correoGoogle: 'admin@equipo.test', esAdmin: true, esTecnico: false, rolActivo: 'ADMINISTRADOR', requiereSeleccionRol: false }
const certPath = 'users/certificates/demo/credencial-demostracion.pdf'
const name = 'Técnica Demostración'
const linkedName = 'Administración Demo'
const user = (overrides: Partial<UserRecord>): UserRecord => ({
  id: uuid(1), authUserId: 'demo-auth', nombreCompleto: linkedName, correoGoogle: 'admin@equipo.test',
  esAdmin: true, esTecnico: false, activo: true, certificadoStoragePath: null,
  certificadoFechaEmision: null, certificadoFechaVencimiento: null, certificadoObservaciones: null, version: 1,
  ...overrides,
})
function syntheticPdf(): Buffer {
  const stream = 'BT /F1 20 Tf 50 760 Td (CREDENCIAL DE DEMOSTRACION) Tj 0 -35 Td /F1 12 Tf (Documento ficticio sin validez) Tj ET'
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + Buffer.byteLength(stream) + ' >>\nstream\n' + stream + '\nendstream',
  ]
  let data = '%PDF-1.4\n'
  const offsets = [0]
  for (const [i, body] of objects.entries()) {
    offsets.push(Buffer.byteLength(data))
    data += (i + 1) + ' 0 obj\n' + body + '\nendobj\n'
  }
  const xref = Buffer.byteLength(data)
  data += 'xref\n0 6\n0000000000 65535 f \n'
  for (const offset of offsets.slice(1)) data += String(offset).padStart(10, '0') + ' 00000 n \n'
  data += 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n'
  return Buffer.from(data)
}
async function setupDemo(page: Page) {
  const records = [
    user({}),
    user({ id: uuid(2), authUserId: null, nombreCompleto: 'Operación Demo', correoGoogle: 'operacion@equipo.test', esAdmin: false, esTecnico: true }),
  ]
  await page.addInitScript(() => {
    localStorage.setItem('sr-theme-preference', 'dark')
    // As in mip-catalogs.docs.spec.ts, isolate the Vite worker from the
    // documentation recording. Keep the valid synthetic PDF and the real
    // upload and save UI; only simulate its compression in this demo.
    const NativeWorker = window.Worker
    class DemoFileWorker {
      onmessage: ((event: MessageEvent) => void) | null = null
      onerror: (() => void) | null = null
      onmessageerror: (() => void) | null = null
      postMessage(message: { file: File }): void {
        setTimeout(() => this.onmessage?.({ data: { ok: true, file: message.file } } as MessageEvent), 250)
      }
      terminate(): void {}
    }
    window.Worker = new Proxy(NativeWorker, {
      construct(target, args) {
        return String(args[0]).includes('fileOptimization.worker')
          ? new DemoFileWorker()
          : Reflect.construct(target, args)
      },
    })
  })
  await page.route('**/get-session', async route => {
    await route.fulfill({ json: {
      session: { id: 'demo-session', userId: 'demo-auth', token: 'demo-token', expiresAt: '2099-01-01T00:00:00.000Z', createdAt: demoDate, updatedAt: demoDate },
      user: { id: 'demo-auth', name: profile.nombreCompleto, email: profile.correoGoogle, emailVerified: true, image: null, createdAt: demoDate, updatedAt: demoDate },
    } })
  })
  await page.route('https://upload.example.test/**', async route => {
    await route.fulfill({ status: route.request().method() === 'OPTIONS' ? 204 : 200, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'PUT, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' }, body: '' })
  })
  await page.route('https://api.example.test/api/**', async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname, method = request.method()
    if (method === 'OPTIONS') { await route.fulfill({ status: 204 }); return }
    if (path === '/api/session') { await route.fulfill({ json: profile }); return }
    if (path === '/api/profile/avatar-url') { await route.fulfill({ json: { url: null } }); return }
    if (path.endsWith('/pending-count')) { await route.fulfill({ json: { count: 0 } }); return }
    if (path === '/api/users' && method === 'GET') { await route.fulfill({ json: records }); return }
    if (path === '/api/files/master/upload-url' && method === 'POST') {
      const input = request.postDataJSON()
      await route.fulfill({ json: { url: 'https://upload.example.test/credential', storagePath: certPath, contentType: input.contentType, expiresIn: 300 } }); return
    }
    if (path === '/api/users' && method === 'POST') {
      const input = request.postDataJSON() as UserInput
      const created = user({ ...input, id: uuid(3), authUserId: null, version: 1 })
      records.push(created)
      await route.fulfill({ status: 201, json: created }); return
    }
    const match = path.match(/^\/api\/users\/([^/]+)$/)
    if (match && method === 'PATCH') {
      const index = records.findIndex(row => row.id === match[1])
      if (index < 0) { await route.fulfill({ status: 404, json: { error: 'Usuario no encontrado' } }); return }
      const current = records[index]!
      const input = request.postDataJSON() as UserInput
      records[index] = { ...current, ...input, version: current.version + 1 }
      await route.fulfill({ json: records[index] }); return
    }
    await route.fulfill({ status: 404, json: { error: 'Ruta de demostración no preparada: ' + path } })
  })
}
async function enterDate(dialog: Locator, field: string, year: string) {
  const day = dialog.locator('[name="' + field + '-day"]')
  const month = dialog.locator('[name="' + field + '-month"]')
  const yearField = dialog.locator('[name="' + field + '-year"]')
  await moveCursor(day)
  await day.fill('01')
  await month.fill('12')
  await yearField.fill(year)
  await yearField.press('Tab')
  await expect(day).toHaveValue('01')
  await expect(month).toHaveValue('12')
  await expect(yearField).toHaveValue(year)
}

test('video: gestión de usuarios', async ({ page }) => {
  await setupDemo(page)
  const startedAt = Date.now()
  const timeline: { narration: Array<{ id: string; startMs: number }> } = { narration: [] }
  async function narrate(id: string, action: (clock: SceneClock) => Promise<void>) {
    const sceneStartedAt = Date.now()
    const durationMs = segmentDuration(narration, timings, id)
    timeline.narration.push({ id, startMs: sceneStartedAt - startedAt })
    await showCaption(page, segmentText(narration, id))
    await action({ durationMs, until: async fraction => {
      const remaining = sceneStartedAt + Math.max(0, Math.min(1, fraction)) * durationMs - Date.now()
      if (remaining > 0) await page.waitForTimeout(remaining)
    } })
    const remaining = sceneStartedAt + durationMs - Date.now()
    if (remaining > 0) await page.waitForTimeout(remaining)
    await clearCaption(page)
    await page.waitForTimeout(400)
  }
  await showIntro(page, narration)
  await narrate('intro', async clock => clock.until(1))
  await page.goto('/configuracion')
  await expect(page.getByRole('heading', { name: 'Configuración', exact: true })).toBeVisible()
  await installRecordingUi(page)
  const nav = page.getByRole('navigation', { name: 'Navegación principal' })
  await narrate('navigate', async clock => {
    await clock.until(.35); await demoClick(nav.getByRole('link', { name: 'Usuarios', exact: true }))
    await expect(page.getByRole('heading', { name: 'Usuarios', exact: true })).toBeVisible()
    await expect(page.locator('tr').filter({ hasText: linkedName })).toBeVisible()
  })
  await narrate('list', async clock => {
    await clock.until(.18); await pointAt(page.getByRole('columnheader', { name: 'Correo Google' }), 500)
    await clock.until(.43); await pointAt(page.getByRole('columnheader', { name: 'Roles' }), 500)
    await clock.until(.68); await pointAt(page.getByRole('columnheader', { name: 'Credencial' }), 450)
    await pointAt(page.getByRole('columnheader', { name: 'Estado' }), 450)
  })
  await narrate('new', async clock => {
    await clock.until(.35); await demoClick(page.getByRole('button', { name: 'Agregar usuario', exact: true }))
  })
  const create = page.getByRole('dialog', { name: 'Agregar usuario', exact: true })
  await expect(create).toBeVisible()
  await narrate('name', async clock => {
    await clock.until(.23); await demoType(create.getByLabel('Nombre completo'), name)
  })
  await narrate('email', async clock => {
    await clock.until(.18); await demoType(create.getByLabel('Correo Google'), 'tecnica@equipo.test')
  })
  const admin = create.locator('#user-admin'), tech = create.locator('#user-technician')
  await narrate('roles', async clock => {
    await clock.until(.22); await pointAt(admin, 650)
    await clock.until(.58); await pointAt(tech, 650)
  })
  await narrate('tech', async clock => {
    await expect(admin).toHaveValue('NO'); await expect(tech).toHaveValue('SI')
    await clock.until(.24); await pointAt(tech, 700)
    await clock.until(.67); await pointAt(admin, 650)
  })
  await narrate('credential', async clock => {
    const button = create.locator('.certificate-upload button').filter({ hasText: /^Seleccionar archivo$/ })
    await clock.until(.40)
    const chooser = page.waitForEvent('filechooser')
    await demoClick(button)
    await (await chooser).setFiles({ name: 'credencial-demostracion.pdf', mimeType: 'application/pdf', buffer: syntheticPdf() })
    await expect(create.getByRole('button', { name: 'credencial-demostracion.pdf', exact: true })).toBeVisible()
  })
  await narrate('issued', async clock => {
    await clock.until(.25); await enterDate(create, 'user-issued', '2026')
  })
  await narrate('expiry', async clock => {
    await clock.until(.25); await enterDate(create, 'user-expiry', '2027')
  })
  await narrate('create', async clock => {
    await clock.until(.32); await demoClick(create.getByRole('button', { name: 'Crear usuario', exact: true }))
    await expect(create).toBeHidden()
    const createdRow = page.locator('tr').filter({ hasText: name })
    await expect(createdRow).toBeVisible()
    await expect(createdRow.getByText('Técnico', { exact: true })).toBeVisible()
    await expect(createdRow.getByText('Vigente', { exact: true })).toBeVisible()
    await expect(createdRow.getByText('Activo', { exact: true })).toBeVisible()
    await showCaption(page, segmentText(narration, 'create'))
  })
  const row = page.locator('tr').filter({ hasText: name })
  await narrate('created', async clock => {
    await expect(row).toBeVisible()
    await expect(row.getByText('Vigente', { exact: true })).toBeVisible()
    await expect(row.getByText('Activo', { exact: true })).toBeVisible()
    await clock.until(.18); await pointAt(row.getByText(name, { exact: true }), 450)
    await clock.until(.58); await pointAt(row.getByText('Vigente', { exact: true }), 650)
  })
  const edit = page.getByRole('dialog', { name: 'Editar usuario', exact: true })
  await narrate('linked', async clock => {
    await clock.until(.15); await demoClick(page.getByRole('button', { name: 'Editar ' + linkedName, exact: true }))
    await expect(edit).toBeVisible()
    await expect(edit.getByLabel('Correo Google')).toBeDisabled()
    await clock.until(.48); await pointAt(edit.getByLabel('Correo Google'), 750)
  })
  await demoClick(edit.getByRole('button', { name: 'Cancelar', exact: true }))
  await expect(edit).toBeHidden()
  const editButton = page.getByRole('button', { name: 'Editar ' + name, exact: true })
  await narrate('edit', async clock => {
    await clock.until(.35); await demoClick(editButton); await expect(edit).toBeVisible()
  })
  await narrate('dual', async clock => {
    const selector = edit.locator('#user-admin')
    await clock.until(.30); await moveCursor(selector); await selector.selectOption('SI')
    await expect(selector).toHaveValue('SI')
    await expect(edit.locator('#user-technician')).toHaveValue('SI')
  })
  await narrate('current-cert', async clock => {
    await clock.until(.18); await pointAt(edit.getByText('Certificado actual', { exact: true }), 650)
    await clock.until(.58); await pointAt(edit.getByRole('button', { name: 'Ver certificado', exact: true }), 650)
  })
  await narrate('save', async clock => {
    await clock.until(.30); await demoClick(edit.getByRole('button', { name: 'Guardar cambios', exact: true }))
    await expect(edit).toBeHidden()
    await expect(row.getByText('Administrador', { exact: true })).toBeVisible()
    await expect(row.getByText('Técnico', { exact: true })).toBeVisible()
  })
  await narrate('deactivate', async clock => {
    await clock.until(.16); await demoClick(editButton); await expect(edit).toBeVisible()
    const status = edit.locator('#user-status')
    await clock.until(.58); await moveCursor(status); await status.selectOption('INACTIVO')
    await expect(status).toHaveValue('INACTIVO')
  })
  await narrate('confirm', async clock => {
    await clock.until(.15); await demoClick(edit.getByRole('button', { name: 'Guardar cambios', exact: true }))
    const confirm = page.getByRole('dialog', { name: 'Desactivar usuario', exact: true })
    await expect(confirm).toBeVisible()
    await clock.until(.60); await demoClick(confirm.getByRole('button', { name: 'Desactivar', exact: true }))
    await expect(confirm).toBeHidden()
    await expect(row.getByText('Inactivo', { exact: true })).toBeVisible()
  })
  await narrate('inactive', async clock => {
    await clock.until(.18); await pointAt(row.getByText('Inactivo', { exact: true }), 750)
    await clock.until(.74); await demoClick(editButton)
    await expect(edit).toBeVisible()
  })
  await narrate('reactivate', async clock => {
    const status = edit.locator('#user-status')
    await clock.until(.16); await moveCursor(status); await status.selectOption('ACTIVO')
    await clock.until(.58); await demoClick(edit.getByRole('button', { name: 'Guardar cambios', exact: true }))
    await expect(edit).toBeHidden()
    await expect(row.getByText('Activo', { exact: true })).toBeVisible()
  })
  await showOutro(page)
  await narrate('outro', async clock => clock.until(1))
  await page.waitForTimeout(650)
  mkdirSync(resolve(process.cwd(), 'docs-media'), { recursive: true })
  writeFileSync(resolve(process.cwd(), 'docs-media/timeline.json'), JSON.stringify({ ...timeline, durationMs: Date.now() - startedAt }, null, 2) + '\n')
})
