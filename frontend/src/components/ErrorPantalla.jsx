import { Component } from 'react';
import { Box, Paper, Typography, Button } from '@mui/material';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';

// Si una pantalla falla al dibujarse, en vez de dejar la pagina en blanco
// muestra este aviso. No recarga la pagina: los datos de prueba (mocks)
// registrados hasta ahora se conservan. Se limpia solo al cambiar de pantalla
// (prop "ruta").
export default class ErrorPantalla extends Component {
    state = { error: null, ruta: this.props.ruta };

    static getDerivedStateFromError(error) {
        return { error };
    }

    static getDerivedStateFromProps(props, state) {
        if (props.ruta !== state.ruta) return { error: null, ruta: props.ruta };
        return null;
    }

    componentDidCatch(error, info) {
        console.error('Error en la pantalla', this.props.ruta, error, info?.componentStack);
    }

    render() {
        if (!this.state.error) return this.props.children;
        return (
            <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', bgcolor: '#F1F5FA', p: 2 }}>
                <Paper sx={{ p: 4, borderRadius: 3, maxWidth: 480, textAlign: 'center' }}>
                    <WarningAmberIcon sx={{ fontSize: 48, color: '#D9534F', mb: 1 }} />
                    <Typography variant="h5" sx={{ fontWeight: 700, mb: 1 }}>Algo salio mal en esta pantalla</Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                        Los datos que registraste se conservan. Vuelve a la pantalla anterior o al inicio y continua.
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 1, justifyContent: 'center', flexWrap: 'wrap' }}>
                        <Button variant="outlined" onClick={() => window.history.back()}>Volver</Button>
                        <Button variant="outlined" onClick={() => this.setState({ error: null })}>Reintentar</Button>
                        <Button variant="contained" onClick={() => this.props.onInicio?.()}>Ir al inicio</Button>
                    </Box>
                </Paper>
            </Box>
        );
    }
}
