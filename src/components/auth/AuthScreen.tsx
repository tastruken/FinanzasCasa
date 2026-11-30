import React, { useState } from 'react';
import { ArrowRight, Database, Lock, ShieldCheck, User, Wallet } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatTodayBanner } from '../../lib/dates';

export const AuthScreen: React.FC = () => {
  const { signIn, isSupabaseConfigured } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await signIn(identifier.trim(), password);
      if (res.error) setError(res.error);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-white text-[#030303] flex flex-col lg:flex-row">
      {/* Panel izquierdo de presentación */}
      <div className="lg:w-1/2 bg-[#030303] text-white p-8 lg:p-14 flex flex-col justify-between">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-white text-[#030303] flex items-center justify-center">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <p className="font-bold tracking-tight text-lg leading-none">CasaFinanzas</p>
            <p className="text-xs text-neutral-400 mt-1">Control del Hogar · CLP</p>
          </div>
        </div>

        <div className="my-12 lg:my-0 max-w-md">
          <p className="text-xs uppercase tracking-[0.18em] text-neutral-400 mb-3">
            {formatTodayBanner()}
          </p>
          <h1 className="text-3xl lg:text-4xl font-bold tracking-tight leading-tight">
            Finanzas personales y gastos del hogar, sin fricción.
          </h1>
          <p className="text-neutral-300 mt-4 text-sm leading-relaxed">
            Controla tu saldo bancario real, vencimientos de cuentas fijas, gastos diarios agrupados
            por fecha y exporta cartolas mensuales o anuales a Excel en un clic.
          </p>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-neutral-300">
            <div className="rounded-xl border border-neutral-800 bg-neutral-900/60 p-3.5">
              <p className="font-semibold text-white">Calendario Inteligente</p>
              <p className="mt-1 text-neutral-400">
                Sincronizado con zona horaria America/Santiago y separación estricta por mes.
              </p>
            </div>
            <div className="rounded-xl border border-neutral-800 bg-neutral-900/60 p-3.5">
              <p className="font-semibold text-white">Acceso Privado con RLS</p>
              <p className="mt-1 text-neutral-400">
                Persistencia en PostgreSQL (Supabase) protegida por usuario autenticado.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-neutral-400">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          <span>Moneda CLP · Exportación nativa .xlsx · Acceso Privado</span>
        </div>
      </div>

      {/* Panel derecho de inicio de sesión privado */}
      <div className="lg:w-1/2 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="mb-7">
            <h2 className="text-2xl font-bold tracking-tight">Iniciar sesión</h2>
            <p className="text-sm text-neutral-500 mt-1">
              Acceso privado a tus finanzas personales en Supabase Cloud.
            </p>
          </div>

          {!isSupabaseConfigured && (
            <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              <div className="flex items-start gap-2.5">
                <Database className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Supabase no configurado en .env</p>
                  <p className="mt-1 text-amber-800 leading-relaxed">
                    Configura <code className="bg-amber-100 px-1 rounded">VITE_SUPABASE_URL</code> y{' '}
                    <code className="bg-amber-100 px-1 rounded">VITE_SUPABASE_ANON_KEY</code> en{' '}
                    <code className="bg-amber-100 px-1 rounded">.env</code> para iniciar sesión.
                  </p>
                </div>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-600 mb-1.5">
                Usuario o correo electrónico
              </label>
              <div className="relative">
                <User className="h-4 w-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoComplete="username"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="usuario o tu@correo.cl"
                  className="w-full rounded-xl border border-neutral-300 bg-white pl-10 pr-4 py-2.5 text-sm focus:border-[#030303] focus:outline-none focus:ring-1 focus:ring-[#030303]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-600 mb-1.5">
                Contraseña
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  autoComplete="current-password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Tu contraseña"
                  className="w-full rounded-xl border border-neutral-300 bg-white pl-10 pr-4 py-2.5 text-sm focus:border-[#030303] focus:outline-none focus:ring-1 focus:ring-[#030303]"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !isSupabaseConfigured}
              className="w-full rounded-xl bg-[#030303] text-white py-2.5 px-4 text-sm font-semibold hover:bg-neutral-800 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <span>{submitting ? 'Ingresando...' : 'Ingresar'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
