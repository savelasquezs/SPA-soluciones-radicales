# Storyboard · Pagos y cartera

- ID `finanzas-pagos-cartera-v1`
- Rol Administrador
- **Pagos y caja → Cartera / Movimientos**

## Objetivo y evidencia

Consultar saldos consolidados, configurar crédito, aplicar un abono a dos visitas y revisar confirmación y anulación. `docs/product/payments-cash-receivables.md`, `FinanceView.vue` y `financeService.ts` confirman el alcance y las validaciones.

| Segmento | Acción visible |
| --- | --- |
| `intro` | Portada de marca. |
| `account` | Seleccionar el cliente de ejemplo. |
| `terms` | Cambiar a Crédito y guardar el plazo de demostración. |
| `balance` | Señalar saldo, anticipo y estado de las visitas. |
| `allocate` | Distribuir el abono entre una visita realizada y una programada. |
| `save` | Confirmar y verificar el resultado. |
| `review` | Abrir Movimientos y confirmar un reporte ficticio. |
| `annul` | Anular la corrección ficticia con motivo y comprobar el historial. |
| `outro` | Cierre de marca. |

No se registran pagos ni se consultan cuentas reales. Todas las respuestas se resuelven en Playwright.
