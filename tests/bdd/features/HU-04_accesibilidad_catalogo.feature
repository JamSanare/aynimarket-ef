# language: es
# Automatizado con Playwright + axe-core en tests/e2e/accesibilidad.spec.js
# (requiere navegador, por eso se excluye de cucumber-js con la etiqueta @e2e).
@HU-04 @RNF-01 @e2e
Característica: Navegación y accesibilidad universal en el catálogo (WCAG 2.1 AA)
  Como usuario con discapacidad visual o adulto mayor
  Quiero navegar por el catálogo mediante teclado y lectores de pantalla
  Para consultar y seleccionar artesanías de forma autónoma bajo la Ley N.° 29973

  Escenario: 01 - Verificación de textos alternativos y lectura por voz
    Dado que un usuario no vidente accede al catálogo con el lector de pantalla activo
    Cuando el foco se sitúa sobre la tarjeta del producto "Retablo Ayacuchano"
    Entonces el lector debe verbalizar el texto alternativo descriptivo detallado
    Y el elemento debe poseer una etiqueta semántica "aria-label" estructurada
    Y la herramienta axe debe reportar cero errores de contraste y etiquetas vacías
