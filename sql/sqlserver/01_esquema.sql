/* =====================================================================
   AyniMarket – Esquema relacional para Microsoft SQL Server 2019/2022
   Normalizado en 3FN. Equivalente a db/migrations (Knex).
   Uso: sqlcmd -S localhost -U sa -P <clave> -i 01_esquema.sql
   ===================================================================== */
IF DB_ID('BD_AyniMarket') IS NULL
    CREATE DATABASE BD_AyniMarket COLLATE Modern_Spanish_CI_AS;
GO
USE BD_AyniMarket;
GO

CREATE TABLE roles (
    idRol      INT IDENTITY(1,1) CONSTRAINT pk_roles PRIMARY KEY,
    nombreRol  NVARCHAR(20) NOT NULL CONSTRAINT uq_roles_nombre UNIQUE
);

CREATE TABLE usuarios (
    idUsuario      INT IDENTITY(1,1) CONSTRAINT pk_usuarios PRIMARY KEY,
    idRol          INT NOT NULL CONSTRAINT fk_usuarios_roles REFERENCES roles(idRol),
    nombres        NVARCHAR(120) NOT NULL,
    email          NVARCHAR(160) NOT NULL CONSTRAINT uq_usuarios_email UNIQUE,
    passwordHash   NVARCHAR(100) NOT NULL,          -- bcrypt, nunca texto plano
    activo         BIT NOT NULL CONSTRAINT df_usuarios_activo DEFAULT 1,
    fechaRegistro  DATETIME2 NOT NULL CONSTRAINT df_usuarios_fecha DEFAULT SYSDATETIME()
);

CREATE TABLE productores (
    idProductor           INT IDENTITY(1,1) CONSTRAINT pk_productores PRIMARY KEY,
    idUsuario             INT NOT NULL CONSTRAINT uq_productores_usuario UNIQUE
                              CONSTRAINT fk_productores_usuarios REFERENCES usuarios(idUsuario),
    nombreEmprendimiento  NVARCHAR(120) NOT NULL,
    region                NVARCHAR(40)  NOT NULL,
    numeroCuentaBancaria  NVARCHAR(30)  NULL,
    telefono              NVARCHAR(9)   NULL   -- celular peruano, opcional (CP-24)
);

CREATE TABLE compradores (
    idComprador       INT IDENTITY(1,1) CONSTRAINT pk_compradores PRIMARY KEY,
    idUsuario         INT NOT NULL CONSTRAINT uq_compradores_usuario UNIQUE
                          CONSTRAINT fk_compradores_usuarios REFERENCES usuarios(idUsuario),
    direccionEntrega  NVARCHAR(200) NULL,
    ciudad            NVARCHAR(80)  NULL
);

CREATE TABLE categorias (
    idCategoria      INT IDENTITY(1,1) CONSTRAINT pk_categorias PRIMARY KEY,
    nombreCategoria  NVARCHAR(60) NOT NULL CONSTRAINT uq_categorias_nombre UNIQUE,
    tipo             NVARCHAR(12) NOT NULL CONSTRAINT ck_categorias_tipo CHECK (tipo IN (N'ARTESANAL', N'AGRICOLA')),
    activo           BIT NOT NULL CONSTRAINT df_categorias_activo DEFAULT 1
);

CREATE TABLE productos (
    idProducto               INT IDENTITY(1,1) CONSTRAINT pk_productos PRIMARY KEY,
    idProductor              INT NOT NULL CONSTRAINT fk_productos_productores REFERENCES productores(idProductor),
    idCategoria              INT NOT NULL CONSTRAINT fk_productos_categorias REFERENCES categorias(idCategoria),
    nombre                   NVARCHAR(120)  NOT NULL,
    descripcion              NVARCHAR(1000) NOT NULL,
    precioMinorista          DECIMAL(10,2)  NOT NULL,
    precioMayorista          DECIMAL(10,2)  NULL,
    cantidadMinimaMayorista  INT            NULL,
    stockActual              INT            NOT NULL,
    imagenUrl                NVARCHAR(255)  NULL,
    textoAlternativo         NVARCHAR(250)  NOT NULL,   -- HU-04: alt descriptivo obligatorio
    activo                   BIT NOT NULL CONSTRAINT df_productos_activo DEFAULT 1,
    fechaCreacion            DATETIME2 NOT NULL CONSTRAINT df_productos_fecha DEFAULT SYSDATETIME(),
    CONSTRAINT ck_productos_stock_no_negativo CHECK (stockActual >= 0),
    CONSTRAINT ck_productos_precio_minorista  CHECK (precioMinorista > 0),
    CONSTRAINT ck_productos_escala_mayorista  CHECK (
        (precioMayorista IS NULL AND cantidadMinimaMayorista IS NULL) OR
        (precioMayorista > 0 AND precioMayorista < precioMinorista AND cantidadMinimaMayorista >= 2))
);
CREATE INDEX ix_productos_categoria ON productos(idCategoria);
CREATE INDEX ix_productos_productor ON productos(idProductor);

