import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ChevronLeft, ChevronRight } from 'lucide-react';
import { getAllActiveAvailabilities } from '@/services/availabilityService';
import type { Disponibilidade } from '@/types/domain';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/form-controls';
import { Alert } from '@/components/ui/alert';
import { formatDateBR } from '@/lib/utils';

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function CalendarioPage() {
  const [items, setItems] = useState<Disponibilidade[]>([]);
  const [year, setYear] = useState(2026);
  const [month, setMonth] = useState(11); // 0-indexed -> Dezembro 2026
  const [empresa, setEmpresa] = useState('');
  const [contrato, setContrato] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => {
    void getAllActiveAvailabilities().then(setItems);
  }, []);

  const empresas = useMemo(() => Array.from(new Set(items.map((i) => i.empresa))).sort(), [items]);
  const contratos = useMemo(() => Array.from(new Set(items.map((i) => i.contrato))).sort(), [items]);

  const filtered = useMemo(
    () =>
      items.filter((i) => {
        if (empresa && i.empresa !== empresa) return false;
        if (contrato && i.contrato !== contrato) return false;
        if (status && i.status !== status) return false;
        return true;
      }),
    [items, empresa, contrato, status],
  );

  // Detecta sobreposições dentro do mesmo contrato
  const overlaps = useMemo(() => {
    const found: Array<{ a: Disponibilidade; b: Disponibilidade }> = [];
    for (let i = 0; i < filtered.length; i++) {
      for (let j = i + 1; j < filtered.length; j++) {
        const a = filtered[i];
        const b = filtered[j];
        if (a.contrato === b.contrato && a.data_inicio <= b.data_fim && b.data_inicio <= a.data_fim) {
          found.push({ a, b });
        }
      }
    }
    return found;
  }, [filtered]);

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthLabel = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(
    new Date(year, month, 1),
  );

  const prevMonth = () => {
    if (month === 0) {
      setMonth(11);
      setYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (month === 11) {
      setMonth(0);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const pad = (n: number) => String(n).padStart(2, '0');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Calendário</h1>
          <p className="text-sm text-slate-500">
            Visualização mensal sobre <code className="font-mono">disponibilidades_mirror</code> com alerta de
            sobreposição por contrato.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" onClick={prevMonth} aria-label="Mês anterior">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-[160px] text-center text-sm font-semibold capitalize text-slate-900">
            {monthLabel}
          </span>
          <Button variant="outline" size="icon" onClick={nextMonth} aria-label="Próximo mês">
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3">
        <Select aria-label="Empresa" value={empresa} onChange={(e) => setEmpresa(e.target.value)}>
          <option value="">Todas as empresas</option>
          {empresas.map((emp) => (
            <option key={emp} value={emp}>
              {emp}
            </option>
          ))}
        </Select>
        <Select aria-label="Contrato" value={contrato} onChange={(e) => setContrato(e.target.value)}>
          <option value="">Todos os contratos</option>
          {contratos.map((ct) => (
            <option key={ct} value={ct}>
              {ct}
            </option>
          ))}
        </Select>
        <Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Todos os status</option>
          <option value="Pendente">Pendente</option>
          <option value="Em análise">Em análise</option>
          <option value="Aprovada">Aprovada</option>
          <option value="Reprovada">Reprovada</option>
          <option value="Complementação solicitada">Complementação solicitada</option>
        </Select>
      </div>

      {overlaps.length > 0 && (
        <Alert variant="warning" title={`${overlaps.length} sobreposição(ões) detectada(s) no mesmo contrato`}>
          <ul className="mt-1 list-disc pl-4 space-y-0.5 text-xs">
            {overlaps.map(({ a, b }) => (
              <li key={`${a.id}-${b.id}`}>
                <strong className="font-mono">{a.contrato}</strong>: {a.protocolo} ({formatDateBR(a.data_inicio)}–
                {formatDateBR(a.data_fim)}) sobrepõe {b.protocolo} ({formatDateBR(b.data_inicio)}–
                {formatDateBR(b.data_fim)}).
              </li>
            ))}
          </ul>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            Grade Mensal
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-7 gap-px rounded-lg border border-slate-200 bg-slate-200 overflow-hidden">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                className="bg-slate-50 px-2 py-2 text-center text-xs font-semibold text-slate-600"
              >
                {day}
              </div>
            ))}
            {Array.from({ length: firstDay }).map((_, idx) => (
              <div key={`empty-${idx}`} className="min-h-[96px] bg-slate-50/60" />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const iso = `${year}-${pad(month + 1)}-${pad(day)}`;
              const dayItems = filtered.filter((i) => i.data_inicio <= iso && iso <= i.data_fim);

              return (
                <div key={iso} className="min-h-[96px] bg-white p-1.5 space-y-1">
                  <div className="text-right text-xs font-semibold text-slate-500">{day}</div>
                  {dayItems.slice(0, 3).map((item) => {
                    const color =
                      item.status === 'Aprovada'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : item.status === 'Reprovada'
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : item.status === 'Pendente'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-blue-50 text-blue-800 border-blue-200';
                    return (
                      <Link
                        key={item.id}
                        to={`/gestao/disponibilidades/${item.sharepoint_item_id}`}
                        className={`block truncate rounded border px-1.5 py-0.5 text-[10px] font-medium hover:opacity-80 ${color}`}
                        title={`${item.protocolo} — ${item.empresa} (${item.status})`}
                      >
                        {item.protocolo.slice(-6)} · {item.empresa.split(' ')[0]}
                      </Link>
                    );
                  })}
                  {dayItems.length > 3 && (
                    <div className="text-[10px] text-slate-500 px-1">+{dayItems.length - 3} mais</div>
                  )}
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
