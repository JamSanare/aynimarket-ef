// Ingreso y registro de usuarios (RF-01).
import { h, campo, mostrarErrores, limpiarErrores, avisar } from '../dom.js';
import { api, sesion } from '../api.js';
import { irA, titulo } from '../comun.js';

function destinoTrasIngreso(params, usuario) {
  const volver = params.get('volver');
  if (volver && volver.startsWith('/') && !volver.startsWith('//')) return `#${volver}`;
  if (usuario.rol === 'PRODUCTOR') return '#/panel';
  if (usuario.rol === 'ADMIN') return '#/auditoria';
  return '#/';
}

export async function vistaIngresar({ params }) {
  const form = h('form', { class: 'tarjeta', novalidate: true, 'data-testid': 'form-ingresar' },
    campo({ etiqueta: 'Correo electrónico', nombre: 'email', tipo: 'email', requerido: true, atributos: { autocomplete: 'email' } }),
    campo({ etiqueta: 'Contraseña', nombre: 'password', tipo: 'password', requerido: true, atributos: { autocomplete: 'current-password' } }),
    h('button', { class: 'boton boton--ancho', type: 'submit' }, 'Ingresar'),
  );

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    limpiarErrores(form);
    try {
      const datos = await api('/auth/login', { metodo: 'POST', cuerpo: { email: form.elements.email.value, password: form.elements.password.value } });
      sesion.guardar(datos);
      avisar(`Bienvenida/o, ${datos.usuario.nombres.split(' ')[0]}.`, 'exito');
      irA(destinoTrasIngreso(params, datos.usuario));
    } catch (err) {
      mostrarErrores(form, err);
    }
  });

  return h('div', { class: 'formulario-acceso' },
    titulo('Ingresar'),
    form,
    h('p', {}, '¿No tienes cuenta? ', h('a', { href: '#/registro' }, 'Crea una gratis')),
    h('details', { class: 'demo' },
      h('summary', {}, 'Cuentas de demostración'),
      h('ul', {},
        h('li', {}, 'Comprador: ', h('code', {}, 'comprador@aynimarket.pe'), ' / ', h('code', {}, 'Comprador123')),
        h('li', {}, 'Artesano: ', h('code', {}, 'artesano@aynimarket.pe'), ' / ', h('code', {}, 'Artesano123')),
        h('li', {}, 'Administrador: ', h('code', {}, 'admin@aynimarket.pe'), ' / ', h('code', {}, 'Admin1234')),
      ),
    ),
  );
}

export async function vistaRegistro({ params }) {
  const { regiones } = await api('/reglas');

  const camposProductor = h('div', { 'data-solo': 'PRODUCTOR', hidden: true },
    campo({ etiqueta: 'Nombre de tu emprendimiento o taller', nombre: 'nombreEmprendimiento', requerido: true, atributos: { maxlength: 120 } }),
    campo({ etiqueta: 'Región', nombre: 'region', tipo: 'select', requerido: true, opciones: [['', 'Selecciona tu región'], ...regiones.map((r) => [r, r])] }),
  );

  const form = h('form', { class: 'tarjeta', novalidate: true, 'data-testid': 'form-registro' },
    h('fieldset', { class: 'selector-rol' },
      h('legend', {}, '¿Cómo usarás AyniMarket?'),
      h('label', {}, h('input', { type: 'radio', name: 'rol', value: 'COMPRADOR', checked: true }), 'Quiero comprar'),
      h('label', {}, h('input', { type: 'radio', name: 'rol', value: 'PRODUCTOR' }), 'Soy artesano o productor'),
    ),
    campo({ etiqueta: 'Nombres y apellidos', nombre: 'nombres', requerido: true, atributos: { autocomplete: 'name', maxlength: 120 } }),
    campo({ etiqueta: 'Correo electrónico', nombre: 'email', tipo: 'email', requerido: true, atributos: { autocomplete: 'email' } }),
    campo({ etiqueta: 'Contraseña', nombre: 'password', tipo: 'password', requerido: true,
      ayuda: 'Mínimo 8 caracteres, con una mayúscula, una minúscula y un número.', atributos: { autocomplete: 'new-password' } }),
    camposProductor,
    h('button', { class: 'boton boton--ancho', type: 'submit' }, 'Crear cuenta'),
  );

  const actualizarRol = () => {
    const rol = form.elements.rol.value;
    camposProductor.hidden = rol !== 'PRODUCTOR';
  };
  form.querySelectorAll('input[name=rol]').forEach((r) => r.addEventListener('change', actualizarRol));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    limpiarErrores(form);
    const rol = form.elements.rol.value;
    const cuerpo = { rol, nombres: form.elements.nombres.value, email: form.elements.email.value, password: form.elements.password.value };
    if (rol === 'PRODUCTOR') {
      cuerpo.nombreEmprendimiento = form.elements.nombreEmprendimiento.value;
      cuerpo.region = form.elements.region.value;
    }
    try {
      const datos = await api('/auth/registro', { metodo: 'POST', cuerpo });
      sesion.guardar(datos);
      avisar('Cuenta creada. ¡Bienvenida/o a AyniMarket!', 'exito');
      irA(destinoTrasIngreso(params, datos.usuario));
    } catch (err) {
      mostrarErrores(form, err);
    }
  });

  return h('div', { class: 'formulario-acceso' },
    titulo('Crear cuenta'),
    form,
    h('p', {}, '¿Ya tienes cuenta? ', h('a', { href: '#/ingresar' }, 'Ingresa aquí')),
  );
}