CREATE TABLE carrito_items (
    idCarritoItem  INT IDENTITY(1,1) CONSTRAINT pk_carrito_items PRIMARY KEY,
    idComprador    INT NOT NULL CONSTRAINT fk_carrito_compradores REFERENCES compradores(idComprador),
    idProducto     INT NOT NULL CONSTRAINT fk_carrito_productos REFERENCES productos(idProducto),
    cantidad       INT NOT NULL CONSTRAINT ck_carrito_cantidad CHECK (cantidad > 0),
    CONSTRAINT uq_carrito_comprador_producto UNIQUE (idComprador, idProducto)
);

CREATE TABLE ordenes_compra (
    idOrden                    INT IDENTITY(1,1) CONSTRAINT pk_ordenes_compra PRIMARY KEY,
    codigoOrden                NVARCHAR(30) NOT NULL CONSTRAINT uq_ordenes_codigo UNIQUE,
    idComprador                INT NOT NULL CONSTRAINT fk_ordenes_compradores REFERENCES compradores(idComprador),
    idProductor                INT NOT NULL CONSTRAINT fk_ordenes_productores REFERENCES productores(idProductor),
    fechaOrden                 DATETIME2 NOT NULL CONSTRAINT df_ordenes_fecha DEFAULT SYSDATETIME(),
    tipoOrden                  NVARCHAR(10) NOT NULL CONSTRAINT ck_ordenes_tipo CHECK (tipoOrden IN (N'MAYORISTA', N'MINORISTA')),
    subtotal                   DECIMAL(10,2) NOT NULL,
    porcentajeComision         DECIMAL(5,2)  NOT NULL,
    montoComisionPlataforma    DECIMAL(10,2) NOT NULL,
    montoLiquidacionProductor  DECIMAL(10,2) NOT NULL,
    montoEnvio                 DECIMAL(10,2) NOT NULL,
    montoTotal                 DECIMAL(10,2) NOT NULL,
    estadoOrden                NVARCHAR(20) NOT NULL CONSTRAINT df_ordenes_estado DEFAULT N'Pendiente'
                                   CONSTRAINT ck_ordenes_estado CHECK (estadoOrden IN (N'Pendiente', N'Confirmado', N'En Preparación', N'Despachado')),
    direccionEntrega           NVARCHAR(200) NOT NULL,
    ciudadEntrega              NVARCHAR(80)  NOT NULL,
    telefonoContacto           NVARCHAR(15)  NOT NULL,
    CONSTRAINT ck_ordenes_cuadre CHECK (
        montoComisionPlataforma + montoLiquidacionProductor = subtotal AND
        subtotal + montoEnvio = montoTotal)
);
CREATE INDEX ix_ordenes_comprador ON ordenes_compra(idComprador);
CREATE INDEX ix_ordenes_productor ON ordenes_compra(idProductor);

CREATE TABLE detalle_orden (
    idDetalle                INT IDENTITY(1,1) CONSTRAINT pk_detalle_orden PRIMARY KEY,
    idOrden                  INT NOT NULL CONSTRAINT fk_detalle_ordenes REFERENCES ordenes_compra(idOrden),
    idProducto               INT NOT NULL CONSTRAINT fk_detalle_productos REFERENCES productos(idProducto),
    nombreProductoHistorico  NVARCHAR(120) NOT NULL,
    cantidad                 INT NOT NULL CONSTRAINT ck_detalle_cantidad CHECK (cantidad > 0),
    precioUnitarioHistorico  DECIMAL(10,2) NOT NULL,   -- RF-07: precio congelado
    tipoPrecio               NVARCHAR(10) NOT NULL CONSTRAINT ck_detalle_tipo CHECK (tipoPrecio IN (N'MAYORISTA', N'MINORISTA')),
    subtotalLinea            DECIMAL(10,2) NOT NULL
);

CREATE TABLE auditoria_productos (
    idAuditoria    INT IDENTITY(1,1) CONSTRAINT pk_auditoria_productos PRIMARY KEY,
    idProducto     INT NOT NULL CONSTRAINT fk_auditoria_productos REFERENCES productos(idProducto),
    idUsuario      INT NOT NULL CONSTRAINT fk_auditoria_usuarios REFERENCES usuarios(idUsuario),
    campo          NVARCHAR(40) NOT NULL,
    valorAnterior  NVARCHAR(40) NULL,
    valorNuevo     NVARCHAR(40) NOT NULL,
    motivo         NVARCHAR(120) NOT NULL,
    fecha          DATETIME2 NOT NULL CONSTRAINT df_auditoria_fecha DEFAULT SYSDATETIME()
);
CREATE INDEX ix_auditoria_producto ON auditoria_productos(idProducto);
GO
