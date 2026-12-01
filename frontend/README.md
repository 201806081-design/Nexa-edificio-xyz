# Frontend — Sistema Integral de Administración del Edificio XYZ

Interfaz web del proyecto **Nexa**. Es una SPA hecha con React y Vite que cubre
seguridad (login, usuarios y permisos), copropietarios, unidades, finanzas,
personal, comunicados y reportes.

## Stack

| Uso | Tecnología |
|---|---|
| Lenguaje | JavaScript (ES modules) + JSX. No se usa TypeScript |
| Librería de UI | React 19 |
| Build y servidor de desarrollo | Vite 8 (`@vitejs/plugin-react`) |
| Componentes y estilos | Material UI 9 (`@mui/material`, `@mui/icons-material`) con Emotion |
| Tipografía | Roboto (`@fontsource/roboto`) |
| Navegación | React Router 7 (`react-router-dom`) |
| Peticiones HTTP | Axios (token JWT en cada petición) |
| Gráficos | Recharts |
| Exportar a PDF | jsPDF + jspdf-autotable |
| Exportar a Excel | Generador propio de `.xlsx` sin dependencias ([src/utils/xlsx.js](src/utils/xlsx.js)) |
| Códigos QR | qrcode.react |
| Lint | Oxlint |

## Requisitos

- **Node.js 20.19 o posterior** (o 22.12 o posterior). Vite 8 no arranca con
  versiones más antiguas de Node 20.
- npm (viene con Node).

## Cómo correrlo

```bash
cd frontend
cp .env.example .env
npm ci
npm run dev
```

La interfaz queda en `http://localhost:5173`.

| Script | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo con recarga en caliente |
| `npm run build` | Build de producción en `dist/` |
| `npm run preview` | Sirve el build de `dist/` para revisarlo |
| `npm run lint` | Revisa el código con Oxlint (lo mismo que corre el CI) |

## Datos de prueba (mocks) y backend

Por ahora casi todo el frontend funciona con **datos de prueba (mocks)**, no
con la API. Sirven para simular cómo va a funcionar el sistema cuando se
integre el backend.

- Los datos están en [src/constants/](src/constants/), en los archivos
  `*Mock.js` (copropietarios, unidades, expensas, pagos, movimientos, personal,
  comunicados, reportes, etc.).
- Viven **en memoria**: lo que se registra o edita se pierde al recargar la
  página.
- **El sistema funciona sin el backend.** Lo único que intenta usar la API es
  el login de las cuentas del seed (`usuario1`, `usuario2`, `usuario3`, contraseña
  `1234`), con `POST /api/auth/login`. Si el backend no responde, esas cuentas
  entran con los mocks. Si el backend está corriendo, se respeta su respuesta.
- Las cuentas creadas desde el frontend (residentes y usuarios nuevos) se
  validan con los mocks ([src/constants/usuariosMock.js](src/constants/usuariosMock.js)),
  con la contraseña inicial `1234`.
- El envío de correos y los permisos por rol están simulados. Se pasan a la API
  con las banderas del `.env` (ver abajo), sin tocar el código.

## Variables de entorno

Se copian de [.env.example](.env.example) a `.env`:

| Variable | Valor por defecto | Para qué sirve |
|---|---|---|
| `VITE_API_BASE_URL` | `http://localhost:8000/api` | URL de la API del backend |
| `VITE_CORREO_BACKEND` | `false` | `true` cuando exista `POST /api/correo/credenciales`. Con `false` el envío de credenciales se simula |
| `VITE_PERMISOS_BACKEND` | `false` | `true` cuando existan `GET /api/permisos` y `PUT /api/permisos/:rol`. Con `false` se usan los permisos de [src/constants/permisos.js](src/constants/permisos.js) |
| `VITE_APP_ENV` | `development` | Entorno |

## Estructura de `src/`

```
src/
├── assets/       # Imágenes
├── components/   # Componentes compartidos (Sidebar, notificaciones, diálogos)
├── constants/    # Datos mock, permisos por pantalla y periodos
├── context/      # AuthContext y PermisosContext
├── hooks/        # useAuth, usePermisos, useNotificaciones, useEnvioCredenciales
├── layouts/      # AuthLayout (login) y DashboardLayout (app con menú lateral)
├── pages/        # Una carpeta por módulo: Login, Auth, Dashboard, Usuarios,
│                 # Permisos, Copropietarios, Unidades, Finanzas, Personal,
│                 # Comunicados, Reportes, AccesoRestringido
├── routes/       # AppRoutes y ProtectedRoute (cada ruta exige el permiso de su pantalla)
├── services/     # Cliente Axios (api.js) y servicios de auth, correo y permisos
├── theme/        # Tema de Material UI
└── utils/        # Exportación de reportes a PDF y Excel
```

## Docker

El [Dockerfile](Dockerfile) construye el build con Node 20 y lo sirve con
Nginx en el puerto 80. Con `docker compose up --build` desde la raíz del repo
queda en `http://localhost:5173`.
