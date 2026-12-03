import { Navigate } from 'react-router-dom';
import { usePermisos } from '../hooks/usePermisos';
import AccesoRestringido from '../pages/AccesoRestringido/AccesoRestringido';

// /comunicados -> la pantalla de comunicados que el rol puede ver
export default function IrAComunicados() {
  const { puede } = usePermisos();
  if (puede('comunicados.enviados')) return <Navigate to="/comunicados/enviados" replace />;
  if (puede('comunicados.recibidos')) return <Navigate to="/comunicados/recibidos" replace />;
  return <AccesoRestringido />;
}
