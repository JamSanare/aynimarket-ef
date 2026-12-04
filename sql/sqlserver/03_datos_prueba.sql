/* AyniMarket – Datos de prueba iniciales (SQL Server). Generado desde db/seeds/01_datos_demo.js */

USE BD_AyniMarket;
GO
SET NOCOUNT ON;
BEGIN TRANSACTION;

INSERT INTO roles (nombreRol) VALUES (N'ADMIN'), (N'PRODUCTOR'), (N'COMPRADOR');

INSERT INTO categorias (nombreCategoria, tipo) VALUES
  (N'Cerámica', N'ARTESANAL'),
  (N'Textiles', N'ARTESANAL'),
  (N'Retablos y tallados', N'ARTESANAL'),
  (N'Joyería y platería', N'ARTESANAL'),
  (N'Granos andinos', N'AGRICOLA'),
  (N'Café y cacao', N'AGRICOLA'),
  (N'Miel y derivados', N'AGRICOLA');

INSERT INTO usuarios (idRol, nombres, email, passwordHash) VALUES ((SELECT idRol FROM roles WHERE nombreRol=N'ADMIN'), N'Administración AyniMarket', N'admin@aynimarket.pe', N'$2b$10$hppEcX6mgRKhMV3.w/wL0.SqYNhwxVMGRe8R33ZMr6E4/tkS0bFxS');

INSERT INTO usuarios (idRol, nombres, email, passwordHash) VALUES ((SELECT idRol FROM roles WHERE nombreRol=N'COMPRADOR'), N'Carmen Vega Torres', N'comprador@aynimarket.pe', N'$2b$10$xnifI5puTuFcnafxUq7fmOaXvdkIrBDo9yvA7zU6A2FdV5jR/hVl2');

INSERT INTO compradores (idUsuario, direccionEntrega, ciudad) SELECT idUsuario, N'Av. España 1450', N'Trujillo' FROM usuarios WHERE email=N'comprador@aynimarket.pe';

INSERT INTO usuarios (idRol, nombres, email, passwordHash) VALUES ((SELECT idRol FROM roles WHERE nombreRol=N'PRODUCTOR'), N'Rosa Mamani Quispe', N'artesano@aynimarket.pe', N'$2b$10$Ckp.BQlr3dhvddPyqzWDaeVwhV66v8c1Zn0N4WlV/fSq7EO78nuG6');

INSERT INTO productores (idUsuario, nombreEmprendimiento, region) SELECT idUsuario, N'Cerámica Pucará Mamani', N'Puno' FROM usuarios WHERE email=N'artesano@aynimarket.pe';

INSERT INTO usuarios (idRol, nombres, email, passwordHash) VALUES ((SELECT idRol FROM roles WHERE nombreRol=N'PRODUCTOR'), N'Teodoro Huamán Ccori', N'retablos@aynimarket.pe', N'$2b$10$Ckp.BQlr3dhvddPyqzWDaeVwhV66v8c1Zn0N4WlV/fSq7EO78nuG6');

INSERT INTO productores (idUsuario, nombreEmprendimiento, region) SELECT idUsuario, N'Retablos Huamán', N'Ayacucho' FROM usuarios WHERE email=N'retablos@aynimarket.pe';

INSERT INTO usuarios (idRol, nombres, email, passwordHash) VALUES ((SELECT idRol FROM roles WHERE nombreRol=N'PRODUCTOR'), N'Lucía Ccahuana Puma', N'tejidos@aynimarket.pe', N'$2b$10$Ckp.BQlr3dhvddPyqzWDaeVwhV66v8c1Zn0N4WlV/fSq7EO78nuG6');

INSERT INTO productores (idUsuario, nombreEmprendimiento, region) SELECT idUsuario, N'Tejidos Chinchero', N'Cusco' FROM usuarios WHERE email=N'tejidos@aynimarket.pe';

INSERT INTO usuarios (idRol, nombres, email, passwordHash) VALUES ((SELECT idRol FROM roles WHERE nombreRol=N'PRODUCTOR'), N'Julio Tafur Vásquez', N'cafe@aynimarket.pe', N'$2b$10$Ckp.BQlr3dhvddPyqzWDaeVwhV66v8c1Zn0N4WlV/fSq7EO78nuG6');

INSERT INTO productores (idUsuario, nombreEmprendimiento, region) SELECT idUsuario, N'Café Alto Utcubamba', N'Amazonas' FROM usuarios WHERE email=N'cafe@aynimarket.pe';

INSERT INTO usuarios (idRol, nombres, email, passwordHash) VALUES ((SELECT idRol FROM roles WHERE nombreRol=N'PRODUCTOR'), N'Marina Ruiz Chávez', N'quinua@aynimarket.pe', N'$2b$10$Ckp.BQlr3dhvddPyqzWDaeVwhV66v8c1Zn0N4WlV/fSq7EO78nuG6');

