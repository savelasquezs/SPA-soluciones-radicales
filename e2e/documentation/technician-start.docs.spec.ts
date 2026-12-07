import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'
import { setup, summary } from '../fixtures/technician-services'
import {
  clearCaption, demoClick, installRecordingUi, loadAudioTimings, loadNarration,
  pointAt, segmentDuration, segmentText, showCaption, showIntro, showOutro,
} from './video-helpers'

const narration = loadNarration(new URL('./technician-start.narration.json', import.meta.url))
const timings = loadAudioTimings()

test('video: agenda técnica, preparación, copia local e inicio', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-07T15:30:00Z'))
  const api = await setup(page)
  await page.route('https://api.example.test/api/technician/services/agenda?*', route =>
    route.request().method() === 'OPTIONS'
      ? route.fulfill({status:204})
      : route.fulfill({json:[summary()]}))
  const startedAt = Date.now()
  const segments: Array<{id: string; startMs: number}> = []
  async function scene(id: string, action: () => Promise<unknown> = async () => {}) {
    const startMs = Date.now() - startedAt
    segments.push({ id, startMs })
    await showCaption(page, segmentText(narration, id))
    await page.waitForTimeout(450)
    await action()
    const remaining = startMs + segmentDuration(narration, timings, id) + 450 - (Date.now() - startedAt)
    if (remaining > 0) await page.waitForTimeout(remaining)
    await clearCaption(page)
  }

  await showIntro(page, narration)
  await scene('intro')
  await page.goto('/agenda')
  await expect(page.getByRole('heading',{name:'Mi agenda',exact:true})).toBeVisible()
  await installRecordingUi(page)
  await scene('agenda', () => pointAt(page.getByRole('button',{name:'Ver servicio'}),620))
  await scene('pending', async () => {
    await demoClick(page.getByRole('link',{name:'Mis servicios',exact:true}))
    await expect(page.getByRole('heading',{name:'Mis servicios',exact:true})).toBeVisible()
    await pointAt(page.locator('[aria-label="Preparado en este celular"]'),620)
  })
  await scene('contact', async () => {
    await demoClick(page.getByRole('button',{name:'Ver servicio'}))
    await pointAt(page.getByText('Contacto Laureles',{exact:true}),650)
  })
  await scene('products', async () => {
    await demoClick(page.getByText('Productos previstos (1)',{exact:true}))
    await pointAt(page.getByText('Gel insecticida',{exact:true}),650)
  })
  const start = page.getByRole('button',{name:'Iniciar servicio',exact:true})
  await scene('offline', async () => {
    await page.evaluate(() => {
      Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false})
      window.dispatchEvent(new Event('offline'))
    })
    await pointAt(page.getByText('Sin conexión · copia local'),650)
    await expect(start).toBeDisabled()
  })
  await scene('start', async () => {
    await page.evaluate(() => {
      Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>true})
      window.dispatchEvent(new Event('online'))
    })
    await expect(start).toBeEnabled()
    await demoClick(start)
    await expect(page.getByRole('button',{name:/^Cambiar área/})).toBeVisible()
    expect(api.starts).toHaveLength(1)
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
