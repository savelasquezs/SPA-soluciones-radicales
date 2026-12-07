import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'
import { ids, setupFinance } from '../fixtures/finance'
import {
  clearCaption, demoClick, demoType, installRecordingUi, loadAudioTimings, loadNarration,
  pointAt, segmentDuration, segmentText, showCaption, showIntro, showOutro,
} from './video-helpers'

const narration = loadNarration(new URL('./receivables.narration.json', import.meta.url))
const timings = loadAudioTimings()

test('video: cartera, crédito, abono, anticipo y anulaciones', async ({ page }) => {
  const finance = await setupFinance(page,'ADMINISTRADOR')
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
  await page.goto('/pagos')
  await expect(page.getByRole('heading',{name:'Pagos y caja'})).toBeVisible()
  await installRecordingUi(page)
  await scene('account', async () => {
    await demoClick(page.getByRole('button',{name:'Negocio de demostración',exact:true}))
    await expect(page.getByRole('heading',{name:'Negocio de demostración'})).toBeVisible()
  })
  const terms = page.getByRole('dialog',{name:'Condiciones de cobro'})
  await scene('terms',async () => {
    await demoClick(page.getByRole('button',{name:'Condiciones',exact:true}))
    const mode = terms.getByRole('combobox',{name:'Modalidad'})
    await pointAt(mode,380)
    await mode.selectOption('CREDITO')
    await demoType(terms.getByLabel('Plazo de pago (días)'),'30')
    await demoClick(terms.getByRole('button',{name:'Guardar',exact:true}))
    await expect(terms).not.toBeVisible()
  })
  await scene('balance',async () => {
    await pointAt(page.getByText(/Saldo por cobrar:/),500)
    await pointAt(page.getByRole('link',{name:'SR-DEMO-011',exact:true}),430)
  })
  const payment = page.getByRole('dialog',{name:'Registrar abono'})
  await scene('allocate',async () => {
    await demoClick(page.getByRole('button',{name:'Registrar abono',exact:true}))
    await pointAt(payment.getByRole('combobox',{name:'Método de pago'}),370)
    await demoType(payment.locator('#pay-' + ids.paid),'30000')
    await demoType(payment.locator('#pay-' + ids.scheduled),'20000')
  })
  await scene('save',async () => {
    await pointAt(payment.getByText(/Total a registrar/),410)
    await demoClick(payment.getByRole('button',{name:'Confirmar pago',exact:true}))
    await expect(payment).not.toBeVisible()
    expect(finance.generated[0]?.monto).toBe(50000)
  })
  const review = page.getByRole('dialog',{name:'Confirmar cobro'})
  await scene('review',async () => {
    await demoClick(page.getByRole('button',{name:'Movimientos',exact:true}))
    await demoClick(page.getByRole('button',{name:'Confirmar',exact:true}))
    await demoClick(review.getByRole('button',{name:'Confirmar',exact:true}))
    await expect(review).not.toBeVisible()
    expect(finance.decisions).toContain('CONFIRMADO')
  })
  const correction = page.getByRole('dialog',{name:'Corregir movimiento'})
  await scene('annul',async () => {
    const row = page.locator('.finance-entry').filter({hasText:'SR-DEMO-011'})
    await demoClick(row.getByRole('button',{name:'Anular',exact:true}))
    await demoType(correction.getByLabel('Motivo u observación'),'Corrección de demostración.')
    await demoClick(correction.getByRole('button',{name:'Confirmar',exact:true}))
    await expect(row.getByText('ANULADO',{exact:true})).toBeVisible()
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
