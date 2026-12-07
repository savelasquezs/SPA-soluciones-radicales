import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'
import { publicToken, setup } from '../fixtures/service-report'
import {
  clearCaption, demoClick, installRecordingUi, loadAudioTimings, loadNarration,
  pointAt, segmentDuration, segmentText, showCaption, showIntro, showOutro,
} from './video-helpers'

const narration = loadNarration(new URL('./service-report.narration.json', import.meta.url))
const timings = loadAudioTimings()

test('video: informe, gráficos, PDF, correo y enlace de lectura', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-09T14:00:00Z'))
  const demo = await setup(page,'ADMINISTRADOR')
  await page.route('https://r2.example.test/**', route => route.fulfill({
    contentType:'image/svg+xml',
    body:'<svg xmlns="http://www.w3.org/2000/svg" width="600" height="240"><rect width="600" height="240" fill="#edf1f4"/><path d="M130 125q60-60 40-75q-28 30 30 62q20 15 65-22q25-20 40 2q20 20 120-18" fill="none" stroke="#284765" stroke-width="5"/><text x="300" y="193" text-anchor="middle" fill="#284765" font-size="18" font-family="sans-serif">Ejemplo de demostración</text></svg>',
  }))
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
  await page.goto('/servicios?tab=history&from=2026-10-09&to=2026-10-09')
  const report = page.getByRole('heading',{name:'Informe técnico de servicio'})
  const link = page.getByRole('link',{name:'Abrir informe de SR-00000008'})
  await expect(link).toBeVisible()
  await installRecordingUi(page)
  await scene('history',async () => {
    await demoClick(link)
    await expect(report).toBeVisible()
  })
  await scene('evidence',async () => {
    await pointAt(page.getByText('Pendiente anterior',{exact:true}).first(),450)
    await pointAt(page.getByRole('img',{name:'Firma del técnico'}),450)
  })
  await scene('trends',async () => {
    const figure = page.getByTestId('mip-compliance-visit-2')
    await pointAt(figure,410)
    await figure.hover()
    await expect(page.getByTestId('mip-compliance-tooltip')).toContainText('80 %')
    await pointAt(page.getByTestId('mip-captures-visit-2'),380)
  })
  await scene('print',async () => {
    const print = page.getByRole('button',{name:'Imprimir / Guardar PDF'})
    await pointAt(print,580)
    await demoClick(print)
    await expect(page.locator('body')).toHaveAttribute('data-report-printed','true')
  })
  const send = page.getByRole('dialog',{name:'Enviar informe'})
  await scene('send',async () => {
    await demoClick(page.getByRole('button',{name:'Enviar informe',exact:true}))
    await pointAt(send.getByText('Certificados incluidos',{exact:true}),620)
  })
  await scene('access', async () => {
    await pointAt(send.getByText(/El correo incluye «Abrir aquí» y un código QR/),650)
    await pointAt(send.getByRole('button',{name:'Enviar informe',exact:true}),500)
  })
  await page.goto('/informe/consulta/' + publicToken)
  await expect(report).toBeVisible()
  await installRecordingUi(page)
  await scene('public', () => pointAt(page.getByRole('button',{name:'Guardar PDF'}),720))
  expect(demo.requests).toHaveLength(0)
  expect(demo.publicHasAuthorization()).toBe(false)
  await showOutro(page)
  await scene('outro')
  await page.waitForTimeout(600)

  mkdirSync(resolve('docs-media'), { recursive: true })
  writeFileSync(resolve('docs-media/timeline.json'), JSON.stringify({
    narration: segments,
    durationMs: Date.now() - startedAt,
  }, null, 2) + '\n')
})
