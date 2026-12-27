import { useEffect, useState } from 'react';
import {
  Check,
  Cpu,
  Crown,
  KeyRound,
  LogIn,
  Minus,
  Plus,
  Shield,
  UserPlus,
  Wrench,
} from 'lucide-react';
import { api, setAuthToken } from '../api/client';
import type { AuthUser, SubscriptionPlan } from '../types';

interface AuthScreenProps {
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);

  // Form fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'subscriber' | 'technician'>('subscriber');
  const [planCode, setPlanCode] = useState('starter_20');
  const [contractedEcus, setContractedEcus] = useState(1);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .listPublicPlans()
      .then((list) => {
        setPlans(list);
        if (list.length > 0 && !list.some((p) => p.code === planCode)) {
          setPlanCode(list[0].code);
        }
      })
      .catch(() => {});
  }, []);

  const selectedPlan = plans.find((p) => p.code === planCode) ?? plans[0] ?? null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (mode === 'login') {
        const res = await api.login(email, password);
        setAuthToken(res.token);
        onAuthenticated(res.user);
      } else {
        const res = await api.register({
          full_name: fullName,
          email,
          password,
          role,
          plan_code: role === 'subscriber' ? planCode : undefined,
          contracted_ecus:
            role === 'subscriber' && selectedPlan?.pricing_mode === 'per_ecu'
              ? contractedEcus
              : undefined,
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de autenticación');
    } finally {
      setSubmitting(false);
    }
  };

  const quickLogin = async (demoEmail: string, demoPassword: string) => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.login(demoEmail, demoPassword);
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error iniciando sesión');
    } finally {
      setSubmitting(false);
    }
  };

  const summarizePlanFeatures = (p: SubscriptionPlan) => {
    const parts: string[] = [];
    if (p.pricing_mode === 'per_ecu') {
      parts.push(`$${p.price_per_ecu_usd}/ECU (sin tope)`);
    } else {
      parts.push('Sin límite de ECUs');
    }
    if (p.allow_export) {
      parts.push('Diagrama + Descargas PNG/SVG');
    } else if (p.allow_colors && p.allow_connectors) {
      parts.push('Impresión conectores + colores');
    } else {
      parts.push('Impresión reporte B/N');
    }
    return parts.join(' · ');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden">
        {/* Left Branding & Plans Preview Column */}
        <div className="lg:col-span-5 bg-slate-900 text-white p-7 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-white text-slate-900 flex items-center justify-center">
                <Cpu className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-base font-bold tracking-tight">PinoutLab</h1>
                <p className="text-[11px] text-slate-400">Plataforma de ECUs Automotrices</p>
              </div>
            </div>

            <h2 className="text-xl font-bold mt-7 leading-snug">
              Consulta pinouts, conectores y diagramas validados de ECUs.
            </h2>
            <p className="text-xs text-slate-400 mt-2 leading-relaxed">
              Solicita las ECUs que necesites del catálogo global, paga según tu plan y escala desde pinout básico ($20/ECU) hasta colores, conectores y descargas ilimitadas.
            </p>

            {/* Plan highlights */}
            <div className="mt-6 space-y-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Planes de Suscripción
              </div>
              {plans.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-xs font-semibold text-white">{p.name}</div>
                    <div className="text-[11px] text-slate-400">{summarizePlanFeatures(p)}</div>
                  </div>
                  <div className="font-mono-tech text-sm font-bold text-emerald-400 shrink-0 text-right">
                    ${p.pricing_mode === 'per_ecu' ? p.price_per_ecu_usd : p.price_usd}
                    <span className="text-[10px] font-normal text-slate-400">
                      {p.pricing_mode === 'per_ecu' ? '/ECU' : '/mes'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Quick demo access */}
          <div className="mt-8 pt-5 border-t border-white/10">
            <div className="text-[11px] font-semibold text-slate-400 mb-2">
              Accesos de prueba rápida (1 clic):
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => quickLogin('admin@pinoutlab.com', 'Admin123!')}
                className="flex flex-col items-center gap-1 p-2 rounded-xl bg-white/10 hover:bg-white/15 text-[10px] font-semibold transition-colors cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5 text-amber-400" />
                Admin
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => quickLogin('suscriptor@pinoutlab.com', 'Demo123!')}
                className="flex flex-col items-center gap-1 p-2 rounded-xl bg-white/10 hover:bg-white/15 text-[10px] font-semibold transition-colors cursor-pointer"
              >
                <Crown className="w-3.5 h-3.5 text-emerald-400" />
                Suscriptor
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => quickLogin('tecnico@pinoutlab.com', 'Demo123!')}
                className="flex flex-col items-center gap-1 p-2 rounded-xl bg-white/10 hover:bg-white/15 text-[10px] font-semibold transition-colors cursor-pointer"
              >
                <Wrench className="w-3.5 h-3.5 text-sky-400" />
                Técnico
              </button>
            </div>
          </div>
        </div>

        {/* Right Auth Form Column */}
        <div className="lg:col-span-7 p-7 flex flex-col justify-center">
          <div className="inline-flex rounded-xl bg-slate-100 p-1 self-start mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                mode === 'login' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              Iniciar Sesión
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                mode === 'register' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              Registrarse
            </button>
          </div>

          <h3 className="text-lg font-bold text-slate-900">
            {mode === 'login' ? 'Bienvenido de vuelta' : 'Crea tu cuenta en PinoutLab'}
          </h3>
          <p className="text-xs text-slate-500 mt-1 mb-5">
            {mode === 'login'
              ? 'Ingresa tus credenciales para acceder a tus ECUs aprobadas.'
              : 'Elige tu perfil, tu plan y la cantidad de ECUs que necesitas.'}
          </p>

          {error && (
            <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nombre completo / Taller *
                  </label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ej. Taller Automotriz Torres"
                    className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Tipo de cuenta
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setRole('subscriber')}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        role === 'subscriber'
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-bold">
                        <Crown className="w-3.5 h-3.5" />
                        Suscriptor
                      </div>
                      <div
                        className={`text-[11px] mt-0.5 ${
                          role === 'subscriber' ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        Solicita ECUs del catálogo y gestiona técnicos
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setRole('technician')}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        role === 'technician'
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-bold">
                        <Wrench className="w-3.5 h-3.5" />
                        Técnico
                      </div>
                      <div
                        className={`text-[11px] mt-0.5 ${
                          role === 'technician' ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        Consulta las ECUs aprobadas de su taller
                      </div>
                    </button>
                  </div>
                </div>

                {role === 'subscriber' && plans.length > 0 && (
                  <div className="space-y-2.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      Selecciona tu plan de suscripción
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {plans.map((p) => {
                        const selected = planCode === p.code;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setPlanCode(p.code)}
                            className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer relative ${
                              selected
                                ? 'border-emerald-600 bg-emerald-50 ring-1 ring-emerald-600'
                                : 'border-slate-200 bg-white hover:bg-slate-50'
                            }`}
                          >
                            {selected && (
                              <span className="w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center absolute top-2 right-2">
                                <Check className="w-2.5 h-2.5 stroke-[3]" />
                              </span>
                            )}
                            <div className="font-mono-tech text-base font-bold text-slate-900">
                              ${p.pricing_mode === 'per_ecu' ? p.price_per_ecu_usd : p.price_usd}
                              <span className="text-[10px] font-normal text-slate-500">
                                {p.pricing_mode === 'per_ecu' ? '/ECU' : '/mes'}
                              </span>
                            </div>
                            <div className="text-[11px] font-bold text-slate-800 mt-0.5">
                              {p.name}
                            </div>
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              {p.pricing_mode === 'per_ecu'
                                ? 'Sin tope · Imp. B/N'
                                : p.allow_export
                                  ? 'Ilimitadas · Todo'
                                  : 'Ilimitadas · Imp. Color'}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {selectedPlan?.pricing_mode === 'per_ecu' && (
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-semibold text-slate-800">
                            Cantidad de ECUs mensuales
                          </div>
                          <div className="text-[11px] text-slate-500">
                            ${selectedPlan.price_per_ecu_usd} × {contractedEcus} ECU(s) ={' '}
                            <strong className="font-mono-tech text-slate-900">
                              ${selectedPlan.price_per_ecu_usd * contractedEcus} USD/mes
                            </strong>
                          </div>
                        </div>
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setContractedEcus((c) => Math.max(1, c - 1))}
                            className="w-7 h-7 rounded-lg border border-slate-300 bg-white flex items-center justify-center hover:bg-slate-100 cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <input
                            type="number"
                            min={1}
                            value={contractedEcus}
                            onChange={(e) =>
                              setContractedEcus(Math.max(1, Number(e.target.value) || 1))
                            }
                            className="w-12 text-center font-mono-tech text-xs font-bold rounded-lg border border-slate-300 bg-white py-1"
                          />
                          <button
                            type="button"
                            onClick={() => setContractedEcus((c) => c + 1)}
                            className="w-7 h-7 rounded-lg border border-slate-300 bg-white flex items-center justify-center hover:bg-slate-100 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Correo electrónico *
              </label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="correo@taller.com"
                className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Contraseña *
              </label>
              <input
                required
                type="password"
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {mode === 'login' ? (
                <>
                  <KeyRound className="w-3.5 h-3.5" />
                  {submitting ? 'Ingresando...' : 'Entrar a PinoutLab'}
                </>
              ) : (
                <>
                  <UserPlus className="w-3.5 h-3.5" />
                  {submitting ? 'Creando cuenta...' : 'Crear cuenta'}
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