INSERT INTO productores (idUsuario, nombreEmprendimiento, region) SELECT idUsuario, N'Granos Andinos Cajabamba', N'Cajamarca' FROM usuarios WHERE email=N'quinua@aynimarket.pe';

INSERT INTO usuarios (idRol, nombres, email, passwordHash) VALUES ((SELECT idRol FROM roles WHERE nombreRol=N'PRODUCTOR'), N'Ernesto Rodríguez León', N'plata@aynimarket.pe', N'$2b$10$Ckp.BQlr3dhvddPyqzWDaeVwhV66v8c1Zn0N4WlV/fSq7EO78nuG6');

INSERT INTO productores (idUsuario, nombreEmprendimiento, region) SELECT idUsuario, N'Filigrana Catacaos', N'Piura' FROM usuarios WHERE email=N'plata@aynimarket.pe';

INSERT INTO usuarios (idRol, nombres, email, passwordHash) VALUES ((SELECT idRol FROM roles WHERE nombreRol=N'PRODUCTOR'), N'Gloria Sánchez Alva', N'miel@aynimarket.pe', N'$2b$10$Ckp.BQlr3dhvddPyqzWDaeVwhV66v8c1Zn0N4WlV/fSq7EO78nuG6');

INSERT INTO productores (idUsuario, nombreEmprendimiento, region) SELECT idUsuario, N'Apícola Callejón de Huaylas', N'Áncash' FROM usuarios WHERE email=N'miel@aynimarket.pe';

INSERT INTO productos (idProductor, idCategoria, nombre, descripcion, precioMinorista, precioMayorista, cantidadMinimaMayorista, stockActual, textoAlternativo)
SELECT p.idProductor, c.idCategoria, N'Torito de Pucará', N'Torito de cerámica vidriada pintado a mano, símbolo de protección y prosperidad en los techos andinos. 18 cm de alto.', 45, 32, 12, 50, N'Torito de cerámica de Pucará pintado a mano en tonos ocre, blanco y verde, con cuernos largos y adornos florales en el lomo'
FROM productores p, categorias c WHERE p.nombreEmprendimiento=N'Cerámica Pucará Mamani' AND c.nombreCategoria=N'Cerámica';

INSERT INTO productos (idProductor, idCategoria, nombre, descripcion, precioMinorista, precioMayorista, cantidadMinimaMayorista, stockActual, textoAlternativo)
SELECT p.idProductor, c.idCategoria, N'Iglesia de techo de Pucará', N'Pequeña iglesia de cerámica que se coloca sobre los techos para bendecir el hogar.', 38, 27, 12, 40, N'Iglesia de cerámica blanca con dos campanarios, cruz dorada en la cima y detalles pintados en rojo'
FROM productores p, categorias c WHERE p.nombreEmprendimiento=N'Cerámica Pucará Mamani' AND c.nombreCategoria=N'Cerámica';

INSERT INTO productos (idProductor, idCategoria, nombre, descripcion, precioMinorista, precioMayorista, cantidadMinimaMayorista, stockActual, textoAlternativo)
SELECT p.idProductor, c.idCategoria, N'Retablo Ayacuchano', N'Retablo de madera de cedro con dos niveles que representa una fiesta patronal, figuras modeladas en pasta de papa y yeso.', 120, 95, 6, 5, N'Retablo ayacuchano de madera con puertas abiertas pintadas con flores, en su interior dos niveles con figuras de músicos y danzantes en una fiesta patronal'
FROM productores p, categorias c WHERE p.nombreEmprendimiento=N'Retablos Huamán' AND c.nombreCategoria=N'Retablos y tallados';

INSERT INTO productos (idProductor, idCategoria, nombre, descripcion, precioMinorista, precioMayorista, cantidadMinimaMayorista, stockActual, textoAlternativo)
SELECT p.idProductor, c.idCategoria, N'Mate burilado de Huanta', N'Calabaza seca tallada a buril con escenas de la vida campesina.', 65, 48, 10, 25, N'Mate burilado de color dorado con escenas de campesinos sembrando y cosechando grabadas en líneas negras finas'
FROM productores p, categorias c WHERE p.nombreEmprendimiento=N'Retablos Huamán' AND c.nombreCategoria=N'Retablos y tallados';

INSERT INTO productos (idProductor, idCategoria, nombre, descripcion, precioMinorista, precioMayorista, cantidadMinimaMayorista, stockActual, textoAlternativo)
SELECT p.idProductor, c.idCategoria, N'Chalina de alpaca bebé', N'Chalina tejida a telar de cintura con fibra de alpaca bebé y tintes naturales de cochinilla y nogal.', 85, 64, 10, 60, N'Chalina de alpaca doblada, color rojo carmín con franjas de rombos en tonos crema y marrón'
FROM productores p, categorias c WHERE p.nombreEmprendimiento=N'Tejidos Chinchero' AND c.nombreCategoria=N'Textiles';

