import { useEffect, useState } from 'react';
import { EVENTO_FECHA_DEMO } from '../utils/fechaDemo';

// Dia actual segun la fecha de la computadora: '2026-11-30' (solo sirve para comparar)
const diaDeHoy = () => {
    const d = new Date();
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

// Devuelve el dia del sistema y cambia apenas se cambia la fecha de la computadora.
// - Revisa cada segundo.
// - Revisa tambien al volver a la pestaña o a la ventana del navegador: Chrome frena
//   los temporizadores de las pestañas en segundo plano (hasta 1 vez por minuto), por eso
//   antes el cambio tardaba en verse. Al volver de la configuracion de Windows se ve al instante.
export function useDiaDelSistema() {
    const [dia, setDia] = useState(diaDeHoy);

    useEffect(() => {
        const revisar = () => setDia((anterior) => {
            const actual = diaDeHoy();
            return actual === anterior ? anterior : actual;
        });
        const intervalo = setInterval(revisar, 1000);
        window.addEventListener('focus', revisar);
        document.addEventListener('visibilitychange', revisar);
        // Al cambiar la fecha de demostracion, la pantalla se actualiza al instante
        window.addEventListener(EVENTO_FECHA_DEMO, revisar);
        return () => {
            window.removeEventListener(EVENTO_FECHA_DEMO, revisar);
            clearInterval(intervalo);
            window.removeEventListener('focus', revisar);
            document.removeEventListener('visibilitychange', revisar);
        };
    }, []);

    return dia;
}
