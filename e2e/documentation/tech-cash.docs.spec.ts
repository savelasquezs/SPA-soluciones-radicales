import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'
import { setupFinance } from '../fixtures/finance'
import { ids, setup } from '../fixtures/technician-services'
import {
  clearCaption, demoClick, demoType, installRecordingUi, loadAudioTimings, loadNarration,
  pointAt, segmentDuration, segmentText, showCaption, showIntro, showOutro,
} from './video-helpers'

const narration = loadNarration(new URL('./tech-cash.narration.json', import.meta.url))
const timings = loadAudioTimings()

test('video: cobro técnico, comprobante de transferencia y saldo de caja', async ({ page }) => {
  await setup(page,false,false,'FINALIZADO')
  const finance = await setupFinance(page,'TECNICO',false)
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
  await page.goto('/servicios/' + ids.service + '/trabajo/revision')
  await expect(page.getByRole('heading',{name:'Trabajo completado'})).toBeVisible()
  await installRecordingUi(page)
  const report = page.getByRole('dialog',{name:'Reportar cobro'})
  await scene('report',async () => {
    await demoClick(page.getByRole('button',{name:'Reportar cobro',exact:true}))
    await pointAt(report.getByText(/Saldo aún cobrable/),640)
  })
  await scene('pending',async () => {
    await demoType(report.getByLabel('Monto (COP)'), '35000')
    await demoClick(report.getByRole('button',{name:'Reportar pago',exact:true}))
    await expect(report).not.toBeVisible()
    expect(finance.reports[1]?.estado).toBe('PENDIENTE')
  })
  await scene('cash',async () => {
    await demoClick(page.getByRole('link',{name:'Mi caja',exact:true}))
    await expect(page.getByRole('heading',{name:'Mi caja',exact:true})).toBeVisible()
    await pointAt(page.getByText('Pendiente por entregar',{exact:true}),550)
  })
  await scene('proof',async () => {
    const transfer = page.locator('.cash-entry').filter({hasText:'Transferencia'})
    const encoded = await page.evaluate(() => {
      const canvas=document.createElement('canvas')
      canvas.width=520
      canvas.height=390
      const ctx=canvas.getContext('2d')!
      ctx.fillStyle='#fffefa'
      ctx.fillRect(0,0,520,390)
      ctx.fillStyle='#26445e'
      ctx.font='25px sans-serif'
      ctx.fillText('COMPROBANTE DE DEMOSTRACIÓN',16,100)
      ctx.font='20px sans-serif'
      ctx.fillText('Importe de ejemplo · 25 000 COP',20,178)
      ctx.fillText('Sin validez bancaria',20,235)
      return canvas.toDataURL('image/png').split(',')[1]!
    })
    await transfer.locator('input[type="file"]:not([capture])').setInputFiles({
      name:'comprobante-demo.png',mimeType:'image/png',buffer:Buffer.from(encoded,'base64'),
    })
    const upload = transfer.getByRole('button', { name: 'Subir', exact: true })
    await expect(upload).toBeEnabled()
    const [updated] = await Promise.all([
      page.waitForResponse(response => new URL(response.url()).pathname.endsWith('/proof')
        && response.request().method() === 'POST'),
      demoClick(upload),
    ])
    expect(updated.ok()).toBe(true)
    await expect(transfer.getByRole('button',{name:'Ver comprobante'})).toBeVisible()
  })
  await scene('delivery',async () => {
    await pointAt(page.getByText('Entregado hoy',{exact:true}),520)
    await pointAt(page.getByText('Pendiente por entregar',{exact:true}),520)
  })
  await page.unrouteAll({ behavior: 'wait' })
  const administration = await setupFinance(page, 'ADMINISTRADOR')
  await page.goto('/pagos')
  await expect(page.getByRole('heading', { name: 'Pagos y caja' })).toBeVisible()
  await installRecordingUi(page)
  const cashDelivery = page.getByRole('dialog', { name: 'Recibir dinero del técnico' })
  await scene('receive', async () => {
    await demoClick(page.getByRole('button', { name: 'Caja por técnico' }))
    await demoClick(page.getByRole('button', { name: 'Recibir dinero' }))
    await demoType(cashDelivery.getByLabel('Efectivo recibido (COP)'), '40000')
    await demoType(cashDelivery.getByLabel('Observación (opcional)'), 'Entrega parcial de demostración')
  })
  await scene('confirm-delivery', async () => {
    await demoClick(cashDelivery.getByRole('button', { name: 'Registrar entrega' }))
    await showCaption(page, segmentText(narration, 'confirm-delivery'))
    expect(administration.deliveries.at(-1)?.monto).toBe(40000)
    const technician = page.getByRole('row').filter({ hasText: 'Técnico de demostración' })
    await expect(technician).toContainText(/60[.,]000/)
    await pointAt(page.getByText('Entrega parcial de demostración', { exact: true }), 520)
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
