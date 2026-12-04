/* =====================================================================
   AyniMarket – Triggers y procedimientos transaccionales (SQL Server)
   ===================================================================== */
USE BD_AyniMarket;
GO

/* RNF-06: la bitácora de auditoría es inmutable (solo INSERT). */
CREATE OR ALTER TRIGGER trg_auditoria_inmutable ON auditoria_productos
INSTEAD OF UPDATE, DELETE
AS
BEGIN
    THROW 51000, N'La bitacora de auditoria es inmutable', 1;
END;
GO

/* Respaldo en BD de RNF-06: si alguien modifica precios/stock fuera de la API,
   el cambio igual queda registrado. La API envía el usuario en SESSION_CONTEXT;
   si no existe, se registra con el usuario administrador (idUsuario = 1). */
CREATE OR ALTER TRIGGER trg_productos_auditoria_directa ON productos
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF SESSION_CONTEXT(N'origen') = N'API' RETURN;   -- la API ya audita dentro de su transacción

    DECLARE @usuario INT = COALESCE(CAST(SESSION_CONTEXT(N'idUsuario') AS INT), 1);

    INSERT INTO auditoria_productos (idProducto, idUsuario, campo, valorAnterior, valorNuevo, motivo)
    SELECT i.idProducto, @usuario, v.campo, v.anterior, v.nuevo, N'Cambio directo en base de datos'
    FROM inserted i
    JOIN deleted d ON d.idProducto = i.idProducto
    CROSS APPLY (VALUES
        (N'precioMinorista', CAST(d.precioMinorista AS NVARCHAR(40)), CAST(i.precioMinorista AS NVARCHAR(40))),
        (N'precioMayorista', CAST(d.precioMayorista AS NVARCHAR(40)), CAST(i.precioMayorista AS NVARCHAR(40))),
        (N'stockActual',     CAST(d.stockActual     AS NVARCHAR(40)), CAST(i.stockActual     AS NVARCHAR(40)))
    ) v(campo, anterior, nuevo)
    WHERE ISNULL(v.anterior, N'') <> ISNULL(v.nuevo, N'');
END;
GO

/* HU-03: descuento atómico de stock. Devuelve 0 filas afectadas si no alcanza,
   lo que obliga al llamador a hacer ROLLBACK. Equivale a lo que hace orderService.js. */
CREATE OR ALTER PROCEDURE sp_descontar_stock
    @idProducto INT,
    @cantidad   INT,
    @filas      INT OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE productos WITH (ROWLOCK, UPDLOCK)
       SET stockActual = stockActual - @cantidad
     WHERE idProducto = @idProducto
       AND activo = 1
       AND stockActual >= @cantidad;
    SET @filas = @@ROWCOUNT;
END;
GO

/* Reporte de impacto económico por productor (sección 16: IServicioReportes). */
CREATE OR ALTER VIEW vw_liquidaciones_productor AS
SELECT p.idProductor,
       p.nombreEmprendimiento,
       p.region,
       COUNT(o.idOrden)                     AS totalOrdenes,
       SUM(o.subtotal)                      AS ventasBrutas,
       SUM(o.montoComisionPlataforma)       AS comisionesPlataforma,
       SUM(o.montoLiquidacionProductor)     AS liquidacionNeta
FROM productores p
LEFT JOIN ordenes_compra o ON o.idProductor = p.idProductor
GROUP BY p.idProductor, p.nombreEmprendimiento, p.region;
GO
