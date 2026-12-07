import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import type { DashboardSnapshot } from '../../src/types/dashboard'
import type { TechnicianDashboardSnapshot } from '../../src/types/technicianDashboard'
import type { ActiveRole } from '../../src/types/domain'
import { clearCaption, demoClick, demoType, installRecordingUi, loadAudioTimings, loadNarration, moveCursor, pointAt, segmentDuration, segmentText, showCaption, showIntro, showOutro, type SceneClock } from './video-helpers'

const narration = loadNarration(new URL('./getting-started.narration.json', import.meta.url))
const timings = loadAudioTimings()
const date = '2026-12-04T15:00:00.000Z'
const uid = (n: number) => '45000000-0000-4000-8000-' + String(n).padStart(12, '0')
const clientId = uid(1), siteId = uid(2), serviceId = uid(3)
const period = { id: '30d' as const, from: '2026-11-07', to: '2026-12-06' }
const admin: DashboardSnapshot = {
  generatedAt: date, period,
  filters: { clients: [{ id: clientId, name: 'Alimentos Demo SAS' }], sites: [{ id: siteId, clientId, name: 'Sede central' }] },
  kpis: { today: { scheduled: 2, ongoing: 1, completed: 2 }, delayed: 1, upcoming: 3, upcomingOverdue: 1, performedValue: 480000, performedDelta: 10, outstandingValue: 120000, outstandingPayments: 1, findings: { open: 1, ongoing: 1 } },
  alerts: { expiringCertificates: 1, calendarErrors: 0 },
  charts: {
    services: [{ date: '2026-11-23', scheduled: 4, ongoing: 0, completed: 4, cancelled: 0 }, { date: '2026-11-30', scheduled: 4, ongoing: 1, completed: 2, cancelled: 0 }],
    value: [{ date: '2026-11-23', value: 240000 }, { date: '2026-11-30', value: 240000 }],
    compliance: [{ date: '2026-11-23', percentage: 80, visits: 2 }, { date: '2026-11-30', percentage: 90, visits: 2 }],
  },
  tables: {
    upcoming: [{ id: serviceId, reference: 'SR-0103', clientName: 'Alimentos Demo SAS', siteName: 'Sede central', clientId, siteId, date, technician: 'Ana Demostración', status: 'PROGRAMADO', value: 120000, payment: 'PENDIENTE' }],
    latest: [{ id: uid(4), reference: 'SR-0102', clientName: 'Alimentos Demo SAS', siteName: 'Sede central', clientId, siteId, date, technician: 'Ana Demostración', status: 'FINALIZADO', value: 120000, payment: 'CONFIRMADO' }],
    findings: [{ id: uid(5), clientId, siteId, clientName: 'Alimentos Demo SAS', siteName: 'Sede central', area: 'Cocina', description: 'Cerrar punto de ingreso', openedAt: date, status: 'ABIERTO' }],
  },
}
const technician: TechnicianDashboardSnapshot = {
  generatedAt: date, period,
  kpis: { completed: 12, scheduled: 3, ongoing: 1, overdue: 0, sites: 8, clients: 5, onTime: 10, started: 11, punctuality: 91, avgMinutes: 85 },
  charts: { completed: [{ date: '2026-11-23', count: 5 }, { date: '2026-11-30', count: 7 }] },
  activity: { findings: 4, followUps: 3, findingsClosed: 2, reviewedDevices: 20, installedDevices: 4, appliedProducts: 6, mipCompliance: 85 },
  tables: {
    upcoming: [{ id: serviceId, reference: 'SR-0103', clientName: 'Alimentos Demo SAS', siteName: 'Sede central', scheduledAt: date, completedAt: null, status: 'PROGRAMADO', role: 'RESPONSABLE' }],
    recent: [{ id: uid(4), reference: 'SR-0102', clientName: 'Alimentos Demo SAS', siteName: 'Sede central', scheduledAt: date, completedAt: date, status: 'FINALIZADO', role: 'COLABORADOR' }],
  },
}

