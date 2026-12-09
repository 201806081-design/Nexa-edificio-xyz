// Roles del sistema (CA-01)
export const ROLES = {
  ADMINISTRADOR: 'Administrador',
  DIRECTORIO: 'Directorio',
  CONSULTA: 'Consulta',
  // Copropietarios e inquilinos: un solo rol con dos tipos (ver TIPOS_RESIDENTE).
  // Los dos tienen los mismos permisos; el tipo sale de su registro en Copropietarios.
  RESIDENTE: 'Residente',
};

// Roles del personal que administra el edificio (todo menos Residente)
export const ROLES_GESTION = [ROLES.ADMINISTRADOR, ROLES.DIRECTORIO, ROLES.CONSULTA];

// Tipos de residente. En edificioMock la persona guarda tipo 'Propietario' | 'Inquilino'.
export const TIPOS_RESIDENTE = { Propietario: 'Copropietario', Inquilino: 'Inquilino' };

// ------------------------------------------------------------
//  PANTALLAS DEL SISTEMA
//  Catalogo unico: de aqui salen el menu lateral, las rutas protegidas,
//  los accesos de Inicio y la lista de "Permisos por rol".
//  Un permiso = la clave de una pantalla. Las sub-rutas (registrar, detalle,
//  editar...) usan el permiso de su pantalla (ver routes/AppRoutes.jsx).
// ------------------------------------------------------------
export const PANTALLAS = [
  { clave: 'inicio', nombre: 'Inicio', grupo: 'General', ruta: '/dashboard', descripcion: 'Pantalla de bienvenida' },

  { clave: 'usuarios', nombre: 'Usuarios y roles', grupo: 'Seguridad', ruta: '/usuarios', descripcion: 'Crear, activar y eliminar cuentas' },
  { clave: 'permisos', nombre: 'Permisos por rol', grupo: 'Seguridad', ruta: '/permisos', descripcion: 'Definir que puede ver cada rol' },

  { clave: 'copropietarios', nombre: 'Copropietarios', grupo: 'Edificio', ruta: '/copropietarios', descripcion: 'Propietarios e inquilinos' },
  { clave: 'unidades', nombre: 'Unidades', grupo: 'Edificio', ruta: '/unidades', descripcion: 'Departamentos, parqueos y bauleras' },

  { clave: 'finanzas.resumen', nombre: 'Resumen', grupo: 'Finanzas', ruta: '/finanzas', descripcion: 'Resumen de la gestion financiera' },
  { clave: 'finanzas.expensas', nombre: 'Expensas', grupo: 'Finanzas', ruta: '/finanzas/expensas', descripcion: 'Generar expensas y su configuracion' },
  { clave: 'finanzas.pagos', nombre: 'Pagos', grupo: 'Finanzas', ruta: '/finanzas/pagos', descripcion: 'Registrar pagos y anticipos' },
  { clave: 'finanzas.estadoCuenta', nombre: 'Estado de cuenta', grupo: 'Finanzas', ruta: '/finanzas/estado-cuenta', descripcion: 'Deudas y pagos por departamento (el residente ve solo el suyo)' },
  { clave: 'finanzas.ingresosGastos', nombre: 'Ingresos y gastos', grupo: 'Finanzas', ruta: '/finanzas/ingresos-gastos', descripcion: 'Movimientos, reporte por categoria y exportacion' },
  { clave: 'finanzas.cajaBancos', nombre: 'Caja y bancos', grupo: 'Finanzas', ruta: '/finanzas/caja-bancos', descripcion: 'Caja, cuenta bancaria y conciliacion' },
  { clave: 'finanzas.mora', nombre: 'Mora e intereses', grupo: 'Finanzas', ruta: '/finanzas/mora', descripcion: 'Deudas vencidas e intereses (el residente ve solo las suyas)' },
  // Solo para residentes: pagar con QR, pagar cuotas y solicitar un plan de cuotas
  { clave: 'finanzas.misPagos', nombre: 'Mis pagos', grupo: 'Finanzas', ruta: '/finanzas/mis-pagos', descripcion: 'Pagar expensas y cuotas con QR y solicitar un plan de cuotas', soloRoles: ['Residente'] },

  { clave: 'personal.empleados', nombre: 'Empleados', grupo: 'Personal', ruta: '/personal/empleados', descripcion: 'Registro del personal del edificio' },
  { clave: 'personal.planilla', nombre: 'Planilla', grupo: 'Personal', ruta: '/personal/planilla', descripcion: 'Pago de sueldos del mes' },
  { clave: 'personal.historialPagos', nombre: 'Historial de pagos', grupo: 'Personal', ruta: '/personal/historial-pagos', descripcion: 'Sueldos pagados' },

  { clave: 'comunicados.elaborar', nombre: 'Elaborar', grupo: 'Comunicados', ruta: '/comunicados/elaborar', descripcion: 'Redactar y enviar comunicados' },
  { clave: 'comunicados.enviados', nombre: 'Enviados', grupo: 'Comunicados', ruta: '/comunicados/enviados', descripcion: 'Comunicados ya enviados' },
  { clave: 'comunicados.borradores', nombre: 'Borradores', grupo: 'Comunicados', ruta: '/comunicados/borradores', descripcion: 'Comunicados guardados sin enviar' },
  // Solo para residentes: los comunicados que recibio su departamento
  { clave: 'comunicados.recibidos', nombre: 'Comunicados', grupo: 'Comunicados', ruta: '/comunicados/recibidos', descripcion: 'Comunicados recibidos por su departamento', soloRoles: ['Residente'] },

  { clave: 'reservas', nombre: 'Reservas de áreas', grupo: 'Edificio', ruta: '/reservas', descripcion: 'Areas comunes del edificio y sus reservas (el residente reserva; el administrador aprueba)' },
  { clave: 'agenda', nombre: 'Agenda', grupo: 'Edificio', ruta: '/agenda', descripcion: 'Calendario: vencimientos, cuotas, reservas, mantenimientos y eventos (cada rol ve lo suyo)' },
  { clave: 'mantenimiento', nombre: 'Mantenimiento e inventario', grupo: 'Edificio', ruta: '/mantenimiento', descripcion: 'Plan de mantenimiento de los equipos y control de bienes e insumos' },
  { clave: 'incidentes', nombre: 'Incidentes', grupo: 'Edificio', ruta: '/incidentes', descripcion: 'Problemas del edificio (el residente reporta; el administrador los asigna al personal y resuelve)' },

  { clave: 'reportes.indicadores', nombre: 'Panel de indicadores', grupo: 'Reportes', ruta: '/reportes/indicadores', descripcion: 'Graficos de cobranza, morosidad, ingresos y gastos y pendientes de la operacion' },
  { clave: 'reportes.centro', nombre: 'Centro de reportes', grupo: 'Reportes', ruta: '/reportes', descripcion: 'Catalogo de reportes y exportaciones' },
  { clave: 'reportes.estadoFinanciero', nombre: 'Estado financiero', grupo: 'Reportes', ruta: '/reportes/estado-financiero', descripcion: 'Resultado, fondos y validacion de totales' },
  { clave: 'reportes.balanceMensual', nombre: 'Balance mensual', grupo: 'Reportes', ruta: '/reportes/balance-mensual', descripcion: 'El mes comparado con el anterior' },
  { clave: 'reportes.flujoCaja', nombre: 'Flujo de caja', grupo: 'Reportes', ruta: '/reportes/flujo-caja', descripcion: 'Entradas, salidas y saldo mes a mes' },
  { clave: 'reportes.morosos', nombre: 'Lista de morosos', grupo: 'Reportes', ruta: '/reportes/morosos', descripcion: 'Departamentos con deuda vencida' },
];

