import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'
import { ids, setup } from '../fixtures/technician-services'
import {
  clearCaption, demoClick, demoType, installRecordingUi, loadAudioTimings, loadNarration,
  pointAt, segmentDuration, segmentText, showCaption, showIntro, showOutro,
} from './video-helpers'

const narration = loadNarration(new URL('./monitoring.narration.json', import.meta.url))
const timings = loadAudioTimings()

test('video: instalación, captura y revisión de puestos de monitoreo', async ({ page }) => {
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
  await page.getByRole('button',{name:'Iniciar servicio'}).click()
  await expect(page.getByRole('button',{name:/^Cambiar área/})).toBeVisible()
  await installRecordingUi(page)
  const points = page.locator('.workspace-panel[aria-labelledby="points-title"]')
  const form = points.locator('form')
  await scene('points', async () => {
    await demoClick(page.locator('.area-tabs').getByRole('button',{name:/Puestos/}))
    await demoClick(points.locator('.workspace-panel__actions').getByRole('button',{name:'Agregar puesto'}))
  })
  await scene('create', async () => {
    const trap = form.getByRole('combobox',{name:'Trampa'})
    await pointAt(trap,490)
    await trap.selectOption('TRAMPA_ADHESIVA')
    await demoType(form.getByLabel('Ubicación (opcional)'),'Junto a la puerta')
  })
  await scene('installed', async () => {
    await demoClick(form.getByRole('button',{name:'Agregar puesto'}))
    await expect.poll(()=>api.deviceCreations.length).toBe(1)
    await expect(points.getByText('Puesto 2',{exact:true})).toBeVisible()
    await pointAt(points.getByText('Instalado',{exact:true}),520)
  })
  await scene('review', async () => {
    await demoClick(points.getByRole('button',{name:/Puesto D-01/}))
    const state = points.getByRole('combobox',{name:'Estado observado'})
    await pointAt(state,410)
    await state.selectOption('DANADO')
  })
  await scene('captures', () => demoType(points.getByRole('spinbutton',{name:'Cantidad · Cucaracha'}),'4'))
  await scene('proof', async () => {
    const base64 = await page.evaluate(() => {
      const canvas=document.createElement('canvas')
      canvas.width=640
      canvas.height=480
      const ctx=canvas.getContext('2d')!
      ctx.fillStyle='#ede6d7'
      ctx.fillRect(0,0,640,480)
      ctx.fillStyle='#705a41'
      ctx.fillRect(105,128,390,170)
      ctx.fillStyle='#dab353'
      ctx.fillRect(140,160,236,95)
      ctx.fillRect(395,170,60,86)
      ctx.fillStyle='#23344a'
      ctx.font='22px sans-serif'
      ctx.fillText('Trampa de demostración · Base desprendida',28,402)
      return canvas.toDataURL('image/png').split(',')[1]!
    })
    await points.locator('input[type="file"]:not([capture])').setInputFiles({
      name:'trampa-demo.png',mimeType:'image/png',buffer:Buffer.from(base64,'base64'),
    })
    await demoClick(points.locator('details.device-notes > summary'))
    await demoType(points.getByLabel('Observaciones del puesto'),'Base desprendida')
  })
  await scene('save', async () => {
    await page.evaluate(() => {
      Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false})
      window.dispatchEvent(new Event('offline'))
    })
    await demoClick(points.getByRole('button',{name:'Guardar puesto de monitoreo'}))
    await pointAt(points.getByText('Guardado local',{exact:true}),620)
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
