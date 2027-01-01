# Trading Portal

Portal personal de herramientas de trading: login privado, preferencias
(país, zona horaria, instrumentos, impacto mínimo) y un calendario
económico de ForexFactory ya filtrado por tus instrumentos y en tu zona horaria.

Stack: Next.js 16 (App Router) + TypeScript + Tailwind, Supabase (Auth + Postgres), Vercel.

## Puesta en marcha

### 1. Supabase
1. Creá un proyecto gratis en https://supabase.com.
2. **SQL Editor** → pegá y ejecutá, en orden, los archivos de `supabase/migrations/`
   (`0001_profiles.sql`, `0002_propfirms_cuentas.sql`, `0003_journal.sql`, …).
3. **Authentication → Users → Add user**: creá tu usuario (email + contraseña, marcá "Auto confirm").
4. **Authentication → Sign In / Providers → Email**: desactivá **Allow new users to sign up**.
   Así nadie más puede registrarse.
5. **Project Settings → API**: copiá la URL y la *publishable key*.

### 2. Local
```bash
cp .env.example .env.local   # completá los dos valores
npm install
npm run dev
```
Abrí http://localhost:3000 e ingresá con tu usuario.

### 3. Vercel
Importá el repo en https://vercel.com/new y cargá las mismas dos variables
de entorno (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`).

Para la sección Muros, cargá también `ALPACA_API_KEY_ID` y `ALPACA_API_SECRET_KEY`
(gratis, de una cuenta de práctica en https://alpaca.markets).

## Estructura
- `src/proxy.ts`: refresca la sesión y redirige a `/login` si no hay usuario.
- `src/app/login`: formulario y server actions de login/logout.
- `src/app/preferencias`: formulario de preferencias (guarda en `public.profiles`).
- `src/app/calendar-view.tsx`: calendario semanal (filtros por instrumento extra e impacto vía querystring).
- `src/lib/forexfactory.ts`: descarga del export JSON semanal, cacheado 15 minutos en el servidor.
- `src/lib/calendar.ts`: parseo, filtro por moneda/impacto y agrupado por día en tu zona horaria.
- `src/lib/instruments.ts`: instrumentos y monedas cuyas noticias los afectan.
- `src/app/propfirms`: prop firms, sus planes y las reglas de challenge y fondeada.
- `src/app/cuentas`: cuentas por plan, con filtros por firm, etapa y estado.
- `src/app/estrategia`: horarios del precio justo (hora de Nueva York y la de tus preferencias), resumen del proceso por fase y ejemplos de entradas por modelo (textos e imágenes fijos en el código).
- `src/app/riesgo`: calculadora y tabla de contratos por riesgo y SL (se guarda en el navegador).
- `src/app/muros`: muros del Nasdaq (gamma de opciones de QQQ) pasados a MNQ. `src/lib/gex.ts` hace el cálculo,
  `src/lib/alpaca.ts` trae la cadena y `src/lib/mnq.ts` la relación MNQ/QQQ (Yahoo, con ajuste manual).
  `src/app/muros/indicator.ts` es el indicador de TradingView que dibuja la línea del día.
- `src/app/simulador`: simulador de compra de challenges, separado del journal. `src/lib/simulator.ts` calcula
  etapa, drawdown, bloqueo diario y retiros recorriendo los movimientos (el estado no se guarda).
- `src/app/journal`: journal con filtros por firm, etapa, cuenta y fechas; import del CSV
  "Orders" de Tradovate, notas por trade y marca de muro o suelo cerca (`src/lib/wall-stats.ts` compara los resultados).
- `src/lib/tradovate.ts`: parseo de órdenes (CSV de Tradovate o lista pegada de Volumetrica) y armado de trades (de posición 0 a 0), P&L por
  valor del punto de cada contrato.
- `src/lib/journal.ts`: consultas, resumen y día de sesión de CME (arranca 18:00 NY).
- `src/lib/propfirms.ts`: tipos, lista de reglas (`RULE_FIELDS`) y consultas.
- `supabase/migrations`: esquema de la base con Row Level Security.
