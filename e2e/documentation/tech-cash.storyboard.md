# Storyboard · Caja de técnicos

- ID `finanzas-caja-tecnicos-v1`
- Roles Técnico asignado y Administración
- **Trabajo de campo → Cierre → Reportar cobro**, **Mi caja** y **Pagos y caja → Caja por técnico**

## Objetivo y evidencia

Reportar un cobro, adjuntar el comprobante de una transferencia previa y consultar los importes confirmados y registrar una entrega parcial desde Administración. `docs/product/payments-cash-receivables.md`, `TechnicianCashView.vue`, `TechnicianPaymentDialog.vue` y `financeService.ts` respaldan roles, controles y estados.

| Segmento | Acción visible |
| --- | --- |
| `intro` | Portada de marca. |
| `report` | Abrir Reportar cobro en un Principal ficticio. |
| `pending` | Registrar un efectivo simulado pendiente de revisión. |
| `cash` | Abrir Mi caja. Identificar efectivo, entregas, saldo y reportes pendientes. |
| `proof` | Adjuntar un comprobante ficticio a una transferencia previamente reportada. |
| `delivery` | Señalar entregas y saldo, y explicar el registro de Administración. |
| `receive` | Desde Administración, abrir Caja por técnico, seleccionar Recibir dinero y escribir un importe parcial. |
| `confirm-delivery` | Registrar la entrega y verificar el saldo y el historial actualizados. |
| `outro` | Cierre de marca. |

Todas las mutaciones se interceptan en Playwright. No se efectúan recaudos, entregas ni cargas reales.
