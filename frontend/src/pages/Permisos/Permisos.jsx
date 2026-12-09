import { useState } from 'react';
import {
  Typography, Paper, Tabs, Tab, Checkbox, Button, Box, Tooltip, Alert, Snackbar, Divider, FormControlLabel,
} from '@mui/material';
import LockIcon from '@mui/icons-material/Lock';
import DashboardLayout from '../../layouts/DashboardLayout';
import { usePermisos } from '../../hooks/usePermisos';
import {
  ROLES, GRUPOS, esPermisoFijo, pantallasDeRol, esGestionable, claveGestion, rolPuedeGestionar,
} from '../../constants/permisos';

const LISTA_ROLES = Object.values(ROLES);

const motivoFijo = (rol, clave) => {
  if (clave === 'inicio') return 'Siempre activo: es la pantalla de entrada al sistema';
  if (rol === ROLES.ADMINISTRADOR) return 'El Administrador tiene todos los permisos por defecto: no se pueden cambiar';
  return `Siempre activo para ${rol}`;
};

const mismaLista = (a = [], b = []) => a.length === b.length && a.every((c) => b.includes(c));

export default function Permisos() {
  const { permisos, guardarRol, puedeGestionar } = usePermisos();
  // Solo quien gestiona "Permisos por rol" puede cambiarlos (el Administrador); los demas solo ven
  const editable = puedeGestionar('permisos');
  const [tab, setTab] = useState(0);
  const rol = LISTA_ROLES[tab];

  // Borrador de cambios por rol (se edita aqui y se aplica al guardar)
  const [borrador, setBorrador] = useState(() => ({ ...permisos }));
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState(null); // { tipo, texto }

  const seleccion = borrador[rol] ?? [];
  const hayCambios = (r) => !mismaLista(borrador[r], permisos?.[r]);

  // Ver: al quitarlo tambien se quita Gestionar. Gestionar: al marcarlo tambien se marca Ver.
  const marcar = (claves, activar) => {
    const editables = claves.filter((c) => !esPermisoFijo(rol, c));
    setBorrador((b) => {
      const actual = new Set(b[rol] ?? []);
      editables.forEach((c) => {
        if (activar) actual.add(c);
        else { actual.delete(c); actual.delete(claveGestion(c)); }
      });
      return { ...b, [rol]: [...actual] };
    });
  };
  const marcarGestion = (clave, activar) => {
    if (esPermisoFijo(rol, claveGestion(clave))) return;
    setBorrador((b) => {
      const actual = new Set(b[rol] ?? []);
      if (activar) { actual.add(claveGestion(clave)); actual.add(clave); } else actual.delete(claveGestion(clave));
      return { ...b, [rol]: [...actual] };
    });
  };

  const guardar = async () => {
    setGuardando(true);
    try {
      const guardados = await guardarRol(rol, seleccion);
      setBorrador((b) => ({ ...b, [rol]: guardados }));
      setAviso({ tipo: 'success', texto: `Permisos de ${rol} guardados.` });
    } catch {
      setAviso({ tipo: 'error', texto: 'No se pudieron guardar los permisos. Intenta de nuevo.' });
    } finally {
      setGuardando(false);
    }
  };

  const descartar = () => setBorrador((b) => ({ ...b, [rol]: [...(permisos?.[rol] ?? [])] }));

  return (
    <DashboardLayout>
      <Typography variant="h1" sx={{ fontSize: '2rem', mb: 0.5 }}>
        Permisos por rol
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        Elige que pantallas puede ver cada rol y en cuales puede gestionar. Al guardar, el menu y los accesos de ese rol se actualizan.
      </Typography>

      <Paper sx={{ borderRadius: 3, overflow: 'hidden' }}>
        <Tabs value={tab} onChange={(e, v) => setTab(v)} variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile>
          {LISTA_ROLES.map((r) => (
            <Tab key={r} label={hayCambios(r) ? `${r} •` : r} sx={{ flexGrow: 1 }} />
          ))}
        </Tabs>
        <Divider />

        <Box sx={{ p: { xs: 2, md: 3 } }}>
          {rol === ROLES.RESIDENTE && (
            <Alert severity="info" sx={{ mb: 2 }}>
              El residente (copropietario o inquilino) solo ve lo de su propio departamento en Expensas,
              Estado de cuenta y Mora, en modo lectura. Paga con QR y solicita planes de cuotas desde Mis pagos.
              Si le das otra pantalla, la verá completa como el personal del edificio.
            </Alert>
          )}

          {rolPuedeGestionar(rol) && rol !== ROLES.ADMINISTRADOR && (
            <Alert severity="info" icon={false} sx={{ mb: 2, bgcolor: '#E4EEF5', color: 'text.primary' }}>
              <strong>Ver</strong>: entra a la pantalla y consulta. <strong>Gestionar</strong>: además puede hacer las acciones
              de esa pantalla (generar expensas, registrar pagos, editar, eliminar, aprobar...). {rol} empieza solo con Ver.
            </Alert>
          )}
          {!editable && (
            <Alert severity="warning" sx={{ mb: 2 }}>Solo el Administrador puede cambiar los permisos. Aquí solo puedes verlos.</Alert>
          )}
          {rol === ROLES.ADMINISTRADOR && (
            <Alert severity="info" sx={{ mb: 2 }}>
              El Administrador tiene todos los permisos por defecto y no se pueden cambiar.
            </Alert>
          )}
          {GRUPOS.map((grupo) => {
            const pantallas = pantallasDeRol(rol).filter((p) => p.grupo === grupo);
            if (pantallas.length === 0) return null;
            const claves = pantallas.map((p) => p.clave);
            const marcadas = claves.filter((c) => seleccion.includes(c)).length;
            const todasFijas = claves.every((c) => esPermisoFijo(rol, c));
            return (
              <Box key={grupo} sx={{ mb: 2.5 }}>
                {/* Cabecera del grupo: marca o quita todas sus pantallas */}
                <Box sx={{ display: 'flex', alignItems: 'center', bgcolor: '#F3F6FA', borderRadius: 2, pr: 2 }}>
                  <Checkbox
                    checked={marcadas === claves.length}
                    indeterminate={marcadas > 0 && marcadas < claves.length}
                    disabled={todasFijas || !editable}
                    onChange={(e) => marcar(claves, e.target.checked)}
                    slotProps={{ input: { 'aria-label': `Todas las pantallas de ${grupo}` } }}
                  />
                  <Typography sx={{ fontWeight: 700, flexGrow: 1 }}>{grupo}</Typography>
                  <Typography variant="body2" color="text.secondary">{marcadas} de {claves.length}</Typography>
                </Box>

                {pantallas.map((p) => {
                  const fijo = esPermisoFijo(rol, p.clave);
                  return (
                    <Box key={p.clave} sx={{ display: 'flex', alignItems: 'center', pl: { xs: 1, sm: 3 }, py: 0.25, borderBottom: '1px solid #EEF2F7' }}>
                      <Checkbox
                        checked={seleccion.includes(p.clave)}
                        disabled={fijo || !editable}
                        onChange={(e) => marcar([p.clave], e.target.checked)}
                        slotProps={{ input: { 'aria-label': p.nombre } }}
                      />
                      <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>{p.nombre}</Typography>
                        <Typography variant="caption" color="text.secondary">{p.descripcion}</Typography>
                      </Box>
                      {esGestionable(p.clave) && rolPuedeGestionar(rol) && (
                        <FormControlLabel
                          sx={{ ml: 1, mr: 0, flexShrink: 0 }}
                          label={<Typography variant="caption" sx={{ fontWeight: 600 }}>Gestionar</Typography>}
                          control={(
                            <Checkbox size="small"
                              checked={seleccion.includes(claveGestion(p.clave))}
                              disabled={esPermisoFijo(rol, claveGestion(p.clave)) || !editable}
                              onChange={(e) => marcarGestion(p.clave, e.target.checked)}
                              slotProps={{ input: { 'aria-label': `Gestionar ${p.nombre}` } }} />
                          )}
                        />
                      )}
                      {fijo && (
                        <Tooltip title={motivoFijo(rol, p.clave)}>
                          <LockIcon fontSize="small" sx={{ color: 'text.secondary', ml: 1 }} />
                        </Tooltip>
                      )}
                    </Box>
                  );
                })}
              </Box>
            );
          })}

          <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 2, mt: 3, flexWrap: 'wrap' }}>
            <Button variant="outlined" onClick={descartar} disabled={!editable || !hayCambios(rol) || guardando}>
              Descartar cambios
            </Button>
            <Button variant="contained" onClick={guardar} disabled={!editable || !hayCambios(rol) || guardando}>
              {guardando ? 'Guardando...' : `Guardar permisos de ${rol}`}
            </Button>
          </Box>
        </Box>
      </Paper>

      <Snackbar open={!!aviso} autoHideDuration={3500} onClose={() => setAviso(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}>
        {aviso ? <Alert severity={aviso.tipo} onClose={() => setAviso(null)} sx={{ width: '100%' }}>{aviso.texto}</Alert> : undefined}
      </Snackbar>
    </DashboardLayout>
  );
}