INSERT INTO productos (idProductor, idCategoria, nombre, descripcion, precioMinorista, precioMayorista, cantidadMinimaMayorista, stockActual, textoAlternativo)
SELECT p.idProductor, c.idCategoria, N'Manta andina tradicional', N'Lliclla de lana de oveja con iconografía inca tejida a mano. 1.2 x 1.2 m.', 160, 125, 5, 18, N'Manta andina extendida con franjas multicolores rojas, verdes y amarillas y figuras geométricas de rombos y llamas'
FROM productores p, categorias c WHERE p.nombreEmprendimiento=N'Tejidos Chinchero' AND c.nombreCategoria=N'Textiles';

INSERT INTO productos (idProductor, idCategoria, nombre, descripcion, precioMinorista, precioMayorista, cantidadMinimaMayorista, stockActual, textoAlternativo)
SELECT p.idProductor, c.idCategoria, N'Café especial tostado 500 g', N'Café arábica de altura, variedad caturra, tostado medio. Notas a chocolate y panela.', 32, 24, 20, 200, N'Bolsa de papel kraft de café tostado de 500 gramos con granos de café derramados a su lado'
FROM productores p, categorias c WHERE p.nombreEmprendimiento=N'Café Alto Utcubamba' AND c.nombreCategoria=N'Café y cacao';

INSERT INTO productos (idProductor, idCategoria, nombre, descripcion, precioMinorista, precioMayorista, cantidadMinimaMayorista, stockActual, textoAlternativo)
SELECT p.idProductor, c.idCategoria, N'Cacao en grano fermentado 1 kg', N'Granos de cacao criollo fermentados y secados al sol, ideales para chocolate artesanal.', 28, 21, 25, 150, N'Granos de cacao marrón oscuro sobre una manta tejida, junto a una mazorca de cacao abierta'
FROM productores p, categorias c WHERE p.nombreEmprendimiento=N'Café Alto Utcubamba' AND c.nombreCategoria=N'Café y cacao';

INSERT INTO productos (idProductor, idCategoria, nombre, descripcion, precioMinorista, precioMayorista, cantidadMinimaMayorista, stockActual, textoAlternativo)
SELECT p.idProductor, c.idCategoria, N'Quinua blanca orgánica 1 kg', N'Quinua lavada y seleccionada de cultivo orgánico certificado.', 14, 10.5, 30, 400, N'Bolsa transparente de un kilo llena de granos de quinua blanca'
FROM productores p, categorias c WHERE p.nombreEmprendimiento=N'Granos Andinos Cajabamba' AND c.nombreCategoria=N'Granos andinos';

INSERT INTO productos (idProductor, idCategoria, nombre, descripcion, precioMinorista, precioMayorista, cantidadMinimaMayorista, stockActual, textoAlternativo)
SELECT p.idProductor, c.idCategoria, N'Kiwicha reventada 250 g', N'Kiwicha reventada sin azúcar, ideal para desayunos.', 8, 6, 40, 300, N'Bol de cerámica con kiwicha reventada de color crema'
FROM productores p, categorias c WHERE p.nombreEmprendimiento=N'Granos Andinos Cajabamba' AND c.nombreCategoria=N'Granos andinos';

INSERT INTO productos (idProductor, idCategoria, nombre, descripcion, precioMinorista, precioMayorista, cantidadMinimaMayorista, stockActual, textoAlternativo)
SELECT p.idProductor, c.idCategoria, N'Aretes de filigrana de plata', N'Aretes de plata 950 elaborados con la técnica de filigrana de Catacaos.', 95, 72, 6, 30, N'Par de aretes colgantes de plata con forma de flor calada en hilos finos de filigrana'
FROM productores p, categorias c WHERE p.nombreEmprendimiento=N'Filigrana Catacaos' AND c.nombreCategoria=N'Joyería y platería';

INSERT INTO productos (idProductor, idCategoria, nombre, descripcion, precioMinorista, precioMayorista, cantidadMinimaMayorista, stockActual, textoAlternativo)
SELECT p.idProductor, c.idCategoria, N'Miel de abeja multifloral 1 kg', N'Miel pura cosechada en la Cordillera Blanca, sin aditivos.', 35, 26, 12, 120, N'Frasco de vidrio con miel de color ámbar y una cuchara de madera para miel'
FROM productores p, categorias c WHERE p.nombreEmprendimiento=N'Apícola Callejón de Huaylas' AND c.nombreCategoria=N'Miel y derivados';

COMMIT TRANSACTION;
GO