export const GRUPOS = [...new Set(PANTALLAS.map((p) => p.grupo))];

// ------------------------------------------------------------
//  DOS NIVELES POR PANTALLA: VER Y GESTIONAR
//  - Ver: entra a la pantalla y consulta (lo que da la clave de la pantalla).
//  - Gestionar: ademas puede hacer las acciones de administracion de esa pantalla
//    (generar expensas, registrar pagos, editar, eliminar, aprobar...).
//    Su permiso es la clave + ':gestionar' (ej. 'finanzas.expensas:gestionar').
//  Directorio y Consulta arrancan solo con Ver: consultan pero no modifican.
//  El Residente no tiene Gestionar: sus acciones propias (pagar su expensa, reservar,
//  reportar un incidente) no son de administracion y no dependen de este nivel.
// ------------------------------------------------------------
const GESTIONABLES = [
  'usuarios', 'permisos', 'copropietarios', 'unidades',
  'finanzas.expensas', 'finanzas.pagos', 'finanzas.ingresosGastos', 'finanzas.cajaBancos', 'finanzas.mora',
  'personal.empleados', 'personal.planilla', 'personal.historialPagos',
  'comunicados.elaborar', 'comunicados.enviados', 'comunicados.borradores',
  'reservas', 'agenda', 'mantenimiento', 'incidentes',
];
export const SUFIJO_GESTION = ':gestionar';
export const claveGestion = (clave) => `${clave}${SUFIJO_GESTION}`;
export const esGestionable = (clave) => GESTIONABLES.includes(clave);
// Roles que nunca tienen el nivel Gestionar
const ROLES_SIN_GESTION = ['Residente'];
export const rolPuedeGestionar = (rol) => !ROLES_SIN_GESTION.includes(rol);

