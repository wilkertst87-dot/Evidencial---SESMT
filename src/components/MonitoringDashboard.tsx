import React, { useMemo, useState } from 'react';
import { Camera, Download, Edit3, FileSpreadsheet, ImageOff, Search, Share2 } from 'lucide-react';
import type { ActivityType, AppSettings, EvidenceRecord } from '../types';
import { formatPtBrDateTime } from '../utils/watermark';
import { shareEvidenceToWhatsApp } from '../utils/shareWhatsApp';

interface MonitoringDashboardProps {
  evidences: EvidenceRecord[];
  isLoading: boolean;
  settings: AppSettings;
  onOpenCamera: () => void;
  onSelectEvidence: (record: EvidenceRecord) => void;
}

export const MonitoringDashboard: React.FC<MonitoringDashboardProps> = ({
  evidences,
  isLoading,
  onOpenCamera,
  onSelectEvidence,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | ActivityType>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const projectOptions = useMemo(() => {
    const unique = new Set<string>();
    for (const item of evidences) {
      if (item.projectName) unique.add(item.projectName);
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [evidences]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return evidences.filter((item) => {
      if (typeFilter !== 'all' && item.activityType !== typeFilter) return false;
      if (projectFilter !== 'all' && item.projectName !== projectFilter) return false;
      if (!q) return true;
      const haystack = [
        item.projectName,
        item.activityName,
        item.activityResponsible,
        item.inspectionResponsible,
        item.towerLocation,
        item.locationAddress,
        item.notes,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [evidences, projectFilter, searchQuery, typeFilter]);

  const stats = useMemo(() => {
    const inspections = evidences.filter((e) => e.activityType === 'inspecao').length;
    const trainings = evidences.filter((e) => e.activityType === 'treinamento').length;
    const towers = new Set(evidences.map((e) => e.towerLocation.trim()).filter(Boolean)).size;
    return {
      total: evidences.length,
      inspections,
      trainings,
      towers,
    };
  }, [evidences]);

  const handleExportCsv = () => {
    const headers = [
      'ID',
      'Data/Hora Captura',
      'Projeto',
      'Tipo',
      'Atividade',
      'Responsavel Atividade',
      'Responsavel Inspecao',
      'Local da Torre',
      'Latitude',
      'Longitude',
      'Endereco',
      'Observacoes',
    ];
    const escapeCell = (val: string | number | null | undefined) => {
      const str = String(val ?? '').replace(/"/g, '""');
      return `"${str}"`;
    };
    const rows = filtered.map((item) => {
      const dt = new Date(item.capturedAt);
      const formatted = Number.isNaN(dt.getTime())
        ? item.capturedAt
        : `${dt.toLocaleDateString('pt-BR')} ${dt.toLocaleTimeString('pt-BR')}`;
      return [
        item.id,
        formatted,
        item.projectName,
        item.activityType === 'treinamento' ? 'Treinamento' : 'Inspeção',
        item.activityName,
        item.activityResponsible,
        item.inspectionResponsible,
        item.towerLocation,
        item.latitude ?? '',
        item.longitude ?? '',
        item.locationAddress,
        item.notes,
      ]
        .map(escapeCell)
        .join(';');
    });

    const csvContent = '\uFEFF' + [headers.map(escapeCell).join(';'), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `evidencias_campo_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-xs font-medium text-slate-500">Total de Evidências</div>
          <div className="mt-1 text-2xl sm:text-3xl font-bold text-slate-900 font-mono-tabular">
            {stats.total}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-xs font-medium text-slate-500">Inspeções</div>
          <div className="mt-1 text-2xl sm:text-3xl font-bold text-slate-900 font-mono-tabular">
            {stats.inspections}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-xs font-medium text-slate-500">Treinamentos</div>
          <div className="mt-1 text-2xl sm:text-3xl font-bold text-emerald-700 font-mono-tabular">
            {stats.trainings}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-xs font-medium text-slate-500">Torres / Locais</div>
          <div className="mt-1 text-2xl sm:text-3xl font-bold text-slate-900 font-mono-tabular">
            {stats.towers}
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por torre (97/1), projeto, atividade ou responsável..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl shrink-0">
            <button
              type="button"
              onClick={() => setTypeFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                typeFilter === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Todas
            </button>
            <button
              type="button"
              onClick={() => setTypeFilter('inspecao')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                typeFilter === 'inspecao' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Inspeções
            </button>
            <button
              type="button"
              onClick={() => setTypeFilter('treinamento')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                typeFilter === 'treinamento'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Treinamentos
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {projectOptions.length > 0 && (
            <select
              aria-label="Filtrar por projeto"
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              className="px-3 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 max-w-[240px]"
            >
              <option value="all">Todos os projetos</option>
              {projectOptions.map((proj) => (
                <option key={proj} value={proj}>
                  {proj}
                </option>
              ))}
            </select>
          )}

          {filtered.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold min-h-[42px] whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              Exportar CSV
            </button>
          )}
        </div>
      </div>

      {/* Loading Skeleton */}
      {isLoading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((n) => (
            <div key={n} className="bg-white border border-slate-200 rounded-2xl overflow-hidden animate-pulse">
              <div className="aspect-[4/3] bg-slate-200" />
              <div className="p-4 space-y-2.5">
                <div className="h-4 bg-slate-200 rounded w-3/4" />
                <div className="h-3 bg-slate-100 rounded w-1/2" />
                <div className="h-3 bg-slate-100 rounded w-2/3" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!isLoading && filtered.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center max-w-2xl mx-auto">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto mb-3">
            <Camera className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-slate-900">
            {evidences.length === 0
              ? 'Nenhuma evidência enviada ao servidor central ainda'
              : 'Nenhum registro encontrado para este filtro'}
          </h3>
          <p className="text-sm text-slate-500 mt-1.5 max-w-md mx-auto">
            {evidences.length === 0
              ? 'Abra a câmera em tempo real para registrar fotos com marca d’água automática de logo, GPS, data/hora e dados da torre.'
              : 'Ajuste os termos de busca ou limpe o filtro de projeto/tipo para visualizar outros registros.'}
          </p>
          <div className="mt-5 flex items-center justify-center gap-3">
            {evidences.length === 0 ? (
              <button
                type="button"
                onClick={onOpenCamera}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold min-h-[44px]"
              >
                <Camera className="w-4 h-4" />
                Abrir Câmera em Tempo Real
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setTypeFilter('all');
                  setProjectFilter('all');
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold min-h-[44px]"
              >
                Limpar Filtros
              </button>
            )}
          </div>
        </div>
      )}

      {/* Evidence Grid */}
      {!isLoading && filtered.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((item) => {
            const dt = new Date(item.capturedAt);
            const { dateStr, timeStr } = formatPtBrDateTime(Number.isNaN(dt.getTime()) ? new Date() : dt);
            const hasImageError = Boolean(brokenImages[item.id]);

            return (
              <article
                key={item.id}
                className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col hover:border-slate-300 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onSelectEvidence(item)}
                  className="relative aspect-[4/3] w-full bg-slate-950 overflow-hidden text-left group focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 flex items-center justify-center"
                >
                  {!hasImageError ? (
                    <img
                      src={item.imageUrl}
                      alt={`${item.activityName} - Torre ${item.towerLocation}`}
                      referrerPolicy="no-referrer"
                      onError={() => setBrokenImages((prev) => ({ ...prev, [item.id]: true }))}
                      className="w-full h-full object-contain group-hover:scale-[1.02] transition-transform duration-200"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center bg-slate-100 text-slate-500 p-4">
                      <ImageOff className="w-8 h-8 mb-2" />
                      <span className="text-xs font-medium text-center">{item.activityName}</span>
                    </div>
                  )}
                </button>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-500 font-mono-tabular flex items-center gap-1.5 flex-wrap">
                      <span className="font-semibold text-emerald-700">
                        {item.activityType === 'treinamento' ? 'Treinamento' : 'Inspeção'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Torre {item.towerLocation}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {dateStr} {timeStr}
                      </span>
                    </div>

                    <h3 className="mt-1.5 text-sm font-bold text-slate-900 line-clamp-1">
                      {item.projectName}
                    </h3>
                    <p className="text-sm text-slate-700 line-clamp-1">{item.activityName}</p>

                    <div className="mt-2 pt-2 border-t border-slate-100 text-xs text-slate-500 space-y-0.5">
                      <div className="truncate">
                        Resp. Atividade: <span className="text-slate-700">{item.activityResponsible}</span>
                      </div>
                      <div className="truncate">
                        Resp. Inspeção: <span className="text-slate-700">{item.inspectionResponsible}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => onSelectEvidence(item)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-slate-900 py-1.5 px-2 rounded-lg hover:bg-slate-100 min-h-[36px]"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Editar
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void shareEvidenceToWhatsApp(item)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 py-1.5 px-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 min-h-[36px]"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        WhatsApp
                      </button>

                      <a
                        href={item.imageUrl}
                        download={`evidencia_torre_${item.towerLocation.replace(/[^a-zA-Z0-9_-]/g, '_')}.jpg`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-slate-900 py-1.5 px-2 rounded-lg hover:bg-slate-100 min-h-[36px]"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Baixar
                      </a>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
