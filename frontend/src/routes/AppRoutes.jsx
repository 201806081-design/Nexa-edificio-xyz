import { Routes, Route, Navigate } from 'react-router-dom';
import Login from '../pages/Login/Login';
import RecuperarContrasena from '../pages/Auth/RecuperarContrasena';
import RevisaCorreo from '../pages/Auth/RevisaCorreo';
import CrearNuevaContrasena from '../pages/Auth/CrearNuevaContrasena';
import ContrasenaActualizada from '../pages/Auth/ContrasenaActualizada';
import EnlaceVencido from '../pages/Auth/EnlaceVencido';
import CambiarContrasena from '../pages/Auth/CambiarContrasena';
import MisPagos from '../pages/Finanzas/MisPagos';
import Recibidos from '../pages/Comunicados/Recibidos';
import Reservas from '../pages/Servicios/Reservas';
import Incidentes from '../pages/Servicios/Incidentes';
import Agenda from '../pages/Servicios/Agenda';
import Mantenimiento from '../pages/Servicios/Mantenimiento';
import PanelIndicadores from '../pages/Reportes/PanelIndicadores';
import IrAComunicados from './IrAComunicados';
import Dashboard from '../pages/Dashboard/Dashboard';
import Usuarios from '../pages/Usuarios/Usuarios';
import Permisos from '../pages/Permisos/Permisos';
import Copropietarios from '../pages/Copropietarios/Copropietarios';
import RegistrarPersona from '../pages/Copropietarios/RegistrarPersona';
import DetallePersona from '../pages/Copropietarios/DetallePersona';
import EditarPersona from '../pages/Copropietarios/EditarPersona';
import Unidades from '../pages/Unidades/Unidades';
import RegistrarUnidad from '../pages/Unidades/RegistrarUnidad';
import DetalleUnidad from '../pages/Unidades/DetalleUnidad';
import EditarUnidad from '../pages/Unidades/EditarUnidad';
import HistorialOcupantes from '../pages/Unidades/HistorialOcupantes';
import GestionFinanciera from '../pages/Finanzas/GestionFinanciera';
import Expensas from '../pages/Finanzas/Expensas';
import ConfiguracionFinanciera from '../pages/Finanzas/ConfiguracionFinanciera';
import Pagos from '../pages/Finanzas/Pagos';
import RegistrarPago from '../pages/Finanzas/RegistrarPago';
import PagoRegistrado from '../pages/Finanzas/PagoRegistrado';
import ConciliacionBancaria from '../pages/Finanzas/ConciliacionBancaria';
import CajaBancos from '../pages/Finanzas/CajaBancos';
import RegistrarAnticipo from '../pages/Finanzas/RegistrarAnticipo';
import AnticipoRegistrado from '../pages/Finanzas/AnticipoRegistrado';
import CrearPlanCuotas from '../pages/Finanzas/CrearPlanCuotas';
import GenerarExpensas from '../pages/Finanzas/GenerarExpensas';
import EstadoCuenta from '../pages/Finanzas/EstadoCuenta';
import IngresosGastos from '../pages/Finanzas/IngresosGastos';
import RegistrarMovimiento from '../pages/Finanzas/RegistrarMovimiento';
import DetalleMovimiento from '../pages/Finanzas/DetalleMovimiento';
import CentroReportes from '../pages/Reportes/CentroReportes';
import EstadoFinanciero from '../pages/Reportes/EstadoFinanciero';
import BalanceMensual from '../pages/Reportes/BalanceMensual';
import FlujoCaja from '../pages/Reportes/FlujoCaja';
import ListaMorosos from '../pages/Reportes/ListaMorosos';
import Mora from '../pages/Finanzas/Mora';
// HU-AP-01 Administracion de personal
import Empleados from '../pages/Personal/Empleados';
import Planilla from '../pages/Personal/Planilla';
import HistorialPagos from '../pages/Personal/HistorialPagos';
// HU-CO-01 Comunicados
import Elaborar from '../pages/Comunicados/Elaborar';
import Enviados from '../pages/Comunicados/Enviados';
import Borradores from '../pages/Comunicados/Borradores';
import ProtectedRoute from './ProtectedRoute';

