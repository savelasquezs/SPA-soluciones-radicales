import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'
import { ids, setup } from '../fixtures/technician-services'
import {
  clearCaption, demoClick, demoType, installRecordingUi, loadAudioTimings, loadNarration,
  pointAt, segmentDuration, segmentText, showCaption, showIntro, showOutro,
} from './video-helpers'

const narration = loadNarration(new URL('./tech-findings.narration.json', import.meta.url))
const timings = loadAudioTimings()

test('video: alta, evidencia y cierre local de un hallazgo', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-07T15:30:00Z'))
  await setup(page, true)
  const photo = async () => {
    const encoded = await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = 640
      canvas.height = 480
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#dcd6c9'
      ctx.fillRect(0,0,640,480)
      ctx.fillStyle = '#a8a292'
      ctx.fillRect(0,345,640,135)
      ctx.fillStyle = '#342d26'
      ctx.fillRect(210,90,36,253)
      ctx.fillStyle = '#303845'
      ctx.font = '22px sans-serif'
      ctx.fillText('Demostración · abertura',290,385)
      return canvas.toDataURL('image/png').split(',')[1]!
    })
    return {name: 'apertura-demo.png',mimeType:'image/png',buffer:Buffer.from(encoded,'base64')}
  }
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
  await page.goto('/servicios/' + ids.service + '/trabajo')
  await page.getByRole('button',{name:'Iniciar servicio'}).click()
  await expect(page.getByRole('button',{name:/^Cambiar área/})).toBeVisible()
  await page.evaluate(() => {
    Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false})
    window.dispatchEvent(new Event('offline'))
  })
  await installRecordingUi(page)
  const area = page.getByRole('button',{name:/^Cambiar área/})
  const areaDialog = page.getByRole('dialog',{name:'Cambiar de área'})
  async function chooseArea(name: 'Cocina' | 'Bodega') {
    await demoClick(area)
    await demoClick(areaDialog.getByRole('button',{name:new RegExp(name)}))
  }
  const criterion = page.locator('.criterion-card').first()
  await scene('open', async () => {
    await chooseArea('Bodega')
    await demoClick(criterion.getByRole('button',{name:'Fotos y observación',exact:true}))
  })
  await scene('describe', async () => {
    await demoType(criterion.getByRole('textbox',{name:'Observación',exact:true}),'Grieta junto a la repisa. Se recomienda sellar el paso.')
    await criterion.locator('input[type="file"]:not([capture])').setInputFiles(await photo())
    await expect(criterion.locator('.criterion-photo-count')).toContainText('1/5')
  })
  await scene('save', async () => {
    await demoClick(criterion.getByRole('button',{name:'No cumple',exact:true}))
    await demoClick(criterion.getByRole('button',{name:'Guardar',exact:true}))
    await pointAt(criterion.getByText('Guardado local',{exact:true}),630)
  })
  const previous = page.getByRole('button',{name:'Ver hallazgo anterior',exact:true})
  const review = page.getByRole('dialog',{name:'Hallazgo anterior'})
  await scene('follow-up', async () => {
    await chooseArea('Cocina')
    await demoClick(previous)
    await expect(review.getByText('Abertura junto al muro',{exact:true})).toBeVisible()
    await demoClick(review.getByRole('button',{name:'En proceso',exact:true}))
    await expect(page.locator('.previous-finding small')).toContainText('En proceso')
  })
  await scene('close', async () => {
    await demoClick(previous)
    await demoClick(review.getByRole('button',{name:'Resuelto',exact:true}))
    const confirmation = page.getByRole('dialog',{name:'¿Marcar como resuelto?'})
    await demoClick(confirmation.getByRole('button',{name:'Confirmar resolución'}))
    await expect(previous).toHaveCount(0)
  })
  await scene('confirm', () => pointAt(page.getByRole('heading',{name:'Criterios',exact:true}),600))
  await showOutro(page)
  await scene('outro')
  await page.waitForTimeout(600)

  mkdirSync(resolve('docs-media'), { recursive: true })
  writeFileSync(resolve('docs-media/timeline.json'), JSON.stringify({
    narration: segments,
    durationMs: Date.now() - startedAt,
  }, null, 2) + '\n')
})
