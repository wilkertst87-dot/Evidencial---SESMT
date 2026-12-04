import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  CloudUpload,
  Edit3,
  ImagePlus,
  MapPin,
  RefreshCw,
  Share2,
  SwitchCamera,
  X,
} from 'lucide-react';
import type { AppSettings, CaptureMetadata, EvidenceRecord } from '../types';
import { useGeolocation } from '../hooks/useGeolocation';
import { useTransparentLogo } from '../hooks/useTransparentLogo';
import { formatPtBrDateTime, renderWatermarkedPhoto } from '../utils/watermark';
import { shareEvidenceToWhatsApp, type ShareEvidencePayload } from '../utils/shareWhatsApp';
import { PWAInstallButton } from './PWAInstallButton';

interface CameraCaptureProps {
  settings: AppSettings;
  metadata: CaptureMetadata;
  onMetadataChange: (next: CaptureMetadata) => void;
  onCaptureUpload: (payload: {
    id: string;
    imageDataUrl: string;
    rawImageDataUrl?: string;
    metadata: CaptureMetadata;
    capturedAt: string;
    latitude: number | null;
    longitude: number | null;
    accuracyMeters: number | null;
    locationAddress: string;
    deviceLabel: string;
  }) => Promise<{ ok: boolean; record?: EvidenceRecord; queued?: boolean }>;
  pendingCount: number;
  onSyncPending: () => void;
}