async function setupDemo(page: Page) {
  let authenticated = false
  const domain = { id: uid(6), nombreCompleto: 'Ana Demostración', correoGoogle: 'ana@solucionesradicales.test', esAdmin: true, esTecnico: true, rolActivo: null as ActiveRole | null, requiereSeleccionRol: true }
  let profile = { id: domain.id, nombreCompleto: domain.nombreCompleto, correoGoogle: domain.correoGoogle, telefono: null as string | null, fotoStoragePath: null, esAdmin: true, esTecnico: true, certificadoStoragePath: null, certificadoFechaEmision: null, certificadoFechaVencimiento: null, version: 1 }
  await page.addInitScript(() => { if (!localStorage.getItem('sr-theme-preference')) localStorage.setItem('sr-theme-preference', 'dark') })
  await page.route('**/get-session', async route => {
    if (!authenticated) { await route.fulfill({ status: 200, contentType: 'application/json', body: 'null' }); return }
    await route.fulfill({ json: {
      session: { id: 'demo-session', userId: 'demo-auth', token: 'demo-token', expiresAt: '2099-01-01T00:00:00.000Z', createdAt: date, updatedAt: date },
      user: { id: 'demo-auth', name: domain.nombreCompleto, email: domain.correoGoogle, emailVerified: true, image: null, createdAt: date, updatedAt: date },
    } })
  })
  await page.route('https://api.example.test/api/**', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname
    if (req.method() === 'OPTIONS') { await route.fulfill({ status: 204 }); return }
    if (path === '/api/session') { await route.fulfill({ json: domain }); return }
    if (path === '/api/session/role' && req.method() === 'POST') {
      domain.rolActivo = req.postDataJSON().role as ActiveRole
      domain.requiereSeleccionRol = false
      await route.fulfill({ json: domain }); return
    }
    if (path === '/api/profile/avatar-url') { await route.fulfill({ json: { url: null } }); return }
    if (path === '/api/profile' && req.method() === 'GET') { await route.fulfill({ json: profile }); return }
    if (path === '/api/profile' && req.method() === 'PATCH') {
      profile = { ...profile, ...req.postDataJSON(), version: profile.version + 1 }
      await route.fulfill({ json: profile }); return
    }
    if (path === '/api/admin/dashboard' || path === '/api/technician/dashboard') {
      const sample = path === '/api/admin/dashboard' ? admin : technician
      const selected = url.searchParams.get('period') || '30d'
      await route.fulfill({ json: { ...sample, period: { ...sample.period, id: selected, from: selected === '7d' ? '2026-11-30' : sample.period.from } } }); return
    }
    if (path.endsWith('/pending-count')) { await route.fulfill({ json: { count: 3 } }); return }
    await route.fulfill({ status: 404, json: { error: 'Ruta de demostración no preparada: ' + path } })
  })
  return { simulateGoogleReturn: () => { authenticated = true } }
}

