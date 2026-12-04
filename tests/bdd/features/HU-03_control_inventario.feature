# language: es
@HU-03 @RF-03 @RF-04
Característica: Control estricto de inventario y prevención de stock negativo
  Como vendedor y cliente
  Queremos que el sistema valide atómicamente el stock físico antes de confirmar el pedido
  Para impedir sobreventas y fallos de cumplimiento

  Escenario: 01 - Rechazo transaccional y ROLLBACK ante concurrencia sin stock
    Dado que el producto "Retablo Ayacuchano" cuenta con un stock disponible de 5 unidades
    Y dos compradores tienen 4 unidades de "Retablo Ayacuchano" en su carrito
    Cuando ambos compradores intentan confirmar la compra simultáneamente
    Entonces exactamente una transacción debe completarse
    Y la otra transacción debe ser abortada con el mensaje "Uno o más productos no cuentan con stock suficiente"
    Y el stock de "Retablo Ayacuchano" debe quedar en 1 unidad
    Y debe existir una sola orden de compra
