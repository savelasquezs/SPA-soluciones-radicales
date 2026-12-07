import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import TechnicianDeviceReviewEditor from '@/components/domain/services/TechnicianDeviceReviewEditor.vue'
import type { TechnicianDevice } from '@/types/technicianServices'

const device: TechnicianDevice = {
  id: '10000000-0000-4000-8000-000000000001',
  dispositivoId: '10000000-0000-4000-8000-000000000002',
  numero: 'D-01',
  ubicacion: 'Bajo mesón',
  tipoCodigo: 'TRAMPA_ADHESIVA',
  tipoNombre: 'Trampa adhesiva',
  clasificacion: 'RASTREROS',
  plagas: [{ codigo: 'CUCARACHA', nombre: 'Cucaracha' }, { codigo: 'HORMIGA', nombre: 'Hormiga' }],
  estadoAnterior: 'ACTIVO',
  creadoDuranteServicio: false,
  revisado: false,
  revision: null,
}

describe('TechnicianDeviceReviewEditor', () => {
  it('records only pests that were actually evidenced and requires a photo for a new damaged state', async () => {
    const wrapper = mount(TechnicianDeviceReviewEditor, { props: { device, mutation: null, editable: true, syncing: false, expanded: true } })
    const cockroach = wrapper.get<HTMLInputElement>('input[aria-label="Cantidad · Cucaracha"]')
    const ant = wrapper.get<HTMLInputElement>('input[aria-label="Cantidad · Hormiga"]')
    expect(cockroach.element.value).toBe('')
    expect(ant.element.value).toBe('')
    await wrapper.get('select').setValue('DANADO')
    const draftsBeforePest = wrapper.emitted('draft') ?? []
    await cockroach.trigger('focus')
    const draftsAfterPest = wrapper.emitted('draft') ?? []
    expect(draftsAfterPest).toHaveLength(draftsBeforePest.length)
    const latestDraft = draftsAfterPest[draftsAfterPest.length - 1]!
    expect((latestDraft[0] as { capturas: unknown[] }).capturas).toEqual([])
    await cockroach.setValue('3')
    await ant.setValue('2')
    await wrapper.findAll('button').find(button => button.text() === 'Guardar puesto de monitoreo')!.trigger('click')
    expect(wrapper.text()).toContain('Adjunta una fotografía del cambio de estado.')
    expect(wrapper.emitted('save')).toBeUndefined()

    const photo = new File(['photo'], 'dano.jpg', { type: 'image/jpeg' })
    const gallery = wrapper.find('input[type="file"]:not([capture])')
    Object.defineProperty(gallery.element, 'files', { configurable: true, value: [photo] })
    await gallery.trigger('change')
    await wrapper.findAll('button').find(button => button.text() === 'Guardar puesto de monitoreo')!.trigger('click')
    expect(wrapper.emitted('save')?.[0]).toEqual([expect.objectContaining({
      estadoObservado: 'DANADO',
      capturas: [{ plagaCodigo: 'CUCARACHA', cantidad: 3 }, { plagaCodigo: 'HORMIGA', cantidad: 2 }],
    }), photo])
  })

  it('removes captures whose quantity is cleared or set to zero', async () => {
    const wrapper = mount(TechnicianDeviceReviewEditor, { props: { device, mutation: null, editable: true, syncing: false, expanded: true } })
    const cockroach = wrapper.get('input[aria-label="Cantidad · Cucaracha"]')
    const ant = wrapper.get('input[aria-label="Cantidad · Hormiga"]')
    await cockroach.setValue('3')
    await ant.setValue('2')
    await cockroach.setValue('0')
    await ant.setValue('')
    await wrapper.findAll('button').find(button => button.text() === 'Guardar puesto de monitoreo')!.trigger('click')
    expect(wrapper.emitted('save')?.[0]?.[0]).toMatchObject({ capturas: [] })
  })

  it('keeps photo capture available for a normal review and removes free-text chemical and antidote fields', async () => {
    const wrapper = mount(TechnicianDeviceReviewEditor, { props: {
      device: { ...device, estadoAnterior: 'DANADO' }, mutation: null, editable: true, syncing: false, expanded: true,
    } })
    expect(wrapper.find('input[type="file"]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('Producto químico')
    expect(wrapper.text()).not.toContain('Antídoto')
    expect(wrapper.text()).not.toContain('Consumo')
    await wrapper.findAll('button').find(button => button.text() === 'Guardar puesto de monitoreo')!.trigger('click')
    expect(wrapper.emitted('save')?.[0]?.[0]).toMatchObject({ estadoObservado: 'DANADO', capturas: [] })
  })
})