export const CameraCapture: React.FC<CameraCaptureProps> = ({
  settings,
  metadata,
  onMetadataChange,
  onCaptureUpload,
  pendingCount,
  onSyncPending,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraState, setCameraState] = useState<'starting' | 'active' | 'error'>('starting');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isPortraitStream, setIsPortraitStream] = useState<boolean>(false);
  const [now, setNow] = useState<Date>(() => new Date());
  const [isCapturing, setIsCapturing] = useState(false);
  const [isEditDrawerOpen, setIsEditDrawerOpen] = useState(false);
  const [lastStatus, setLastStatus] = useState<{
    type: 'success' | 'queued' | 'error';
    message: string;
    previewUrl?: string;
    sharePayload?: ShareEvidencePayload;
  } | null>(null);
  const [flashEffect, setFlashEffect] = useState(false);

  const geo = useGeolocation(true);
  const transparentLogoUrl = useTransparentLogo(settings.logoUrl);

  // Live clock updating every second for real-time HUD
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  }, []);

  const startCamera = useCallback(
    async (targetFacing: 'environment' | 'user') => {
      stopStream();
      setCameraState('starting');
      setCameraError(null);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraState('error');
        setCameraError('Câmera ao vivo indisponível neste navegador. Use o botão "Câmera Nativa / Foto".');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: targetFacing },
            width: { ideal: 3840 },
            height: { ideal: 2160 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          if (videoRef.current.videoWidth > 0 && videoRef.current.videoHeight > 0) {
            setIsPortraitStream(videoRef.current.videoHeight > videoRef.current.videoWidth);
          }
        }
        setCameraState('active');
      } catch (err) {
        setCameraState('error');
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Permissão da câmera bloqueada. Autorize a câmera ou use "Câmera Nativa / Foto".'
            : 'Não foi possível iniciar a câmera ao vivo. Use "Câmera Nativa / Foto" para registrar.';
        setCameraError(msg);
      }
    },
    [stopStream]
  );

  useEffect(() => {
    void startCamera(facingMode);
    return () => {
      stopStream();
    };
  }, [facingMode, startCamera, stopStream]);

  const processAndSend = useCallback(
    async (source: HTMLVideoElement | string) => {
      setIsCapturing(true);
      setFlashEffect(true);
      setTimeout(() => setFlashEffect(false), 180);

      try {
        const capturedDate = new Date();
        const { watermarkedDataUrl, rawDataUrl } = await renderWatermarkedPhoto(source, {
          logoUrl: settings.logoUrl,
          companyName: settings.companyName,
          metadata,
          capturedAt: capturedDate,
          latitude: geo.latitude,
          longitude: geo.longitude,
          accuracyMeters: geo.accuracyMeters,
          locationAddress: geo.locationAddress,
          showCoordinates: settings.showCoordinates,
        });

        const capturedAtIso = capturedDate.toISOString();
        const id = `ev_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const result = await onCaptureUpload({
          id,
          imageDataUrl: watermarkedDataUrl,
          rawImageDataUrl: rawDataUrl,
          metadata: { ...metadata },
          capturedAt: capturedAtIso,
          latitude: geo.latitude,
          longitude: geo.longitude,
          accuracyMeters: geo.accuracyMeters,
          locationAddress: geo.locationAddress,
          deviceLabel: navigator.userAgent.includes('Mobile') ? 'Celular de Campo' : 'Estação Web',
        });

        const sharePayload: ShareEvidencePayload = {
          imageUrl: watermarkedDataUrl,
          projectName: metadata.projectName,
          activityType: metadata.activityType,
          activityName: metadata.activityName,
          activityResponsible: metadata.activityResponsible,
          inspectionResponsible: metadata.inspectionResponsible,
          towerLocation: metadata.towerLocation,
          notes: metadata.notes,
          capturedAt: capturedAtIso,
          latitude: geo.latitude,
          longitude: geo.longitude,
          locationAddress: geo.locationAddress,
        };

        if (result.ok) {
          setLastStatus({
            type: 'success',
            message: 'Foto carimbada e enviada ao servidor central.',
            previewUrl: watermarkedDataUrl,
            sharePayload,
          });
        } else if (result.queued) {
          setLastStatus({
            type: 'queued',
            message: 'Sem conexão agora. Foto salva na fila para envio automático.',
            previewUrl: watermarkedDataUrl,
            sharePayload,
          });
        } else {
          setLastStatus({
            type: 'error',
            message: 'Falha ao enviar foto para o servidor.',
            sharePayload,
          });
        }
      } catch (err) {
        setLastStatus({
          type: 'error',
          message: err instanceof Error ? err.message : 'Erro ao processar foto.',
        });
      } finally {
        setIsCapturing(false);
      }
    },
    [
      geo.accuracyMeters,
      geo.latitude,
      geo.locationAddress,
      geo.longitude,
      metadata,
      onCaptureUpload,
      settings.companyName,
      settings.logoUrl,
      settings.showCoordinates,
    ]
  );

  const handleVideoMetrics = () => {
    const video = videoRef.current;
    if (video && video.videoWidth > 0 && video.videoHeight > 0) {
      setIsPortraitStream(video.videoHeight > video.videoWidth);
    }
  };

  const handleShutterClick = async () => {
    if (!videoRef.current || cameraState !== 'active' || isCapturing) return;

    // Try native ImageCapture.takePhoto() first for maximum camera sensor resolution
    const track = streamRef.current?.getVideoTracks()[0];
    const ImageCaptureCtor = (
      window as unknown as {
        ImageCapture?: new (mediaTrack: MediaStreamTrack) => { takePhoto: () => Promise<Blob> };
      }
    ).ImageCapture;

    if (track && ImageCaptureCtor) {
      try {
        const capturer = new ImageCaptureCtor(track);
        const photoBlob = await capturer.takePhoto();
        const blobUrl = URL.createObjectURL(photoBlob);
        try {
          await processAndSend(blobUrl);
          return;
        } finally {
          URL.revokeObjectURL(blobUrl);
        }
      } catch {
        // Fallback smoothly to live video frame capture
      }
    }

    await processAndSend(videoRef.current);
  };

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        await processAndSend(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleShareLast = async () => {
    if (!lastStatus?.sharePayload) return;
    await shareEvidenceToWhatsApp(lastStatus.sharePayload);
  };

  const { dateStr, timeStr } = formatPtBrDateTime(now);
  const coordLabel =
    settings.showCoordinates && geo.latitude !== null && geo.longitude !== null
      ? `GPS: ${geo.latitude.toFixed(6)}, ${geo.longitude.toFixed(6)}`
      : '';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left/Main Column: Live Camera Viewfinder with 100% Transparent Top & Bottom Watermark HUD */}
      <div className="lg:col-span-8 flex flex-col gap-3">
        <div
          className={`relative w-full bg-slate-950 rounded-2xl overflow-hidden border border-slate-200 shadow-sm flex items-center justify-center ${
            isPortraitStream ? 'aspect-[3/4] max-h-[78vh] mx-auto' : 'aspect-[4/3] sm:aspect-[16/10]'
          }`}
        >
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            disablePictureInPicture
            disableRemotePlayback
            controlsList="nodownload nofullscreen noremoteplayback"
            onLoadedMetadata={handleVideoMetrics}
            onResize={handleVideoMetrics}
            className={`w-full h-full object-cover ${cameraState === 'active' ? 'opacity-100' : 'opacity-0'}`}
          />

          {/* Subtle Time-Stamp viewfinder corner brackets */}
          {cameraState === 'active' && (
            <div className="pointer-events-none absolute inset-2.5 z-10 opacity-45">
              <div className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-white/80 rounded-tl-sm" />
              <div className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-white/80 rounded-tr-sm" />
              <div className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-white/80 rounded-bl-sm" />
              <div className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-white/80 rounded-br-sm" />
            </div>
          )}

          {/* Camera shutter flash */}
          {flashEffect && <div className="absolute inset-0 bg-white/80 pointer-events-none z-30" />}

          {/* Camera unavailable / permission fallback */}
          {cameraState !== 'active' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-white bg-slate-900 z-10">
              <Camera className="w-10 h-10 text-emerald-400 mb-3" />
              <p className="text-base font-semibold max-w-md">
                {cameraState === 'starting' ? 'Iniciando câmera em tempo real...' : 'Câmera ao vivo não detectada'}
              </p>
              {cameraError && <p className="text-xs text-slate-300 mt-1.5 max-w-md">{cameraError}</p>}
              <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => void startCamera(facingMode)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-medium transition-colors min-h-[44px] whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="w-4 h-4" />
                  Tentar Câmera
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-sm font-medium transition-colors min-h-[44px] whitespace-nowrap shrink-0"
                >
                  <ImagePlus className="w-4 h-4" />
                  Câmera Nativa / Foto
                </button>
              </div>
            </div>
          )}

          {/* TOP CORNER TRANSPARENT WATERMARK HUD: Transparent Logo + Shadowed Date, Time & Address */}
          <div className="absolute top-3.5 left-3.5 right-3.5 z-20 pointer-events-none flex items-start gap-3">
            <img
              src={transparentLogoUrl}
              alt={settings.companyName}
              referrerPolicy="no-referrer"
              className="h-7 sm:h-9 w-auto max-w-[100px] object-contain shrink-0 [filter:drop-shadow(0_0_2px_rgba(255,255,255,0.95))]"
            />
            <div className="min-w-0 text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.96),0_0_8px_rgba(0,0,0,0.85)]">
              <div className="font-mono-tabular text-sm sm:text-base font-bold tracking-tight">
                {dateStr} · {timeStr}
              </div>
              {coordLabel && (
                <div className="font-mono-tabular text-xs font-semibold text-emerald-300">
                  {coordLabel}
                </div>
              )}
              {geo.locationAddress && (
                <div className="text-xs sm:text-sm font-semibold text-white line-clamp-2 max-w-[300px] sm:max-w-[520px] leading-snug">
                  {geo.locationAddress}
                </div>
              )}
            </div>
          </div>

          {/* BOTTOM CORNER TRANSPARENT DESCRIPTION HUD: Text ONLY, larger & crisp */}
          <div className="absolute bottom-3.5 left-3.5 right-3.5 z-20 flex items-end justify-between gap-3">
            <div className="flex-1 min-w-0 pointer-events-none text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.96),0_0_8px_rgba(0,0,0,0.88)] space-y-0.5 leading-snug">
              <div className="text-sm sm:text-base font-bold line-clamp-2">
                Projeto: {metadata.projectName || 'Não informado'}
              </div>
              <div className="text-xs sm:text-sm font-semibold text-white line-clamp-2">
                {metadata.activityType === 'treinamento' ? 'Treinamento' : 'Inspeção'}:{' '}
                {metadata.activityName || 'Não informada'}
              </div>
              <div className="text-xs sm:text-sm font-medium text-slate-100">
                Resp. Atividade: {metadata.activityResponsible || 'Não informado'}
              </div>
              <div className="text-xs sm:text-sm font-medium text-slate-100">
                Resp. Inspeção: {metadata.inspectionResponsible || 'Não informado'}
              </div>
              <div className="font-mono-tabular text-xs sm:text-sm font-bold text-emerald-300">
                Local / Torre: {metadata.towerLocation || 'Não informado'}
              </div>
              {metadata.notes.trim() && (
                <div className="text-xs sm:text-sm font-medium text-slate-100 line-clamp-2">
                  Obs.: {metadata.notes.trim()}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsEditDrawerOpen(true)}
              aria-label="Editar descrição na câmera"
              className="lg:hidden bg-white/95 hover:bg-white text-slate-900 rounded-xl p-3 shadow-lg min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0"
            >
              <Edit3 className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Camera Action Bar */}
        <div className="bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-medium min-h-[44px] whitespace-nowrap shrink-0 transition-colors"
            >
              <SwitchCamera className="w-4 h-4" />
              Trocar Câmera
            </button>
            <button
              type="button"
              onClick={geo.refresh}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-medium min-h-[44px] whitespace-nowrap shrink-0 transition-colors"
            >
              <MapPin className="w-4 h-4 text-emerald-700" />
              Atualizar GPS
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-medium min-h-[44px] whitespace-nowrap shrink-0 transition-colors"
            >
              <ImagePlus className="w-4 h-4" />
              Câmera Nativa / Foto
            </button>
            <PWAInstallButton />
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFilePicked}
              className="hidden"
            />
          </div>

          <button
            type="button"
            disabled={cameraState !== 'active' || isCapturing}
            onClick={() => void handleShutterClick()}
            className="inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-semibold text-sm min-h-[48px] w-full sm:w-auto shadow-sm transition-colors whitespace-nowrap shrink-0"
          >
            <Camera className="w-5 h-5" />
            {isCapturing ? 'Registrando e Enviando...' : 'Registrar Foto com Marca d’Água'}
          </button>
        </div>

        {/* Upload / Sync + Instant WhatsApp Share Feedback Banner */}
        {(lastStatus || pendingCount > 0) && (
          <div className="bg-white border border-slate-200 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
            {lastStatus && (
              <div className="flex items-center gap-3 min-w-0 flex-1">
                {lastStatus.previewUrl && (
                  <img
                    src={lastStatus.previewUrl}
                    alt="Última foto registrada"
                    referrerPolicy="no-referrer"
                    className="w-20 h-20 object-contain bg-slate-950 rounded-xl border border-slate-200 shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                    {lastStatus.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />}
                    {lastStatus.type === 'queued' && <CloudUpload className="w-4 h-4 text-amber-600 shrink-0" />}
                    <span className="truncate">{lastStatus.message}</span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Envio automático para o servidor central {settings.autoUpload ? 'ativo' : 'pausado'}.
                  </p>
                </div>
              </div>
            )}

            <div className="flex items-center gap-2 shrink-0">
              {lastStatus?.sharePayload && (
                <button
                  type="button"
                  onClick={() => void handleShareLast()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold min-h-[42px] whitespace-nowrap shrink-0 transition-colors"
                >
                  <Share2 className="w-4 h-4" />
                  Enviar no WhatsApp
                </button>
              )}

              {pendingCount > 0 && (
                <button
                  type="button"
                  onClick={onSyncPending}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold min-h-[40px] whitespace-nowrap shrink-0 hover:bg-amber-100"
                >
                  <CloudUpload className="w-4 h-4" />
                  Sincronizar {pendingCount} pendente(s)
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Right Column (Desktop) / Modal Drawer (Mobile): Live Editable Description Fields */}
      <div
        className={`${
          isEditDrawerOpen
            ? 'fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4'
            : 'hidden lg:block lg:col-span-4'
        }`}
      >
        <div className="bg-white w-full sm:max-w-lg lg:max-w-none rounded-t-3xl sm:rounded-2xl border border-slate-200 p-5 max-h-[88vh] overflow-y-auto shadow-xl lg:shadow-none">
          <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900">Dados em Tempo Real na Câmera</h2>
              <p className="text-xs text-slate-500">Qualquer alteração reflete na hora no canto inferior da foto.</p>
            </div>
            {isEditDrawerOpen && (
              <button
                type="button"
                onClick={() => setIsEditDrawerOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>

          <div className="mt-4 space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tipo de Registro</label>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => onMetadataChange({ ...metadata, activityType: 'inspecao' })}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors min-h-[40px] ${
                    metadata.activityType === 'inspecao'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Inspeção
                </button>
                <button
                  type="button"
                  onClick={() => onMetadataChange({ ...metadata, activityType: 'treinamento' })}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors min-h-[40px] ${
                    metadata.activityType === 'treinamento'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Treinamento
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="cam-project" className="block text-xs font-semibold text-slate-700 mb-1">
                Nome do Projeto
              </label>
              <input
                id="cam-project"
                type="text"
                value={metadata.projectName}
                onChange={(e) => onMetadataChange({ ...metadata, projectName: e.target.value })}
                placeholder="Ex: LT 500kV Serra do Mel — Assú III"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label htmlFor="cam-activity" className="block text-xs font-semibold text-slate-700 mb-1">
                Nome da Atividade
              </label>
              <input
                id="cam-activity"
                type="text"
                value={metadata.activityName}
                onChange={(e) => onMetadataChange({ ...metadata, activityName: e.target.value })}
                placeholder="Ex: Inspeção de Isoladores / DDS NR-35"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
              <div>
                <label htmlFor="cam-resp-act" className="block text-xs font-semibold text-slate-700 mb-1">
                  Responsável pela Atividade
                </label>
                <input
                  id="cam-resp-act"
                  type="text"
                  value={metadata.activityResponsible}
                  onChange={(e) => onMetadataChange({ ...metadata, activityResponsible: e.target.value })}
                  placeholder="Nome do encarregado / instrutor"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label htmlFor="cam-resp-insp" className="block text-xs font-semibold text-slate-700 mb-1">
                  Responsável pela Inspeção
                </label>
                <input
                  id="cam-resp-insp"
                  type="text"
                  value={metadata.inspectionResponsible}
                  onChange={(e) => onMetadataChange({ ...metadata, inspectionResponsible: e.target.value })}
                  placeholder="Nome do inspetor / TST"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div>
              <label htmlFor="cam-tower" className="block text-xs font-semibold text-slate-700 mb-1">
                Local da Torre / Frente de Serviço
              </label>
              <input
                id="cam-tower"
                type="text"
                value={metadata.towerLocation}
                onChange={(e) => onMetadataChange({ ...metadata, towerLocation: e.target.value })}
                placeholder="Ex: 97/1"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label htmlFor="cam-notes" className="block text-xs font-semibold text-slate-700 mb-1">
                Descrição / Observação Adicional (Opcional)
              </label>
              <textarea
                id="cam-notes"
                rows={2}
                value={metadata.notes}
                onChange={(e) => onMetadataChange({ ...metadata, notes: e.target.value })}
                placeholder="Detalhes da inspeção, não conformidade ou treinamento..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            {isEditDrawerOpen && (
              <button
                type="button"
                onClick={() => setIsEditDrawerOpen(false)}
                className="w-full py-3 rounded-xl bg-slate-900 text-white text-sm font-semibold min-h-[44px]"
              >
                Aplicar na Câmera
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
