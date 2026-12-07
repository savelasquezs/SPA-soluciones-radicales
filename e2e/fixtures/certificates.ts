import { expect, type Page } from '@playwright/test'
import { PDFDocument } from 'pdf-lib'
import type { CertificateContext, CertificateSettings, GenerateCertificateInput, SendCertificatesInput } from '../../src/types/certificates'

export const id = '11111111-1111-4111-8111-111111111111'
export const vehicle = '22222222-2222-4222-8222-222222222222'
const templatePath = `clients/establishment-templates/${id}-base.docx`
const profile = { id, nombreCompleto: 'Admin de prueba', correoGoogle: 'admin@example.test', esAdmin: true, esTecnico: false, rolActivo: 'ADMINISTRADOR', requiereSeleccionRol: false }
export async function setup(page: Page, options: { empty?: boolean; unavailable?: boolean; generationFailure?: boolean; sendUnknown?: boolean; expiredPdf?: boolean } = {}) {
  const recorded = { generations: [] as GenerateCertificateInput[], mails: [] as SendCertificatesInput[], contextCalls: 0, settingsSaves: 0 }
  const settings: CertificateSettings = { converterReady: !options.unavailable, templates: [
    { type: 'ESTABLECIMIENTO', storagePath: options.empty ? null : templatePath, fileName: options.empty ? null : 'base.docx', revision: options.empty ? null : id },
    { type: 'VEHICULO', storagePath: null, fileName: null, revision: null },
  ] }
  const context: CertificateContext = { serviceId: id, solicitud: 'SS-PRUEBA-123', clientName: 'Negocio de prueba', siteName: 'Sede de prueba', recipients: ['uno@example.test', 'dos@example.test'], vehicles: [{ id: vehicle, placa: 'ABC-123' }], documents: [], availability: { ESTABLECIMIENTO: { available: true, reason: null, templateSource: 'GLOBAL' }, VEHICULO: { available: true, reason: null, templateSource: 'GLOBAL' } } }
  if (options.expiredPdf) context.documents = [{
    id, type: 'ESTABLECIMIENTO', vehicleId: null, label: 'Establecimiento',
    storagePath: `certificates/${id}/${id}/expired.pdf`,
    issuedOn: '2025-01-31', expiresOn: '2025-03-31', pdfAvailable: false,
  }]
  const pdf = await PDFDocument.create()
  const document = pdf.addPage()
  document.drawText('SOLUCIONES RADICALES', {x:70,y:710,size:24})
  document.drawText('PRUEBA - SIN VALIDEZ', {x:70,y:655,size:21})
  document.drawText('Sede de demostracion', {x:70,y:615,size:16})
  const pdfBytes = Buffer.from(await pdf.save())
  await page.route('**/get-session', async (route) => route.fulfill({ json: {
    session: { id: 'session', userId: 'auth-1', token: 'e2e-token', expiresAt: '2099-01-01T00:00:00.000Z', createdAt: '2026-10-04T00:00:00.000Z', updatedAt: '2026-10-04T00:00:00.000Z' },
    user: { id: 'auth-1', name: 'Admin de prueba', email: 'admin@example.test', emailVerified: true, createdAt: '2026-10-04T00:00:00.000Z', updatedAt: '2026-10-04T00:00:00.000Z' },
  } }))
  await page.route('https://storage.example.test/**', async (route) => route.fulfill({ status: 200, body: '' }))
  await page.route('https://api.example.test/api/**', async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204 })
    if (path === '/api/session') return route.fulfill({ json: profile })
    if (path === '/api/clients') return route.fulfill({ json: url.searchParams.get('active') === 'false' ? [] : [{ id, nombre: 'Negocio de prueba', nit: '900', tipoCliente: 'NEGOCIO', activo: true, version: 1, sedesCount: 1, correos: [], vigenciaCertificadoMeses: 2 }] })
    if (path === `/api/clients/${id}/sites`) return route.fulfill({ json: [{ id, clientId: id, nombre: 'Sede de prueba', direccion: 'Dirección de prueba', tipoSede: 'NEGOCIO', activo: true, version: 1, valorServicio: 1, areasCount: 0, formulariosCount: 0, correos: [], formulariosAplicablesIds: [] }] })
    if (path === '/api/certificates/settings') return route.fulfill({ json: settings })
    if (path.startsWith('/api/certificates/templates/')) {
      recorded.settingsSaves++
      const input = route.request().postDataJSON() as { storagePath: string }
      settings.templates[0] = { type: 'ESTABLECIMIENTO', storagePath: input.storagePath, revision: id, fileName: 'nueva.docx' }
      return route.fulfill({ json: settings.templates[0] })
    }
    if (path === '/api/files/master/upload-url') return route.fulfill({ json: { storagePath: templatePath, url: 'https://storage.example.test/upload', contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' } })
    if (path === '/api/files/master/delete') return route.fulfill({ status: 204 })
    if (path === '/api/certificates/preview') return route.fulfill({ contentType: 'application/pdf', body: pdfBytes })
    if (path === '/api/certificates/services') return route.fulfill({ json: { items: [{ id, solicitud: 'SS-PRUEBA-123', fecha: '2026-01-31' }], page: 1, hasMore: false } })
    if (path === `/api/certificates/services/${id}/context`) { recorded.contextCalls++; return route.fulfill({ json: context }) }
    if (path === '/api/certificates/generate') {
      const input = route.request().postDataJSON() as GenerateCertificateInput
      recorded.generations.push(input)
      if (options.generationFailure && recorded.generations.length === 1) return route.fulfill({ status: 502, json: { error: 'No fue posible convertir el Word. Inténtalo de nuevo.' } })
      context.documents = [{ id, type: input.type, vehicleId: input.type === 'VEHICULO' ? vehicle : null, label: input.type === 'VEHICULO' ? 'ABC-123' : 'Establecimiento', storagePath: `certificates/${id}/${id}/${recorded.generations.length}.pdf`, issuedOn: '2026-01-31', expiresOn: '2026-03-31' }]
      return route.fulfill({ status: 201, json: { documents: context.documents } })
    }
    if (path === '/api/certificates/send') {
      recorded.mails.push(route.request().postDataJSON() as SendCertificatesInput)
      if (options.sendUnknown) return route.fulfill({ status: 502, json: { error: 'Entrega no confirmada. Revisa Gmail.', code: 'EMAIL_DELIVERY_UNKNOWN' } })
      return route.fulfill({ json: { sent: true, messageId: 'test-only-gmail' } })
    }
    if (path.endsWith('/read-url')) return route.fulfill({ json: { url: 'https://storage.example.test/file.pdf' } })
    return route.fulfill({ status: 404, json: { error: `Mock missing: ${path}` } })
  })
  await page.goto('/configuracion/certificados')
  await expect(page.getByRole('heading', { name: 'Certificados', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Establecimiento', exact: true })).toBeVisible()
  return recorded
}
export async function chooseService(page: Page) {
  await page.getByRole('button', { name: 'Generar y enviar', exact: true }).click()
  await page.getByLabel('Negocio', { exact: true }).selectOption(id)
  await page.getByLabel('Sede', { exact: true }).selectOption(id)
  await page.getByLabel('Servicio finalizado', { exact: true }).selectOption(id)
  await expect(page.getByRole('button', { name: 'Generar PDF', exact: true })).toBeEnabled()
}
