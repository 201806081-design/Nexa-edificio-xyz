import { useState, useMemo } from 'react';
import {
    Box, Typography, Paper, Chip, TextField, InputAdornment, Dialog, DialogTitle, DialogContent,
    DialogActions, Button, ToggleButton, ToggleButtonGroup,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import CampaignOutlinedIcon from '@mui/icons-material/CampaignOutlined';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import DashboardLayout from '../../layouts/DashboardLayout';
import { useAuth } from '../../hooks/useAuth';
import { deptoDeUsuario } from '../../constants/usuariosMock';
import { comunicadosDeDepto, comunicadoLeido, marcarComunicadoLeido } from '../../constants/comunicadosMock';

const colorPrioridad = (p) => {
    if (p === 'Urgente') return { bgcolor: '#FBEAE9', color: '#D9534F' };
    if (p === 'Importante') return { bgcolor: '#FDF0D5', color: '#B6802A' };
    return { bgcolor: '#E4EEF5', color: '#1F5F8B' };
};

// 12.3 Recepcion de comunicados: el residente ve los comunicados que la
// administracion envio a su departamento (a todos, a su piso o a morosos).
export default function Recibidos() {
    const { user } = useAuth();
    const depto = user?.depto ?? deptoDeUsuario(user);
    const usuarioId = user?.id ?? user?.usuario;
    const [busqueda, setBusqueda] = useState('');
    const [filtro, setFiltro] = useState('todos');
    const [abierto, setAbierto] = useState(null);
    const [tick, setTick] = useState(0);

    // eslint-disable-next-line react-hooks/exhaustive-deps
    const lista = useMemo(() => (depto ? comunicadosDeDepto(depto) : []), [depto, tick]);
    const noLeidos = lista.filter((c) => !comunicadoLeido(c.id, usuarioId)).length;
    const visibles = lista.filter((c) => (filtro === 'todos' || !comunicadoLeido(c.id, usuarioId))
        && `${c.titulo} ${c.mensaje}`.toLowerCase().includes(busqueda.trim().toLowerCase()));

    const abrir = (c) => {
        setAbierto(c);
        marcarComunicadoLeido(c.id, usuarioId);
        setTick((t) => t + 1);
    };

    const descargarAdjunto = (adj) => {
        if (!adj?.file) return;
        const url = URL.createObjectURL(adj.file);
        const a = document.createElement('a');
        a.href = url; a.download = adj.name; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    return (
        <DashboardLayout>
            <Typography variant="h1" color="primary.main" sx={{ mb: 0.5 }}>Comunicados</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Avisos de la administración para el Depto. {depto ?? '—'}
                {noLeidos > 0 && <> · <strong>{noLeidos} sin leer</strong></>}
            </Typography>

            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center', mb: 2 }}>
                <TextField size="small" placeholder="Buscar comunicado" value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
                    sx={{ flex: 1, minWidth: 220 }}
                    slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon /></InputAdornment> } }} />
                <ToggleButtonGroup exclusive size="small" value={filtro} onChange={(e, v) => v && setFiltro(v)}>
                    <ToggleButton value="todos" sx={{ textTransform: 'none', px: 2 }}>Todos</ToggleButton>
                    <ToggleButton value="noLeidos" sx={{ textTransform: 'none', px: 2 }}>Sin leer</ToggleButton>
                </ToggleButtonGroup>
            </Box>

            {visibles.length === 0 ? (
                <Paper sx={{ p: 4, borderRadius: 3, textAlign: 'center', color: 'text.secondary' }}>
                    <CampaignOutlinedIcon sx={{ fontSize: 40, mb: 1 }} />
                    <Typography variant="body2">{lista.length === 0 ? 'Todavía no recibiste comunicados.' : 'No hay comunicados con ese filtro.'}</Typography>
                </Paper>
            ) : (
                <Box sx={{ display: 'grid', gap: 1.5 }}>
                    {visibles.map((c) => {
                        const leido = comunicadoLeido(c.id, usuarioId);
                        return (
                            <Paper key={c.id} onClick={() => abrir(c)} role="button" tabIndex={0}
                                onKeyDown={(e) => { if (e.key === 'Enter') abrir(c); }}
                                sx={{
                                    p: 2, borderRadius: 2, cursor: 'pointer', borderLeft: `4px solid ${leido ? '#CFDCEA' : '#1F5F8B'}`,
                                    '&:hover': { bgcolor: '#F8FAFC' },
                                }}>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', mb: 0.5 }}>
                                    <Typography variant="body1" sx={{ fontWeight: leido ? 600 : 800, flex: 1, minWidth: 0 }}>{c.titulo}</Typography>
                                    {c.prioridad !== 'Normal' && <Chip size="small" label={c.prioridad} sx={{ height: 20, fontWeight: 600, ...colorPrioridad(c.prioridad) }} />}
                                    {!leido && <Chip size="small" label="Nuevo" sx={{ height: 20, bgcolor: '#1F5F8B', color: '#fff', fontWeight: 600 }} />}
                                </Box>
                                <Typography variant="body2" color="text.secondary" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                                    {c.mensaje}
                                </Typography>
                                <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.5 }}>
                                    {c.fecha} · {c.autor}
                                    {c.adjunto && <><AttachFileIcon sx={{ fontSize: 14, ml: 1 }} /> Adjunto</>}
                                </Typography>
                            </Paper>
                        );
                    })}
                </Box>
            )}

            <Dialog open={!!abierto} onClose={() => setAbierto(null)} fullWidth maxWidth="sm">
                {abierto && (
                    <>
                        <DialogTitle sx={{ pr: 3 }}>
                            {abierto.titulo}
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                                {abierto.fecha} · {abierto.autor} · Prioridad {abierto.prioridad}
                            </Typography>
                        </DialogTitle>
                        <DialogContent dividers>
                            <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{abierto.mensaje}</Typography>
                            {abierto.adjunto && (
                                <Box sx={{ mt: 2 }}>
                                    <Chip icon={<AttachFileIcon />} label={typeof abierto.adjunto === 'string' ? abierto.adjunto : abierto.adjunto.name}
                                        onClick={abierto.adjunto.file ? () => descargarAdjunto(abierto.adjunto) : undefined}
                                        clickable={!!abierto.adjunto.file} />
                                    {!abierto.adjunto.file && (
                                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                                            El archivo se podrá descargar cuando el sistema guarde los adjuntos en el servidor.
                                        </Typography>
                                    )}
                                </Box>
                            )}
                        </DialogContent>
                        <DialogActions><Button onClick={() => setAbierto(null)}>Cerrar</Button></DialogActions>
                    </>
                )}
            </Dialog>
        </DashboardLayout>
    );
}
