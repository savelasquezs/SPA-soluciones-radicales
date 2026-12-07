import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'
import { ids, setup } from '../fixtures/technician-services'
import {
  clearCaption, demoClick, installRecordingUi, loadAudioTimings, loadNarration,
  pointAt, segmentDuration, segmentText, showCaption, showIntro, showOutro,
} from './video-helpers'

const narration = loadNarration(new URL('./simple-visits.narration.json', import.meta.url))
const timings = loadAudioTimings()

test('video: visitas de refuerzo y residenciales', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-07T15:30:00Z'))
  await setup(page, false, false, 'PROGRAMADO', 'REFUERZO')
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
  async function openResidential(state: 'PROGRAMADO' | 'FINALIZADO') {
    // Limpia el almacenamiento de este contexto ficticio al pasar al siguiente ejemplo.
    await page.goto('/logo-dark.png')
    await page.evaluate(async () => {
      for (const {name} of await indexedDB.databases()) if (name) {
        await new Promise<void>((resolve, reject) => {
          const drop = indexedDB.deleteDatabase(name)
          drop.onsuccess = () => resolve()
          drop.onerror = () => reject(drop.error)
        })
      }
    })
    await page.unrouteAll({behavior:'wait'})
    await setup(page, false, false, state, 'PRINCIPAL', false, true)
    await page.goto('/servicios/' + ids.service + '/trabajo' + (state==='FINALIZADO' ? '/revision' : ''))
    await installRecordingUi(page)
  }

  await showIntro(page, narration)
  await scene('intro')
  await page.goto('/servicios')
  await expect(page.getByRole('button',{name:'Ver servicio'})).toContainText('Refuerzo')
  await installRecordingUi(page)
  await scene('ref', () => demoClick(page.getByRole('button',{name:'Ver servicio'})))
  const review = page.getByRole('heading',{name:'Revisión y cierre',exact:true})
  const start = page.getByRole('button',{name:'Iniciar servicio',exact:true})
  await scene('products', async () => {
    await demoClick(page.getByText('Productos previstos (1)',{exact:true}))
    await pointAt(page.getByText('Gel insecticida',{exact:true}),550)
  })
  await scene('start-ref', async () => {
    await demoClick(start)
    await expect(review).toBeVisible()
    await expect(page.getByText('Servicio de refuerzo')).toBeVisible()
    await expect(page.getByRole('heading',{name:'Estado por Área'})).toHaveCount(0)
  })
  await openResidential('PROGRAMADO')
  await scene('home', async () => {
    await pointAt(page.getByText('Calle 10 # 20-30, Medellín',{exact:true}).first(),620)
    await demoClick(start)
    await expect(review).toBeVisible()
  })
  await scene('close-home', async () => {
    await expect(page.getByRole('heading',{name:'Estado por Área'})).toHaveCount(0)
    await pointAt(page.getByRole('button',{name:'Firmar',exact:true}).first(),540)
    await pointAt(page.getByRole('button',{name:'Firmar',exact:true}).last(),540)
  })
  await openResidential('FINALIZADO')
  await scene('completed', async () => {
    await expect(page.getByRole('heading',{name:'Trabajo completado'})).toBeVisible()
    await expect(page.getByRole('button',{name:'Enviar informe'})).toHaveCount(0)
    await pointAt(page.getByRole('button',{name:'Reportar cobro'}),640)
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
