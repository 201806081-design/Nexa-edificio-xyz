## Historia(s) de Usuario
<!-- Ej: HU-FI-01 · Como administrador quiero generar automáticamente las expensas mensuales -->
- HU-__ · 

## Semana / Sprint
Semana __ · Sprint __

## ¿Qué incluye este PR?
- 
- 

## ¿Cómo probarlo?
<!-- Deja solo el bloque que corresponda a tu PR -->

**Backend**
```bash
cd backend && npm install && cp .env.example .env
npx prisma migrate dev && npm run db:seed
npm test && npm run dev
```

**Frontend**
```bash
cd frontend && cp .env.example .env && npm ci
npm run lint && npm run build
npm run dev   # http://localhost:5173
```
Pantallas a revisar: 

## Checklist (Definition of Done)
- [ ] La rama sale de `develop` y el PR apunta a `develop`
- [ ] El código compila y el servidor arranca sin errores
- [ ] El CI está en verde
- [ ] Backend: `npm test` pasa y la documentación de API está actualizada (Postman en `backend/docs/`)
- [ ] Frontend: `npm run lint` y `npm run build` pasan sin errores
- [ ] Revisado por al menos un compañero (Code Review)
- [ ] Tarea movida a **Done** en el tablero
