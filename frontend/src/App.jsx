import { useLocation, useNavigate } from 'react-router-dom';
import AppRoutes from './routes/AppRoutes';
import ErrorPantalla from './components/ErrorPantalla';
import { useDiaDelSistema } from './hooks/useDiaDelSistema';

export default function App() {
  const { pathname } = useLocation();
  const navigate = useNavigate();

  // Si cambia la fecha de la computadora, la pantalla actual se vuelve a armar
  // con la fecha nueva (periodos, mora, vencimientos...) sin recargar la pagina,
  // asi no se pierden los datos de prueba registrados.
  const dia = useDiaDelSistema();

  return (
    <ErrorPantalla ruta={pathname} onInicio={() => navigate('/dashboard')}>
      <AppRoutes key={dia} />
    </ErrorPantalla>
  );
}
