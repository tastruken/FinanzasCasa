# CasaFinanzas — Finanzas Personales y Control de Gastos del Hogar

Aplicación web Full-Stack minimalista y *Mobile-First* para el control de finanzas del hogar en **Pesos Chilenos (CLP)**, sincronizada con zona horaria **`America/Santiago`**, persistencia en **Supabase (PostgreSQL + RLS)** y exportación nativa a **Excel (`.xlsx`)**.

## Stack Tecnológico
- **Frontend:** React 18 + Vite + TypeScript + Tailwind CSS + Lucide React + Recharts + SheetJS (`xlsx`)
- **Backend / BD:** Supabase (PostgreSQL + Supabase Auth con email/contraseña + Row Level Security)

## Puesta en Marcha

### 1. Instalar dependencias
```bash
npm install
```

### 2. Configurar Supabase (opcional para Modo Local, recomendado para producción)
1. Crea un proyecto en [Supabase](https://supabase.com).
2. Abre el **SQL Editor** de Supabase y pega el contenido completo de `supabase/schema.sql`. Ejecútalo para crear las tablas (`fixed_expenses`, `fixed_expense_payments`, `daily_expenses`, `bank_transactions`), índices y políticas RLS.
3. Copia `.env.example` a `.env` y completa tus credenciales:
```env
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_ANON_KEY=tu-anon-public-key
```

> **Modo Local inmediato:** Si aún no configuras `.env`, puedes ingresar usando el botón **"Entrar en Modo Local"** en la pantalla de inicio y cargar datos de ejemplo del mes actual con un clic.

### 3. Ejecutar en desarrollo
```bash
npm run dev
```

### 4. Compilar para producción
```bash
npm run build
```
