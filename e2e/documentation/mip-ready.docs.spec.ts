import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'
import { ids, setup } from '../fixtures/technician-services'
import {
  clearCaption, demoClick, demoType, installRecordingUi, loadAudioTimings, loadNarration,
  pointAt, segmentDuration, segmentText, showCaption, showIntro, showOutro,
} from './video-helpers'

const narration = loadNarration(new URL('./mip-ready.narration.json', import.meta.url))
const timings = loadAudioTimings()

test('video: recorrido, revisión MIP, observaciones y área sin acceso', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-07T15:30:00Z'))
  const api = await setup(page)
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
  await page.getByRole('button',{name:'Iniciar servicio',exact:true}).click()
  const area = page.getByRole('button',{name:/^Cambiar área/})
  const areaDialog = page.getByRole('dialog',{name:'Cambiar de área'})
  async function chooseArea(name: 'Cocina' | 'Bodega') {
    await demoClick(area)
    await demoClick(areaDialog.getByRole('button',{name:new RegExp(name)}))
  }
  await expect(area).toBeVisible()
  await installRecordingUi(page)
  await scene('route', async () => {
    await demoClick(area)
    await demoClick(areaDialog.getByRole('button',{name:/Ordenar áreas/i}))
    await demoClick(page.getByRole('button',{name:'Bajar Cocina'}))
  })
  await scene('area', async () => {
    await demoClick(page.getByRole('button',{name:'Aplicar orden'}))
    expect(api.orders.at(-1)).toMatchObject({areaIds:[ids.area2,ids.area]})
    await chooseArea('Cocina')
  })
  await scene('evaluate', async () => {
    await demoClick(page.getByRole('button',{name:'Cumple parcialmente'}))
    await expect(page.getByRole('button',{name:'Cumple parcialmente'})).toHaveAttribute('aria-pressed','true')
  })
  await scene('note', async () => {
    const details = page.getByRole('button',{name:'Fotos y observación',exact:true})
    if (await details.getAttribute('aria-expanded')==='false') await demoClick(details)
    const observation = page.getByRole('textbox',{name:'Observación',exact:true})
    await demoType(observation,'Limpieza parcial en la zona de trabajo.')
    await demoClick(page.getByRole('button',{name:'Guardar',exact:true}))
    await expect.poll(()=>api.evaluations.at(-1)?.observation).toBe('Limpieza parcial en la zona de trabajo.')
  })
  const blocked = page.getByRole('dialog',{name:'No fue posible acceder al Área'})
  await scene('blocked', async () => {
    await chooseArea('Bodega')
    await page.evaluate(() => {
      Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false})
      window.dispatchEvent(new Event('offline'))
    })
    await demoClick(page.getByRole('button',{name:'Registrar área sin acceso'}))
    await demoType(blocked.getByLabel('Motivo'),'La puerta estaba cerrada.')
    const encoded = await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = 640
      canvas.height = 480
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#dfd6c7'
      ctx.fillRect(0,0,640,480)
      ctx.fillStyle = '#675849'
      ctx.fillRect(170,35,290,400)
      ctx.fillStyle = '#343e4c'
      ctx.fillRect(185,50,260,385)
      ctx.fillStyle = '#a69568'
      ctx.fillRect(397,265,26,9)
      ctx.fillStyle = '#eee7d8'
      ctx.font = '21px sans-serif'
      ctx.fillText('Evidencia de demostración',195,396)
      return canvas.toDataURL('image/png').split(',')[1]!
    })
    await blocked.locator('input[type="file"]:not([capture])').setInputFiles({
      name: 'acceso-bodega-demo.png', mimeType: 'image/png', buffer: Buffer.from(encoded,'base64'),
    })
    await expect(blocked.getByRole('button',{name:'Ver fotografía 1'})).toBeVisible()
  })
  await scene('saved', async () => {
    await demoClick(blocked.getByRole('button',{name:'Guardar Área sin acceso'}))
    await demoClick(page.getByRole('button',{name:'Permanecer en esta Área'}))
    await expect(page.getByText('Área sin acceso',{exact:true})).toBeVisible()
    await expect(page.getByText('1 fotografía(s) guardada(s)')).toBeVisible()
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
