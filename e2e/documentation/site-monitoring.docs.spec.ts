import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'
import { completedHistory, finding, setup, upcomingHistory } from '../fixtures/site-insights'
import {
  clearCaption, demoClick, installRecordingUi, loadAudioTimings, loadNarration,
  pointAt, segmentDuration, segmentText, showCaption, showIntro, showOutro,
} from './video-helpers'

const narration = loadNarration(new URL('./site-monitoring.narration.json', import.meta.url))
const timings = loadAudioTimings()

test('video: evidencias e historial de seguimiento de la sede', async ({ page }) => {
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
  await setup(page)
  await page.route(/\/api\/admin\/services\/context\?/, async route => {
    const url = new URL(route.request().url())
    const items = [upcomingHistory, completedHistory].filter(record =>
      !url.searchParams.get('estado') || record.estado === url.searchParams.get('estado'))
    await route.fulfill({ json: { items, total: items.length, page: 1, pageSize: 20, pendingCount: 0 } })
  })
  const tabs = page.getByRole('navigation',{name:'Detalle de Sede'})
  await expect(tabs).toBeVisible()
  await installRecordingUi(page)
  await scene('site', () => pointAt(page.getByRole('heading',{name:'Sede de prueba',exact:true}),500))
  const point = page.getByRole('button',{name:'Ver puesto P-01',exact:true})
  await scene('points', async () => {
    await demoClick(tabs.getByRole('button',{name:'Puestos de monitoreo',exact:true}))
    await pointAt(point,580)
  })
  const drawer = page.getByRole('dialog',{name:'Puesto P-01',exact:true})
  await scene('reviews', async () => {
    await demoClick(point)
    await expect(drawer.getByRole('heading',{name:'Historial de revisiones',exact:true})).toBeVisible()
    await pointAt(drawer.getByRole('heading',{name:'Historial de revisiones',exact:true}),620)
  })
  const viewer = page.locator('dialog.evidence-dialog')
  await scene('photo', async () => {
    await demoClick(drawer.getByRole('button',{name:'Fotos (2)',exact:true}))
    await expect(viewer.locator('img')).toBeVisible()
    await demoClick(viewer.getByRole('button',{name:'Ampliar zoom'}))
  })
  const detail = page.getByRole('dialog',{name:'Detalle del hallazgo'})
  await scene('findings', async () => {
    await page.keyboard.press('Escape')
    await expect(viewer).not.toBeVisible()
    await page.keyboard.press('Escape')
    await expect(drawer).not.toBeVisible()
    await demoClick(tabs.getByRole('button',{name:'Hallazgos',exact:true}))
    await demoClick(page.getByRole('button',{name:finding.description,exact:true}))
    await expect(detail).toBeVisible()
  })
  await scene('finding-detail', async () => {
    await pointAt(detail.getByText(finding.recommendation),550)
    await demoClick(detail.getByRole('button',{name:'Fotos de apertura (1)'}))
    await expect(viewer.locator('img')).toBeVisible()
  })
  await scene('history', async () => {
    await page.keyboard.press('Escape')
    await expect(viewer).not.toBeVisible()
    await page.keyboard.press('Escape')
    await expect(detail).not.toBeVisible()
    await demoClick(tabs.getByRole('button',{name:'Historial de servicios',exact:true}))
    const filter = page.locator('#site-services-status')
    await pointAt(filter,460)
    await filter.selectOption('FINALIZADO')
    await expect(page.locator('.svc-contextual-history .svc-table tbody tr')).toHaveCount(1)
    await expect(page.getByRole('link',{name:'Abrir informe de SR-00000024'})).toBeVisible()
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
