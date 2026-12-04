import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, ImageDown, Share2, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

const BASE = import.meta.env.BASE_URL;

export function getShareableAppUrl(): string {
  if (typeof window === 'undefined') return '';
  const origin = window.location.origin;
  if (origin.includes('://ais-dev-')) {
    return origin.replace('://ais-dev-', '://ais-pre-');
  }
  return `${origin}${BASE}`;
}

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  const shareUrl = useMemo(() => getShareableAppUrl(), []);

  const handleInstallClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (!ok) setShowGuide(true);
      return;
    }
    setShowGuide(true);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const whatsappInviteUrl = `https://wa.me/?text=${encodeURIComponent(
    `Acesse o aplicativo *EVIDENCIAL — Registro de Evidências em Tempo Real* pelo link:\n${shareUrl}`
  )}`;

  if (isInstalled) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void handleInstallClick()}
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold min-h-[40px] whitespace-nowrap shrink-0 transition-colors"
      >
        {isInstallable ? (
          <Download className="w-4 h-4 text-emerald-700" />
        ) : (
          <Smartphone className="w-4 h-4 text-emerald-700" />
        )}
        <span className="hidden sm:inline">Instalar / Link</span>
        <span className="sm:hidden">Instalar</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <img
                  src={`${BASE}assets/aistudio/Evidencial__Seguran_a_em_Tempo_Real_2ef41cee.png`}
                  alt="EVIDENCIAL"
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-xl object-cover shrink-0"
                />
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Link Direto e Atalho no Celular</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Use no Shortcut Maker, instale na tela inicial ou compartilhe com sua equipe.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 min-h-[40px] min-w-[40px] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {shareUrl && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                <div className="text-xs font-semibold text-slate-800">
                  Link Direto do Aplicativo (sem entrar no editor):
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    className="flex-1 bg-white border border-slate-200 rounded-lg px-2.5 py-2 text-xs font-mono-tabular text-slate-700"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopyUrl()}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold min-h-[36px] shrink-0"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copiado' : 'Copiar'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <a
                    href={`${BASE}pwa-512x512.png`}
                    download="EVIDENCIAL_icone.png"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold min-h-[36px]"
                  >
                    <ImageDown className="w-3.5 h-3.5 text-emerald-700" />
                    Baixar Ícone (PNG)
                  </a>
                  <a
                    href={whatsappInviteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold min-h-[36px]"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    Compartilhar Link no WhatsApp
                  </a>
                </div>
              </div>
            )}

            <div className="space-y-2.5 text-xs text-slate-700 leading-relaxed">
              <div className="border border-slate-200 rounded-xl p-3 space-y-1">
                <div className="font-bold text-slate-900">Usando o Shortcut Maker (Android)</div>
                <p>
                  1. Toque em <strong>Baixar Ícone (PNG)</strong> acima para salvar o ícone EVIDENCIAL na galeria.<br />
                  2. Copie o <strong>Link Direto</strong> acima.<br />
                  3. No <strong>Shortcut Maker</strong>, escolha <strong>Website</strong> → cole o link → em <strong>Ícone</strong>, selecione a imagem baixada → nomeie como <strong>EVIDENCIAL</strong> e crie o atalho.
                </p>
              </div>

              {!isIOS ? (
                <div className="border border-slate-200 rounded-xl p-3 space-y-1">
                  <div className="font-bold text-slate-900">Instalação Direta no Chrome (Android)</div>
                  <p>
                    Abra o Link Direto no Chrome, toque no menu <strong>⋮</strong> e em{' '}
                    <strong>Instalar aplicativo</strong> ou <strong>Adicionar à tela inicial</strong>.
                  </p>
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl p-3 space-y-1">
                  <div className="font-bold text-slate-900">iPhone / iPad (Safari)</div>
                  <p>
                    Abra o Link Direto no Safari, toque em <strong>Compartilhar</strong> e depois em{' '}
                    <strong>Adicionar à Tela de Início</strong>.
                  </p>
                </div>
              )}

              <div className="border border-amber-200 bg-amber-50 rounded-xl p-3 space-y-1 text-amber-950">
                <div className="font-bold">Acesso público para qualquer pessoa</div>
                <p>
                  No botão <strong>Share / Compartilhar</strong> do Google AI Studio, libere o acesso público do app para que outras pessoas abram o link direto sem precisar logar no Google AI, ou publique o código em um servidor próprio (Cloud Run / VPS / domínio próprio).
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold min-h-[44px]"
            >
              Fechar
            </button>
          </div>
        </div>
      )}
    </>
  );
};
