import React, { useState } from 'react';
import { Download, MapPin, Save, Share2, Trash2, X } from 'lucide-react';
import type { ActivityType, AppSettings, EvidenceRecord } from '../types';
import { formatPtBrDateTime, renderWatermarkedPhoto } from '../utils/watermark';
import { shareEvidenceToWhatsApp } from '../utils/shareWhatsApp';

interface EvidenceModalProps {
  record: EvidenceRecord;
  settings: AppSettings;
  onClose: () => void;
  onSaveEdit: (
    id: string,
    updates: {
      projectName: string;
      activityType: ActivityType;
      activityName: string;
      activityResponsible: string;
      inspectionResponsible: string;
      towerLocation: string;
      notes: string;
      locationAddress: string;
      imageDataUrl?: string;
    }
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export const EvidenceModal: React.FC<EvidenceModalProps> = ({
  record,
  settings,
  onClose,
  onSaveEdit,
  onDelete,
}) => {
  const [projectName, setProjectName] = useState(record.projectName);
  const [activityType, setActivityType] = useState<ActivityType>(record.activityType);
  const [activityName, setActivityName] = useState(record.activityName);
  const [activityResponsible, setActivityResponsible] = useState(record.activityResponsible);
  const [inspectionResponsible, setInspectionResponsible] = useState(record.inspectionResponsible);
  const [towerLocation, setTowerLocation] = useState(record.towerLocation);
  const [locationAddress, setLocationAddress] = useState(record.locationAddress);
  const [notes, setNotes] = useState(record.notes);

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const capturedDate = new Date(record.capturedAt);
  const { dateStr, timeStr } = formatPtBrDateTime(
    Number.isNaN(capturedDate.getTime()) ? new Date() : capturedDate
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setSaveMessage(null);
    try {
      let updatedImageDataUrl: string | undefined;
      if (record.rawImageUrl) {
        try {
          const rendered = await renderWatermarkedPhoto(record.rawImageUrl, {
            logoUrl: settings.logoUrl,
            companyName: settings.companyName,
            metadata: {
              projectName,
              activityType,
              activityName,
              activityResponsible,
              inspectionResponsible,
              towerLocation,
              notes,
            },
            capturedAt: Number.isNaN(capturedDate.getTime()) ? new Date() : capturedDate,
            latitude: record.latitude,
            longitude: record.longitude,
            accuracyMeters: record.accuracyMeters,
            locationAddress,
            showCoordinates: settings.showCoordinates,
          });
          updatedImageDataUrl = rendered.watermarkedDataUrl;
        } catch {
          // Fallback to updating metadata only if raw image cannot be re-rendered
        }
      }

      await onSaveEdit(record.id, {
        projectName,
        activityType,
        activityName,
        activityResponsible,
        inspectionResponsible,
        towerLocation,
        notes,
        locationAddress,
        imageDataUrl: updatedImageDataUrl,
      });
      setSaveMessage('Descrição e marca d’água atualizadas no servidor central.');
    } catch {
      setSaveMessage('Não foi possível salvar as alterações.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      await onDelete(record.id);
      onClose();
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
      <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-5xl max-h-[92vh] overflow-hidden flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-200">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              {record.projectName}
            </h2>
            <p className="text-xs text-slate-500 font-mono-tabular truncate">
              Torre {record.towerLocation} · {dateStr} {timeStr}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void shareEvidenceToWhatsApp(record)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold min-h-[40px] whitespace-nowrap shrink-0"
            >
              <Share2 className="w-4 h-4" />
              WhatsApp
            </button>
            <a
              href={record.imageUrl}
              download={`evidencia_torre_${record.towerLocation.replace(/[^a-zA-Z0-9_-]/g, '_')}_${record.id}.jpg`}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold min-h-[40px] whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              Baixar Foto
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar detalhes"
              className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
          {/* Image Preview */}
          <div className="lg:col-span-7 bg-slate-950 flex flex-col items-center justify-center p-4">
            <img
              src={record.imageUrl}
              alt={`${record.activityName} - Torre ${record.towerLocation}`}
              referrerPolicy="no-referrer"
              className="max-h-[74vh] w-full object-contain rounded-lg"
            />
            <div className="w-full mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300 font-mono-tabular">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                {record.latitude !== null && record.longitude !== null
                  ? `${record.latitude.toFixed(6)}, ${record.longitude.toFixed(6)}`
                  : 'Coordenadas não registradas'}
              </span>
              <span>{record.deviceLabel}</span>
            </div>
          </div>

          {/* Editable Description Form */}
          <form onSubmit={handleSave} className="lg:col-span-5 p-5 space-y-3.5 bg-white">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Editar Descrição do Registro</h3>
              <p className="text-xs text-slate-500">
                Edite qualquer informação abaixo e atualize no servidor central em tempo real.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tipo</label>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setActivityType('inspecao')}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                    activityType === 'inspecao'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Inspeção
                </button>
                <button
                  type="button"
                  onClick={() => setActivityType('treinamento')}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                    activityType === 'treinamento'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Treinamento
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nome do Projeto</label>
              <input
                type="text"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nome da Atividade</label>
              <input
                type="text"
                value={activityName}
                onChange={(e) => setActivityName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Resp. pela Atividade
                </label>
                <input
                  type="text"
                  value={activityResponsible}
                  onChange={(e) => setActivityResponsible(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Resp. pela Inspeção
                </label>
                <input
                  type="text"
                  value={inspectionResponsible}
                  onChange={(e) => setInspectionResponsible(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Local da Torre</label>
                <input
                  type="text"
                  value={towerLocation}
                  onChange={(e) => setTowerLocation(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Endereço / Região</label>
                <input
                  type="text"
                  value={locationAddress}
                  onChange={(e) => setLocationAddress(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Observações</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            {saveMessage && (
              <p className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                {saveMessage}
              </p>
            )}

            <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-rose-700 hover:bg-rose-50 text-xs font-semibold min-h-[40px]"
                >
                  <Trash2 className="w-4 h-4" />
                  Excluir
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={() => void handleDelete()}
                    className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold min-h-[40px]"
                  >
                    {isDeleting ? 'Excluindo...' : 'Confirmar Exclusão'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-2.5 py-2 rounded-xl text-slate-600 hover:bg-slate-100 text-xs font-semibold min-h-[40px]"
                  >
                    Cancelar
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white text-xs sm:text-sm font-semibold min-h-[44px] whitespace-nowrap shrink-0"
              >
                <Save className="w-4 h-4" />
                {isSaving ? 'Salvando...' : 'Salvar Alterações'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
