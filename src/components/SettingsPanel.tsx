import React, { useMemo, useRef, useState } from 'react';
import { Check, Copy, ImageDown, RotateCcw, Save, Share2, Upload } from 'lucide-react';
import type { ActivityType, AppSettings } from '../types';
import { useTransparentLogo } from '../hooks/useTransparentLogo';
import { getShareableAppUrl, PWAInstallButton } from './PWAInstallButton';

interface SettingsPanelProps {
  settings: AppSettings;
  onSaveSettings: (payload: {
    companyName: string;
    appAuthor: string;
    defaultProjectName: string;
    defaultActivityType: ActivityType;
    defaultActivityName: string;
    defaultActivityResponsible: string;
    defaultInspectionResponsible: string;
    defaultTowerLocation: string;
    autoUpload: boolean;
    showCoordinates: boolean;
    logoDataUrl?: string;
    resetLogo?: boolean;
  }) => Promise<void>;
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({ settings, onSaveSettings }) => {
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const [companyName, setCompanyName] = useState(settings.companyName);
  const [appAuthor, setAppAuthor] = useState(settings.appAuthor);
  const [defaultProjectName, setDefaultProjectName] = useState(settings.defaultProjectName);
  const [defaultActivityType, setDefaultActivityType] = useState<ActivityType>(settings.defaultActivityType);
  const [defaultActivityName, setDefaultActivityName] = useState(settings.defaultActivityName);
  const [defaultActivityResponsible, setDefaultActivityResponsible] = useState(
    settings.defaultActivityResponsible
  );
  const [defaultInspectionResponsible, setDefaultInspectionResponsible] = useState(
    settings.defaultInspectionResponsible
  );
  const [defaultTowerLocation, setDefaultTowerLocation] = useState(settings.defaultTowerLocation);
  const [autoUpload, setAutoUpload] = useState(settings.autoUpload);
  const [showCoordinates, setShowCoordinates] = useState(settings.showCoordinates);

  const [pendingLogoDataUrl, setPendingLogoDataUrl] = useState<string | undefined>(undefined);
  const [resetLogo, setResetLogo] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const shareUrl = useMemo(() => getShareableAppUrl(), []);

  const BASE = import.meta.env.BASE_URL;
  const previewLogoUrl = resetLogo
    ? `${BASE}assets/aistudio/WhatsApp_Image_2026-06-16_at_09.52.48_39174cbc.jpeg`
    : pendingLogoDataUrl || settings.logoUrl;
  const transparentPreviewUrl = useTransparentLogo(previewLogoUrl);

  const handleCopyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleLogoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 2.5 * 1024 * 1024) {
      setFeedback('A imagem da logo deve ter no máximo 2,5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPendingLogoDataUrl(reader.result);
        setResetLogo(false);
        setFeedback(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setFeedback(null);
    try {
      await onSaveSettings({
        companyName,
        appAuthor,
        defaultProjectName,
        defaultActivityType,
        defaultActivityName,
        defaultActivityResponsible,
        defaultInspectionResponsible,
        defaultTowerLocation,
        autoUpload,
        showCoordinates,
        logoDataUrl: pendingLogoDataUrl,
        resetLogo,
      });
      setPendingLogoDataUrl(undefined);
      setResetLogo(false);
      setFeedback('Configurações e logo salvas e sincronizadas com todos os dispositivos.');
    } catch {
      setFeedback('Erro ao salvar configurações no servidor central.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-4xl mx-auto space-y-6">
      {/* Mobile App Install & Direct Link Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <img
              src={`${BASE}assets/aistudio/Evidencial__Seguran_a_em_Tempo_Real_2ef41cee.png`}
              alt="EVIDENCIAL"
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-2xl object-cover shrink-0 shadow-sm"
            />
            <div>
              <h2 className="text-base font-bold text-slate-900">Link Particular, Shortcut Maker e Instalação</h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Copie o link direto, baixe o ícone oficial para o Shortcut Maker ou compartilhe no WhatsApp.
              </p>
            </div>
          </div>
          <PWAInstallButton />
        </div>

        {shareUrl && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-2.5">
            <input
              type="text"
              readOnly
              value={shareUrl}
              aria-label="Link direto do aplicativo"
              className="flex-1 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs font-mono-tabular text-slate-700"
            />
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleCopyShareUrl()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold min-h-[38px]"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedLink ? 'Copiado' : 'Copiar Link'}
              </button>
              <a
                href={`${BASE}pwa-512x512.png`}
                download="EVIDENCIAL_icone.png"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold min-h-[38px]"
              >
                <ImageDown className="w-3.5 h-3.5 text-emerald-700" />
                Baixar Ícone PNG
              </a>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(
                  `Acesse o aplicativo *EVIDENCIAL — Segurança em Tempo Real*:\n${shareUrl}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold min-h-[38px]"
              >
                <Share2 className="w-3.5 h-3.5" />
                Enviar Link
              </a>
            </div>
          </div>
        )}
      </div>

      {/* Logo & Identity Section */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Logo Transparente e Identidade na Marca d’Água</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            O fundo branco é removido automaticamente para que apenas a logo e as legendas apareçam sobre a foto nítida.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-5 pt-2">
          <div className="bg-gradient-to-br from-sky-700 via-slate-700 to-emerald-900 border border-slate-200 rounded-2xl p-4 w-full sm:w-64 h-28 flex items-center justify-center shrink-0">
            <img
              src={transparentPreviewUrl}
              alt={companyName || 'Logo da Empresa'}
              referrerPolicy="no-referrer"
              className="max-h-20 max-w-full object-contain [filter:drop-shadow(0_0_3px_rgba(255,255,255,0.92))]"
            />
          </div>

          <div className="space-y-3 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold min-h-[44px] whitespace-nowrap shrink-0"
              >
                <Upload className="w-4 h-4" />
                Alterar Logo da Empresa
              </button>
              <button
                type="button"
                onClick={() => {
                  setPendingLogoDataUrl(undefined);
                  setResetLogo(true);
                }}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold min-h-[44px] whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-4 h-4" />
                Restaurar Logo CSS Padrão
              </button>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleLogoFile}
                className="hidden"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="settings-company" className="block text-xs font-semibold text-slate-700 mb-1">
                  Nome da Empresa (Marca d’Água)
                </label>
                <input
                  id="settings-company"
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <div>
                <label htmlFor="settings-author" className="block text-xs font-semibold text-slate-700 mb-1">
                  Autoria do Aplicativo (SESMT)
                </label>
                <input
                  id="settings-author"
                  type="text"
                  value={appAuthor}
                  onChange={(e) => setAppAuthor(e.target.value)}
                  placeholder="Seu nome · SESMT Segurança do Trabalho"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Default Project & Field Metadata */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Padrão de Preenchimento do Projeto e Câmera</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Estes campos pré-carregam a descrição em tempo real ao abrir a câmera, podendo ser editados a qualquer momento.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          <div className="md:col-span-2">
            <label htmlFor="settings-project" className="block text-xs font-semibold text-slate-700 mb-1">
              Nome do Projeto Padrão
            </label>
            <input
              id="settings-project"
              type="text"
              value={defaultProjectName}
              onChange={(e) => setDefaultProjectName(e.target.value)}
              placeholder="Ex: LT 500kV Serra do Mel — Assú III"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Tipo de Atividade Padrão</label>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setDefaultActivityType('inspecao')}
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                  defaultActivityType === 'inspecao'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Inspeção
              </button>
              <button
                type="button"
                onClick={() => setDefaultActivityType('treinamento')}
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                  defaultActivityType === 'treinamento'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Treinamento
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="settings-tower" className="block text-xs font-semibold text-slate-700 mb-1">
              Local da Torre Padrão
            </label>
            <input
              id="settings-tower"
              type="text"
              value={defaultTowerLocation}
              onChange={(e) => setDefaultTowerLocation(e.target.value)}
              placeholder="Ex: 97/1"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="settings-act-name" className="block text-xs font-semibold text-slate-700 mb-1">
              Nome da Atividade Padrão
            </label>
            <input
              id="settings-act-name"
              type="text"
              value={defaultActivityName}
              onChange={(e) => setDefaultActivityName(e.target.value)}
              placeholder="Ex: Inspeção de Segurança em Altura / Treinamento NR-35"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div>
            <label htmlFor="settings-resp-act" className="block text-xs font-semibold text-slate-700 mb-1">
              Responsável pela Atividade
            </label>
            <input
              id="settings-resp-act"
              type="text"
              value={defaultActivityResponsible}
              onChange={(e) => setDefaultActivityResponsible(e.target.value)}
              placeholder="Nome completo"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div>
            <label htmlFor="settings-resp-insp" className="block text-xs font-semibold text-slate-700 mb-1">
              Responsável pela Inspeção
            </label>
            <input
              id="settings-resp-insp"
              type="text"
              value={defaultInspectionResponsible}
              onChange={(e) => setDefaultInspectionResponsible(e.target.value)}
              placeholder="Nome completo"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-semibold text-slate-900">
              Envio Automático para Servidor Central
            </div>
            <p className="text-xs text-slate-500">
              Envia cada foto imediatamente após o clique na câmera (ou enfileira automaticamente se estiver sem sinal).
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={autoUpload}
            onClick={() => setAutoUpload((prev) => !prev)}
            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
              autoUpload ? 'bg-emerald-700' : 'bg-slate-300'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform ${
                autoUpload ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-semibold text-slate-900">
              Exibir Coordenadas Numéricas (Lat/Lon) na Foto
            </div>
            <p className="text-xs text-slate-500">
              Por padrão exibe apenas o endereço do local na foto; ative se quiser imprimir também latitude e longitude.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={showCoordinates}
            onClick={() => setShowCoordinates((prev) => !prev)}
            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
              showCoordinates ? 'bg-emerald-700' : 'bg-slate-300'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform ${
                showCoordinates ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 text-sm font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3">
          <Check className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={isSaving}
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-400 text-white text-sm font-semibold min-h-[46px]"
        >
          <Save className="w-4 h-4" />
          {isSaving ? 'Salvando...' : 'Salvar Configurações'}
        </button>
      </div>
    </form>
  );
};
