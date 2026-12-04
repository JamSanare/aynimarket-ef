# language: es
@HU-02 @RF-04 @RF-07
Característica: Checkout transaccional con comisión escalonada solidaria
  Como administrador de la plataforma y artesano productor
  Queremos que el checkout aplique una comisión del 5 % si el pedido es mayorista o del 8 % si es minorista
  Para garantizar la sostenibilidad y el comercio justo del artesano

  Escenario: 01 - Cálculo de comisión solidaria en venta mayorista (5 %)
    Dado un producto con precio minorista de S/ 50.00 y precio mayorista de S/ 40.00 desde 10 unidades
    Y el comprador tiene 10 unidades de ese producto en el carrito
    Cuando el comprador confirma la compra con datos de entrega válidos
    Entonces la orden debe catalogarse como "MAYORISTA"
    Y el subtotal de los productos debe ser S/ 400.00
    Y el costo de envío asignado debe ser S/ 20.00
    Y la comisión de la plataforma debe ser S/ 20.00 (5 %)
    Y el monto a liquidar al artesano debe ser S/ 380.00
    Y el monto total cobrado al cliente debe ser S/ 420.00
    Y el estado inicial de la orden debe ser "Pendiente"

  Escenario: 02 - Cálculo de comisión solidaria en venta minorista (8 %)
    Dado un producto con precio minorista de S/ 25.00 sin precio mayorista
    Y el comprador tiene 4 unidades de ese producto en el carrito
    Cuando el comprador confirma la compra con datos de entrega válidos
    Entonces la orden debe catalogarse como "MINORISTA"
    Y el subtotal de los productos debe ser S/ 100.00
    Y el costo de envío asignado debe ser S/ 10.00
    Y la comisión de la plataforma debe ser S/ 8.00 (8 %)
    Y el monto a liquidar al artesano debe ser S/ 92.00
    Y el monto total cobrado al cliente debe ser S/ 110.00