test('video: primeros pasos', async ({ page }) => {
  const demo = await setupDemo(page)
  const startedAt = Date.now()
  const timeline: { narration: Array<{ id: string; startMs: number }> } = { narration: [] }
  async function narrate(id: string, action: (clock: SceneClock) => Promise<void>) {
    const sceneStartedAt = Date.now()
    const durationMs = segmentDuration(narration, timings, id)
    timeline.narration.push({ id, startMs: sceneStartedAt - startedAt })
    await showCaption(page, segmentText(narration, id))
    await action({ durationMs, until: async (fraction) => {
      const remaining = sceneStartedAt + Math.max(0, Math.min(1, fraction)) * durationMs - Date.now()
      if (remaining > 0) await page.waitForTimeout(remaining)
    } })
    const remaining = sceneStartedAt + durationMs + 400 - Date.now()
    if (remaining > 0) await page.waitForTimeout(remaining)
    await clearCaption(page)
  }

  await showIntro(page, narration)
  await narrate('intro', async clock => clock.until(1))

  await page.goto('/acceso')
  await expect(page.getByRole('heading', { name: 'Gestión MIP en un solo lugar' })).toBeVisible()
  await installRecordingUi(page)
  await narrate('login', async clock => { await clock.until(.22); await pointAt(page.getByRole('button', { name: 'Continuar con Google' }), 900) })
  await narrate('another-account', async clock => { await clock.until(.3); await pointAt(page.getByRole('button', { name: 'Elegir otra cuenta' }), 850) })

  // Do not visit a real OAuth provider; resume the actual app with a synthetic authenticated session.
  demo.simulateGoogleReturn()
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '¿Cómo vas a trabajar hoy?' })).toBeVisible()
  await installRecordingUi(page)
  const adminRole = page.getByRole('button', { name: 'Administrador', exact: true })
  const techRole = page.getByRole('button', { name: 'Técnico', exact: true })
  await narrate('roles', async clock => { await clock.until(.18); await pointAt(adminRole, 700); await clock.until(.53); await pointAt(techRole, 700) })
  await narrate('choose-admin', async clock => {
    await clock.until(.35); await demoClick(adminRole)
    await expect(page.getByRole('heading', { name: 'Resumen', exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Valor de servicios realizados' })).toBeVisible()
  })
  await narrate('summary', async clock => { await clock.until(.2); await pointAt(page.getByRole('region', { name: 'Indicadores principales' }), 800); await clock.until(.65); await pointAt(page.getByRole('heading', { name: 'Cumplimiento MIP' }), 700) })
  await narrate('period', async clock => {
    const filter = page.getByLabel('Período')
    await clock.until(.28); await moveCursor(filter); await filter.selectOption('7d')
    await expect(filter).toHaveValue('7d')
  })
  const nav = page.getByRole('navigation', { name: 'Navegación principal' })
  await narrate('navigation', async clock => {
    await clock.until(.18); await pointAt(nav.getByRole('heading', { name: 'OPERACIÓN' }), 500)
    await clock.until(.44); await pointAt(nav.getByRole('heading', { name: 'GESTIÓN' }), 500)
    await clock.until(.71); await pointAt(nav.getByRole('heading', { name: 'ADMINISTRACIÓN' }), 500)
  })
  const menu = page.locator('.account-control--topbar')
  const account = menu.locator('summary')
  const appearance = page.locator('.theme-select select')
  await narrate('account-menu', async clock => {
    await clock.until(.35); await demoClick(account)
    await expect(menu.getByRole('link', { name: 'Mi perfil' })).toBeVisible()
  })
  // Desktop uses a native theme select in the top bar. The account-menu
  // appearance buttons are intentionally hidden above 1024px.
  await page.keyboard.press('Escape')
  await expect(menu.getByRole('link', { name: 'Mi perfil' })).toBeHidden()
  await expect(appearance).toBeVisible()
  await expect(appearance.locator('option')).toHaveCount(3)
  await narrate('appearance', async clock => {
    await clock.until(.24); await pointAt(appearance, 850)
    await clock.until(.68); await appearance.selectOption('light')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  })
  await narrate('restore-theme', async clock => {
    await clock.until(.35); await moveCursor(appearance); await appearance.selectOption('dark')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  })
  await demoClick(account)
  await expect(menu.getByRole('link', { name: 'Mi perfil' })).toBeVisible()
  await narrate('open-profile', async clock => {
    await clock.until(.33); await demoClick(menu.getByRole('link', { name: 'Mi perfil' }))
    await expect(page.getByRole('heading', { name: 'Mi perfil', exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Información personal' })).toBeVisible()
  })
  await narrate('profile-data', async clock => {
    await clock.until(.15); await pointAt(page.getByLabel('Nombre completo'), 550)
    await clock.until(.5); await demoType(page.getByLabel('Celular'), '300 555 0198')
    await expect(page.getByRole('button', { name: 'Guardar datos' })).toBeEnabled()
  })
  await narrate('save-profile', async clock => {
    await clock.until(.38); await demoClick(page.getByRole('button', { name: 'Guardar datos' }))
    await expect(page.getByText('Datos personales actualizados.')).toBeVisible()
  })
  await narrate('profile-photo', async clock => { await clock.until(.3); await pointAt(page.getByRole('heading', { name: 'Fotografía', exact: true }), 800) })
  await narrate('profile-google', async clock => { await clock.until(.3); await pointAt(page.getByRole('heading', { name: 'Cuenta Google' }), 500); await clock.until(.68); await pointAt(page.getByRole('button', { name: 'Cambiar cuenta de Google' }), 500) })
  await narrate('profile-credential', async clock => { await clock.until(.28); await pointAt(page.getByRole('heading', { name: 'Credencial técnica' }), 850) })
  await demoClick(account)
  await narrate('switch-role', async clock => {
    await clock.until(.52); await demoClick(menu.getByRole('button', { name: 'Técnico', exact: true }))
    await expect(page.getByRole('heading', { name: 'Mi resumen', exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Actividad técnica' })).toBeVisible()
  })
  await narrate('technician-summary', async clock => {
    await clock.until(.25); await pointAt(page.getByRole('region', { name: 'Mis indicadores' }), 700)
    await clock.until(.65); await pointAt(page.getByRole('heading', { name: 'Actividad técnica' }), 650)
  })
  await narrate('technician-menu', async clock => {
    await clock.until(.16); await pointAt(nav.getByRole('link', { name: 'Agenda', exact: true }), 450)
    await clock.until(.42); await pointAt(nav.getByRole('link', { name: 'Mis servicios', exact: true }), 450)
    await clock.until(.68); await pointAt(nav.getByRole('link', { name: 'Mi caja', exact: true }), 450)
  })
  await demoClick(account)
  await narrate('session-options', async clock => {
    await clock.until(.26); await pointAt(menu.getByRole('button', { name: 'Cambiar cuenta', exact: true }), 650)
    await clock.until(.65); await pointAt(menu.getByRole('button', { name: 'Cerrar sesión', exact: true }), 650)
  })
  await showOutro(page)
  await narrate('outro', async clock => clock.until(1))
  await page.waitForTimeout(650)
  mkdirSync(resolve(process.cwd(), 'docs-media'), { recursive: true })
  writeFileSync(resolve(process.cwd(), 'docs-media/timeline.json'), JSON.stringify({ ...timeline, durationMs: Date.now() - startedAt }, null, 2) + '\n')
})
