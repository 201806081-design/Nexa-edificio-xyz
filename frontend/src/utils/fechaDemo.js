// ============================================================
//  FECHA DE DEMOSTRACION (para presentar el sistema)
//
//  Todo el sistema lee la fecha con new Date() / Date.now(). Este modulo
//  reemplaza Date por una version con un desplazamiento (offset): la fecha
//  del sistema = reloj de la computadora + offset.
//    - Sin fecha de demostracion el offset es 0: es la fecha de la computadora.
//    - Con fecha de demostracion el reloj sigue avanzando al mismo ritmo que
//      la computadora (sincronizado): si se pone el 15/01, mañana sera el 16/01.
//    - No se puede elegir un dia anterior a la fecha actual del sistema.
//      Para volver a la fecha de la computadora hay una accion aparte.
//    - Se guarda en el navegador (localStorage): sigue al recargar la pagina.
//
//  Debe importarse PRIMERO en main.jsx, antes que cualquier otro modulo.
//  PENDIENTE: quitar despues de la demostracion (o dejarlo solo en desarrollo).
// ============================================================

const RealDate = globalThis.Date;
const CLAVE = 'nexa.fechaDemo.offset';
const EVENTO = 'nexa:fecha-demo';

let offset = 0;
try {
    offset = Number(localStorage.getItem(CLAVE)) || 0;
} catch {
    offset = 0;
}

// Date con desplazamiento. Mantiene el mismo prototipo: instanceof Date sigue funcionando.
function FechaSistema(...args) {
    if (!new.target) return new RealDate(RealDate.now() + offset).toString();
    return args.length === 0 ? new RealDate(RealDate.now() + offset) : new RealDate(...args);
}
FechaSistema.prototype = RealDate.prototype;
FechaSistema.now = () => RealDate.now() + offset;
FechaSistema.parse = RealDate.parse;
FechaSistema.UTC = RealDate.UTC;
globalThis.Date = FechaSistema;

const inicioDia = (d) => new RealDate(d.getFullYear(), d.getMonth(), d.getDate());
const guardar = () => {
    try {
        if (offset) localStorage.setItem(CLAVE, String(offset));
        else localStorage.removeItem(CLAVE);
    } catch { /* sin almacenamiento: dura hasta recargar */ }
    window.dispatchEvent(new Event(EVENTO));
};

export const EVENTO_FECHA_DEMO = EVENTO;
export const fechaComputadora = () => new RealDate();
export const fechaSistema = () => new RealDate(RealDate.now() + offset);
export const demoActiva = () => offset !== 0;

// 'YYYY-MM-DD' de hoy segun el sistema (para el minimo del selector)
export const hoySistemaIso = () => {
    const d = fechaSistema();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// Pone la fecha de demostracion (conserva la hora actual de la computadora).
// No permite un dia anterior a la fecha actual del sistema.
export const fijarFechaDemo = (iso) => {
    const [y, m, d] = String(iso || '').split('-').map(Number);
    if (!y || !m || !d) throw new Error('Elija una fecha valida.');
    const ahora = new RealDate();
    const objetivo = new RealDate(y, m - 1, d, ahora.getHours(), ahora.getMinutes(), ahora.getSeconds());
    if (inicioDia(objetivo) < inicioDia(fechaSistema())) {
        throw new Error('No se puede volver a una fecha anterior a la fecha actual del sistema.');
    }
    offset = objetivo.getTime() - RealDate.now();
    if (Math.abs(offset) < 60000) offset = 0;
    guardar();
};

// Vuelve a la fecha de la computadora
export const quitarFechaDemo = () => {
    offset = 0;
    guardar();
};
