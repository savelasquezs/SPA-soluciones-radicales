import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'
import { setupSiteDemo } from './client-video-fixtures'
import {
  clearCaption, demoClick, demoType, installRecordingUi, loadAudioTimings, loadNarration,
  pointAt, segmentDuration, segmentText, showCaption, showIntro, showOutro,
} from './video-helpers'

const narration = loadNarration(new URL('./integrations.narration.json', import.meta.url))
const timings = loadAudioTimings()

test('video: estado de Google y prueba controlada de Gmail', async ({ page }) => {
  await setupSiteDemo(page)
  let connected = false
  await page.route('https://api.example.test/api/{google/**,email/test}', async route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204 })
    switch (new URL(route.request().url()).pathname) {
      case '/api/google/status':
        return route.fulfill({ json: {
          connected, email: 'empresa@example.test', needsReauthorization: !connected,
        } })
      case '/api/google/authorization-url': {
        const returnUrl = new URL(route.request().postDataJSON().returnUrl)
        expect(returnUrl.pathname).toBe('/integraciones')
        returnUrl.searchParams.set('google', 'connected')
        connected = true
        return route.fulfill({ json: { authorizationUrl: returnUrl.toString() } })
      }
      case '/api/email/test':
        expect(route.request().postDataJSON()).toMatchObject({ to: 'pruebas@example.test' })
        return route.fulfill({ json: { sent: true, messageId: 'demo-message' } })
      default:
        return route.fulfill({ status: 404 })
    }
  })

  const startedAt = Date.now()
  const segments: Array<{id: string; startMs: number}> = []
  async function scene(id: string, action: () => Promise<unknown> = async () => {}) {
    const startMs = Date.now() - startedAt
    segments.push({ id, startMs })
    await showCaption(page, segmentText(narration, id))
    await page.waitForTimeout(500)
    await action()
    const remaining = startMs + segmentDuration(narration, timings, id) + 450 - (Date.now() - startedAt)
    if (remaining > 0) await page.waitForTimeout(remaining)
    await clearCaption(page)
  }

  await showIntro(page, narration)
  await scene('intro')
  await page.goto('/configuracion')
  await expect(page.getByRole('heading', { name: 'Configuración', exact: true })).toBeVisible()
  await installRecordingUi(page)
  await scene('open', async () => {
    await demoClick(page.getByRole('link', { name: /Integraciones/ }))
    await expect(page.getByText('Autorización vencida', { exact: true })).toBeVisible()
  })
  const authorize = page.getByRole('button', { name: 'Volver a autorizar' })
  await scene('status', async () => {
    await pointAt(page.getByText('Autorización vencida', { exact: true }))
    await pointAt(authorize)
  })
  await scene('authorize', async () => {
    await demoClick(authorize)
    await expect(page.getByText('Conectada', { exact: true })).toBeVisible()
    await installRecordingUi(page)
    await showCaption(page, segmentText(narration, 'authorize'))
  })
  await scene('connected', () => pointAt(page.getByText('Conectada', { exact: true })))
  await scene('calendar', () => pointAt(page.getByText(/Gmail y Calendar de la cuenta empresarial/)))
  await scene('recipient', () => demoType(page.getByRole('textbox', { name: 'Destinatario' }), 'pruebas@example.test'))
  await scene('message', async () => {
    await pointAt(page.getByRole('textbox', { name: 'Asunto' }))
    await demoType(page.getByRole('textbox', { name: 'Mensaje' }), 'Demostración del manual.')
  })
  await scene('send', async () => {
    await demoClick(page.getByRole('button', { name: 'Enviar prueba' }))
    await expect(page.getByText('Correo de prueba enviado por Gmail')).toBeVisible()
  })
  await showOutro(page)
  await scene('outro')
  await page.waitForTimeout(600)

  mkdirSync(resolve('docs-media'), { recursive: true })
  writeFileSync(resolve('docs-media/timeline.json'), JSON.stringify({
    narration: segments,
    durationMs: Date.now() - startedAt,
  }, null, 2) + '\n')
})