// Pantallas que se le pueden dar a un rol (las de soloRoles son solo para esos roles)
export const pantallasDeRol = (rol) => PANTALLAS.filter((p) => !p.soloRoles || p.soloRoles.includes(rol));

export const pantallaPorClave = (clave) => PANTALLAS.find((p) => p.clave === clave) ?? null;

const gestionDe = (claves) => claves.filter(esGestionable).map(claveGestion);

const clavesDe = (...grupos) => PANTALLAS.filter((p) => grupos.includes(p.grupo) && !p.soloRoles).map((p) => p.clave);

// Permisos que NO se pueden quitar (casilla bloqueada):
//  - Inicio: es la pantalla a la que se entra despues del login (todos los roles).
//  - Administrador: tiene todo por defecto y no se puede cambiar.
export const PERMISOS_FIJOS = {
  [ROLES.ADMINISTRADOR]: [
    ...pantallasDeRol(ROLES.ADMINISTRADOR).map((p) => p.clave),
    ...gestionDe(pantallasDeRol(ROLES.ADMINISTRADOR).map((p) => p.clave)),
  ],
  [ROLES.DIRECTORIO]: ['inicio'],
  [ROLES.CONSULTA]: ['inicio'],
  [ROLES.RESIDENTE]: ['inicio'],
};

export const esPermisoFijo = (rol, clave) => (PERMISOS_FIJOS[rol] ?? []).includes(clave);

// Permisos con los que arranca el sistema (el Administrador los cambia en "Permisos por rol")
export const PERMISOS_INICIALES = {
  [ROLES.ADMINISTRADOR]: [
    ...pantallasDeRol(ROLES.ADMINISTRADOR).map((p) => p.clave),
    ...gestionDe(pantallasDeRol(ROLES.ADMINISTRADOR).map((p) => p.clave)),
  ],
  // Directorio (miembros del directorio) y Consulta (contador, auditor): solo Ver.
  // Consultan el edificio, las finanzas y los reportes, pero no generan, registran ni editan.
  [ROLES.DIRECTORIO]: ['inicio', ...clavesDe('Edificio', 'Finanzas', 'Reportes')],
  [ROLES.CONSULTA]: ['inicio', ...clavesDe('Edificio', 'Finanzas', 'Reportes')],
  // Copropietarios e inquilinos: solo lo de su departamento y en modo lectura
  // (pagan con QR y solicitan planes de cuotas desde Mis pagos)
  [ROLES.RESIDENTE]: [
    'inicio', 'finanzas.expensas', 'finanzas.estadoCuenta', 'finanzas.mora', 'finanzas.misPagos',
    'comunicados.recibidos', 'agenda', 'reservas', 'incidentes',
  ],
};

// Deja la lista de un rol limpia: solo claves validas, sin repetidos y con sus fijos.
// Gestionar sin Ver no tiene sentido: si se marca Gestionar, Ver queda marcado.
export const normalizarPermisos = (rol, claves) => {
  const set = new Set([...(PERMISOS_FIJOS[rol] ?? []), ...claves]);
  const pantallas = pantallasDeRol(rol).map((p) => p.clave);
  pantallas.forEach((c) => { if (set.has(claveGestion(c))) set.add(c); });
  const gestion = rolPuedeGestionar(rol)
    ? pantallas.filter((c) => esGestionable(c) && set.has(c) && set.has(claveGestion(c))).map(claveGestion)
    : [];
  return [...pantallas.filter((c) => set.has(c)), ...gestion];
};

// Menu segun lo que el rol puede ver. Devuelve, en orden:
//   { tipo: 'pantalla', pantalla }            -> opcion de un nivel
//   { tipo: 'grupo', grupo, pantallas: [...] } -> opcion con submenu
// Finanzas, Personal y Comunicados son submenus; si de un grupo solo queda
// una pantalla, se muestra directa (ej. el Residente ve "Estado de cuenta").
const GRUPOS_CON_SUBMENU = ['Finanzas', 'Personal', 'Comunicados', 'Reportes'];

export const armarMenu = (puede) => {
  const menu = [];
  PANTALLAS.filter((p) => puede(p.clave)).forEach((p) => {
    if (!GRUPOS_CON_SUBMENU.includes(p.grupo)) { menu.push({ tipo: 'pantalla', pantalla: p }); return; }
    const existente = menu.find((m) => m.tipo === 'grupo' && m.grupo === p.grupo);
    if (existente) existente.pantallas.push(p);
    else menu.push({ tipo: 'grupo', grupo: p.grupo, pantallas: [p] });
  });
  return menu.map((m) => (m.tipo === 'grupo' && m.pantallas.length === 1
    ? { tipo: 'pantalla', pantalla: m.pantallas[0] }
    : m));
};
