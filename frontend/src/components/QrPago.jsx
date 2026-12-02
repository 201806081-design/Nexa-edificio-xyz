import { Box, Typography, Button, IconButton, Tooltip } from '@mui/material';
import QrCode2Icon from '@mui/icons-material/QrCode2';
import RefreshIcon from '@mui/icons-material/Refresh';
import ShareIcon from '@mui/icons-material/Share';
import { QRCodeSVG } from 'qrcode.react';
import { formatBs } from '../constants/finanzasMock';

// Icono del edificio que va al centro del QR (colores del design system)
const LOGO = `data:image/svg+xml;utf8,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">'
    + '<rect width="48" height="48" rx="10" fill="#1F5F8B"/>'
    + '<path d="M13 38V11h15v9h7v18z" fill="#fff"/>'
    + '<g fill="#1F5F8B"><rect x="16" y="14" width="3.5" height="3.5"/><rect x="21.5" y="14" width="3.5" height="3.5"/>'
    + '<rect x="16" y="20" width="3.5" height="3.5"/><rect x="21.5" y="20" width="3.5" height="3.5"/>'
    + '<rect x="16" y="26" width="3.5" height="3.5"/><rect x="21.5" y="26" width="3.5" height="3.5"/>'
    + '<rect x="29.5" y="24" width="3" height="3"/><rect x="29.5" y="30" width="3" height="3"/>'
    + '<rect x="19" y="32" width="4" height="6"/></g></svg>',
)}`;

// Validez del QR de prueba: 24 horas desde que se genera
const validoHasta = () => {
    const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
    return `${d.toLocaleDateString('es-BO')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

// Tarjeta de "QR de pago" (de prueba, sin backend): monto, concepto, referencia y banco.
// El contenido del QR es corto para que sea limpio y facil de escanear; cada referencia
// nueva (boton regenerar) produce un QR distinto.
export default function QrPago({ monto, concepto, referencia, banco, onRegenerar, onCompartir }) {
    const valor = `XYZ:${referencia}:${(Number(monto) || 0).toFixed(2)}`;
    return (
        <Box sx={{ border: '1px solid #CFDCEA', borderRadius: 2, overflow: 'hidden', bgcolor: '#fff' }}>
            <Box sx={{ bgcolor: '#1F5F8B', color: '#fff', px: 2, py: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
                <QrCode2Icon fontSize="small" />
                <Typography variant="body2" sx={{ fontWeight: 700, flex: 1 }}>Pagar con QR · Edificio XYZ</Typography>
                {onRegenerar && (
                    <Tooltip title="Generar otro QR">
                        <IconButton size="small" onClick={onRegenerar} sx={{ color: '#fff' }} aria-label="Generar otro QR">
                            <RefreshIcon fontSize="small" />
                        </IconButton>
                    </Tooltip>
                )}
            </Box>

            <Box sx={{ display: 'flex', gap: 2, p: 2, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' }}>
                <Box sx={{ p: 1, border: '1px solid #E4EEF5', borderRadius: 2, lineHeight: 0 }}>
                    <QRCodeSVG value={valor} size={176} level="H" marginSize={1} fgColor="#132B3E"
                        imageSettings={{ src: LOGO, height: 36, width: 36, excavate: true }} />
                </Box>
                <Box sx={{ flex: 1, minWidth: 170 }}>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>Monto a pagar</Typography>
                    <Typography sx={{ fontSize: '1.6rem', fontWeight: 700, color: '#1F5F8B', lineHeight: 1.2, mb: 0.5 }}>
                        {formatBs(monto || 0)}
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>{concepto}</Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>Referencia</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.75, fontFamily: 'monospace' }}>{referencia}</Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>Banco destino</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.75 }} color={banco ? 'text.primary' : 'error.main'}>
                        {banco || 'Sin cuenta bancaria registrada'}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">Valido hasta {validoHasta()}</Typography>
                </Box>
            </Box>

            <Box sx={{ px: 2, pb: 2 }}>
                {onCompartir && (
                    <Button fullWidth variant="contained" startIcon={<ShareIcon />} onClick={onCompartir}>
                        Compartir con el residente
                    </Button>
                )}
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.75, textAlign: 'center' }}>
                    Escanea el codigo con la app de tu banco
                </Typography>
            </Box>
        </Box>
    );
}
