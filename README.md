# PinoutLab — Documentación de ECUs y Conectores Automotrices

Aplicación web minimalista en **React + TypeScript + Node/Express + PostgreSQL (Docker)** para diseñar, validar, documentar y exportar diagramas tipo tabla de celdas de ECUs automotrices y sus conectores externos.

## Características principales

- **Catálogo por Vehículo**: Guarda ECUs organizadas por **Marca, Modelo, Año**, motor, código de ECU y estado de validación (`Borrador`, `En validación`, `Validado`).
- **Tablas configurables de ECU**: Define filas y columnas (ej. `2 × 40 = 80 pines`), color de carcasa (Azul, Rojo, Negro, Gris, etc.), numeración (números, letras o alfanumérico) y dirección.
- **Versión Espejo automática**: Alterna entre **Vista ECU (Frente pines · Izq → Der)** y **Vista Espejo (Conector arnés · Der → Izq)** tanto en los conectores de la ECU como en cada conector externo.
- **Conectores externos e iluminación cruzada**: Agrega conectores (CKP, CMP, TPS, MAP, MAF, OBD2, etc.) en letras o números, vincula sus cavidades a pines de la ECU y al seleccionarlo **se alumbran los pines correspondientes en la ECU** con su tabla de continuidad y leyendas.
- **Clasificación eléctrica**: Positivo +12V, +8V, +5V Ref, Negativo/Masa 12V, Señal 5V, Señal/Sensor, Control/Actuador, Datos/OBD2/CAN y Libre, más modo **Pintar rápido**.
- **Exportación de imagen**: Descarga diagramas nítidos en **PNG (alta resolución)** o **SVG vectorial**, incluyendo vista actual o **Ficha Doble (ECU + Espejo)** y leyendas.
- **Ejemplo inicial precargado**: Incluye la **Chevrolet Blazer 2001 (4.3L V6 · PCM 12200411)** con conectores **C1 Azul (80 pines)** y **C2 Rojo (80 pines)** y conectores externos **CKP, CMP, TPS, MAP y Alimentación Banco**.

## Cómo ejecutar

### 1. Levantar PostgreSQL en Docker
```bash
docker compose up -d
```
La base de datos corre en `localhost:5434` (`pinouts_db`, usuario `pinouts`, contraseña `pinouts_secret`).

### 2. Iniciar el servidor API (puerto 4000)
```bash
npm run dev:server
```

### 3. Iniciar la aplicación React (puerto 5173)
```bash
npm run dev:client
```

Abre en tu navegador: `http://localhost:5173`

## Despliegue en Vercel + Supabase (producción cloud)

Guía completa paso a paso (proyecto independiente): [deploy/VERCEL.md](deploy/VERCEL.md)

- Frontend React/Vite (`client/dist`) + API Express serverless (`api/index.js`, `api/health.js`, `api/warm.js`) en un mismo proyecto de Vercel.
- Migraciones SQL de Supabase en `supabase/migrations/` y build automatizado en `scripts/vercel-build.mjs`.
- Plantilla de variables de entorno: [.env.vercel.example](.env.vercel.example).