// Cada ruta exige el permiso de su pantalla (constants/permisos.js > PANTALLAS).
// Las sub-rutas (registrar, detalle, editar, configuracion...) usan el de su pantalla.
export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      {/* Recuperacion de contrasena (HU-SE-03) - rutas publicas */}
      <Route path="/recuperar-contrasena" element={<RecuperarContrasena />} />
      <Route path="/recuperar-contrasena/enviado" element={<RevisaCorreo />} />
      <Route path="/restablecer-contrasena" element={<CrearNuevaContrasena />} />
      <Route path="/restablecer-contrasena/listo" element={<ContrasenaActualizada />} />
      <Route path="/enlace-vencido" element={<EnlaceVencido />} />
      {/* Cambiar la propia contraseña (recomendado si aun usa la inicial 1234; no es obligatorio) */}
      <Route path="/cambiar-contrasena" element={<CambiarContrasena />} />

      <Route path="/dashboard" element={<ProtectedRoute pantalla="inicio"><Dashboard /></ProtectedRoute>} />
      <Route path="/usuarios" element={<ProtectedRoute pantalla="usuarios"><Usuarios /></ProtectedRoute>} />
      <Route path="/permisos" element={<ProtectedRoute pantalla="permisos"><Permisos /></ProtectedRoute>} />

      <Route path="/copropietarios" element={<ProtectedRoute pantalla="copropietarios"><Copropietarios /></ProtectedRoute>} />
      <Route path="/copropietarios/registrar" element={<ProtectedRoute pantalla="copropietarios" gestionar><RegistrarPersona /></ProtectedRoute>} />
      <Route path="/copropietarios/:id" element={<ProtectedRoute pantalla="copropietarios"><DetallePersona /></ProtectedRoute>} />
      <Route path="/copropietarios/:id/editar" element={<ProtectedRoute pantalla="copropietarios" gestionar><EditarPersona /></ProtectedRoute>} />

      <Route path="/unidades" element={<ProtectedRoute pantalla="unidades"><Unidades /></ProtectedRoute>} />
      <Route path="/unidades/registrar" element={<ProtectedRoute pantalla="unidades" gestionar><RegistrarUnidad /></ProtectedRoute>} />
      <Route path="/unidades/historial" element={<ProtectedRoute pantalla="unidades"><HistorialOcupantes /></ProtectedRoute>} />
      <Route path="/unidades/:id" element={<ProtectedRoute pantalla="unidades"><DetalleUnidad /></ProtectedRoute>} />
      <Route path="/unidades/:id/editar" element={<ProtectedRoute pantalla="unidades" gestionar><EditarUnidad /></ProtectedRoute>} />

      <Route path="/finanzas" element={<ProtectedRoute pantalla="finanzas.resumen"><GestionFinanciera /></ProtectedRoute>} />
      {/* El Dashboard financiero se unio al Resumen */}
      <Route path="/finanzas/dashboard" element={<Navigate to="/finanzas" replace />} />
      <Route path="/finanzas/expensas" element={<ProtectedRoute pantalla="finanzas.expensas"><Expensas /></ProtectedRoute>} />
      <Route path="/finanzas/pagos" element={<ProtectedRoute pantalla="finanzas.pagos"><Pagos /></ProtectedRoute>} />
      <Route path="/finanzas/pagos/registrar" element={<ProtectedRoute pantalla="finanzas.pagos" gestionar><RegistrarPago /></ProtectedRoute>} />
      <Route path="/finanzas/pagos/registrado" element={<ProtectedRoute pantalla="finanzas.pagos"><PagoRegistrado /></ProtectedRoute>} />
      <Route path="/finanzas/pagos/conciliacion" element={<Navigate to="/finanzas/caja-bancos/conciliacion" replace />} />
      <Route path="/finanzas/pagos/anticipo" element={<ProtectedRoute pantalla="finanzas.pagos" gestionar><RegistrarAnticipo /></ProtectedRoute>} />
      <Route path="/finanzas/pagos/anticipo/registrado" element={<ProtectedRoute pantalla="finanzas.pagos"><AnticipoRegistrado /></ProtectedRoute>} />
      {/* 5.2 Pagos parciales en cuotas */}
      <Route path="/finanzas/pagos/plan-cuotas" element={<ProtectedRoute pantalla="finanzas.pagos" gestionar><CrearPlanCuotas /></ProtectedRoute>} />
      <Route path="/finanzas/configuracion" element={<ProtectedRoute pantalla="finanzas.expensas" gestionar><ConfiguracionFinanciera /></ProtectedRoute>} />
      <Route path="/finanzas/expensas/generar" element={<ProtectedRoute pantalla="finanzas.expensas" gestionar><GenerarExpensas /></ProtectedRoute>} />
      <Route path="/finanzas/estado-cuenta" element={<ProtectedRoute pantalla="finanzas.estadoCuenta"><EstadoCuenta /></ProtectedRoute>} />
      <Route path="/finanzas/ingresos-gastos" element={<ProtectedRoute pantalla="finanzas.ingresosGastos"><IngresosGastos /></ProtectedRoute>} />
      <Route path="/finanzas/ingresos-gastos/registrar" element={<ProtectedRoute pantalla="finanzas.ingresosGastos" gestionar><RegistrarMovimiento /></ProtectedRoute>} />
      <Route path="/finanzas/ingresos-gastos/:id" element={<ProtectedRoute pantalla="finanzas.ingresosGastos"><DetalleMovimiento /></ProtectedRoute>} />
      <Route path="/finanzas/flujo-caja" element={<Navigate to="/reportes/flujo-caja" replace />} />
      <Route path="/finanzas/caja-bancos" element={<ProtectedRoute pantalla="finanzas.cajaBancos"><CajaBancos /></ProtectedRoute>} />
      <Route path="/finanzas/caja-bancos/conciliacion" element={<ProtectedRoute pantalla="finanzas.cajaBancos"><ConciliacionBancaria /></ProtectedRoute>} />
      <Route path="/finanzas/mora" element={<ProtectedRoute pantalla="finanzas.mora"><Mora /></ProtectedRoute>} />
      <Route path="/finanzas/mis-pagos" element={<ProtectedRoute pantalla="finanzas.misPagos"><MisPagos /></ProtectedRoute>} />

      {/* HU-AP-01 Administracion de personal */}
      <Route path="/personal/empleados" element={<ProtectedRoute pantalla="personal.empleados"><Empleados /></ProtectedRoute>} />
      <Route path="/personal/planilla" element={<ProtectedRoute pantalla="personal.planilla"><Planilla /></ProtectedRoute>} />
      <Route path="/personal/historial-pagos" element={<ProtectedRoute pantalla="personal.historialPagos"><HistorialPagos /></ProtectedRoute>} />

      {/* HU-CO-01 Comunicados */}
      <Route path="/comunicados/elaborar" element={<ProtectedRoute pantalla="comunicados.elaborar" gestionar><Elaborar /></ProtectedRoute>} />
      <Route path="/comunicados/enviados" element={<ProtectedRoute pantalla="comunicados.enviados"><Enviados /></ProtectedRoute>} />
      <Route path="/comunicados/borradores" element={<ProtectedRoute pantalla="comunicados.borradores"><Borradores /></ProtectedRoute>} />
      <Route path="/comunicados/recibidos" element={<ProtectedRoute pantalla="comunicados.recibidos"><Recibidos /></ProtectedRoute>} />
      {/* Las notificaciones de comunicados llevan aqui: Enviados (administracion) o Recibidos (residente) */}
      <Route path="/comunicados" element={<ProtectedRoute><IrAComunicados /></ProtectedRoute>} />

      <Route path="/reservas" element={<ProtectedRoute pantalla="reservas"><Reservas /></ProtectedRoute>} />
      <Route path="/incidentes" element={<ProtectedRoute pantalla="incidentes"><Incidentes /></ProtectedRoute>} />
      <Route path="/agenda" element={<ProtectedRoute pantalla="agenda"><Agenda /></ProtectedRoute>} />
      <Route path="/mantenimiento" element={<ProtectedRoute pantalla="mantenimiento"><Mantenimiento /></ProtectedRoute>} />
      <Route path="/reportes/indicadores" element={<ProtectedRoute pantalla="reportes.indicadores"><PanelIndicadores /></ProtectedRoute>} />

      {/* HU-RE-01 Reportes financieros */}
      <Route path="/reportes" element={<ProtectedRoute pantalla="reportes.centro"><CentroReportes /></ProtectedRoute>} />
      <Route path="/reportes/estado-financiero" element={<ProtectedRoute pantalla="reportes.estadoFinanciero"><EstadoFinanciero /></ProtectedRoute>} />
      <Route path="/reportes/balance-mensual" element={<ProtectedRoute pantalla="reportes.balanceMensual"><BalanceMensual /></ProtectedRoute>} />
      <Route path="/reportes/flujo-caja" element={<ProtectedRoute pantalla="reportes.flujoCaja"><FlujoCaja /></ProtectedRoute>} />
      <Route path="/reportes/morosos" element={<ProtectedRoute pantalla="reportes.morosos"><ListaMorosos /></ProtectedRoute>} />
      {/* Estos dos reportes se consultan y exportan desde su pantalla de Finanzas */}
      <Route path="/reportes/ingresos-gastos" element={<Navigate to="/finanzas/ingresos-gastos" replace />} />
      <Route path="/reportes/historial-departamento" element={<Navigate to="/finanzas/estado-cuenta" replace />} />

      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}