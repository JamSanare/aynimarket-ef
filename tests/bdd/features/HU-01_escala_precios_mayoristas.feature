# language: es
@HU-01 @RF-07
Característica: Aplicación automática de escala de precios mayoristas
  Como comprador comercial o minorista
  Quiero que el sistema aplique automáticamente el precio mayorista
  cuando agregue una cantidad igual o superior a la escala mínima de un producto
  Para obtener el beneficio por compra en volumen

  Antecedentes:
    Dado que el comprador visualiza el producto "Torito de Pucará" con precio minorista de S/ 45.00
    Y el precio mayorista es de S/ 32.00 para compras mayores o iguales a 12 unidades
    Y el stock actual disponible en inventario es de 50 unidades

  Escenario: 01 - Aplicación exitosa de precio mayorista por superar umbral mínimo
    Cuando el comprador agrega una cantidad de 12 unidades al carrito de compras
    Entonces el sistema debe fijar el precio unitario en S/ 32.00
    Y el subtotal de la línea en el carrito debe calcularse exactamente en S/ 384.00
    Y la línea debe marcarse como "MAYORISTA"

  Escenario: 02 - Mantenimiento de tarifa minorista por cantidad inferior al umbral
    Cuando el comprador agrega una cantidad de 11 unidades al carrito de compras
    Entonces el sistema debe fijar el precio unitario en S/ 45.00
    Y el subtotal de la línea en el carrito debe calcularse exactamente en S/ 495.00
    Y la línea debe marcarse como "MINORISTA"

  @BVA
  Esquema del escenario: Valores límite de la escala mayorista
    Cuando el comprador agrega una cantidad de <cantidad> unidades al carrito de compras
    Entonces el sistema debe fijar el precio unitario en S/ <precio>
    Y la línea debe marcarse como "<tipo>"

    Ejemplos:
      | cantidad | precio | tipo      |
      | 1        | 45.00  | MINORISTA |
      | 11       | 45.00  | MINORISTA |
      | 12       | 32.00  | MAYORISTA |
      | 13       | 32.00  | MAYORISTA |

  @BVA
  Escenario: Cantidad cero es rechazada
    Cuando el comprador intenta agregar una cantidad de 0 unidades al carrito de compras
    Entonces el sistema debe rechazar la operación con el código 400
