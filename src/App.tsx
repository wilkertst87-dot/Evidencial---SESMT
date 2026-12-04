import { useCallback, useEffect, useState } from 'react';
import { Camera, LayoutGrid, Settings } from 'lucide-react';
import type { ActivityType, AppSettings, CaptureMetadata, EvidenceRecord, PendingUploadItem } from './types';
import { CameraCapture } from './components/CameraCapture';
import { MonitoringDashboard } from './components/MonitoringDashboard';
import { SettingsPanel } from './components/SettingsPanel';
import { EvidenceModal } from './components/EvidenceModal';
import {
  enqueuePendingUpload,
  loadPendingQueue,
  removePendingUpload,
} from './utils/offlineQueue';
import {
  deleteLocalEvidence,
  listLocalEvidences,
  loadLocalSettings,
  putLocalEvidence,
  saveLocalSettings,
} from './utils/localDb';

type ActiveTab = 'camera' | 'monitoring' | 'settings';

const BASE = import.meta.env.BASE_URL;
const DEFAULT_LOGO = `${BASE}assets/aistudio/WhatsApp_Image_2026-06-16_at_09.52.48_39174cbc.jpeg`;
const APP_ICON = `${BASE}assets/aistudio/Evidencial__Seguran_a_em_Tempo_Real_2ef41cee.png`;

const DEFAULT_SETTINGS: AppSettings = {
  companyName: 'CSS',
  appAuthor: 'Wilker Santos · SESMT Segurança do Trabalho',
  logoUrl: DEFAULT_LOGO,
  defaultProjectName: 'LT 500kV — Inspeção de Campo',
  defaultActivityType: 'inspecao',
  defaultActivityName: 'Inspeção de Segurança e Montagem',
  defaultActivityResponsible: '',
  defaultInspectionResponsible: '',
  defaultTowerLocation: '97/1',
  autoUpload: true,
  showCoordinates: false,
  updatedAt: '',
};

const METADATA_STORAGE_KEY = 'css_campo_live_metadata_v1';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('camera');
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [evidences, setEvidences] = useState<EvidenceRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasServerBackend, setHasServerBackend] = useState<boolean>(true);
  const [selectedEvidence, setSelectedEvidence] = useState<EvidenceRecord | null>(null);
  const [pendingQueue, setPendingQueue] = useState<PendingUploadItem[]>(() => loadPendingQueue());

  const [metadata, setMetadata] = useState<CaptureMetadata>(() => {
    try {
      const saved = localStorage.getItem(METADATA_STORAGE_KEY);
      if (saved) {
        return JSON.parse(saved) as CaptureMetadata;
      }
    } catch {
      // ignore storage errors
    }
    return {
      projectName: DEFAULT_SETTINGS.defaultProjectName,
      activityType: DEFAULT_SETTINGS.defaultActivityType,
      activityName: DEFAULT_SETTINGS.defaultActivityName,
      activityResponsible: DEFAULT_SETTINGS.defaultActivityResponsible,
      inspectionResponsible: DEFAULT_SETTINGS.defaultInspectionResponsible,
      towerLocation: DEFAULT_SETTINGS.defaultTowerLocation,
      notes: '',
    };
  });

  const handleMetadataChange = useCallback((next: CaptureMetadata) => {
    setMetadata(next);
    try {
      localStorage.setItem(METADATA_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }, []);

  // Initial load: tries Express backend first, automatically falls back to IndexedDB/localStorage on GitHub Pages
  const fetchInitialData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [settingsRes, evidencesRes] = await Promise.all([
        fetch(`${BASE}api/settings`),
        fetch(`${BASE}api/evidences`),
      ]);
      const isJsonSettings =
        settingsRes.ok && (settingsRes.headers.get('content-type') || '').includes('application/json');
      const isJsonEvidences =
        evidencesRes.ok && (evidencesRes.headers.get('content-type') || '').includes('application/json');

      if (isJsonSettings && isJsonEvidences) {
        setHasServerBackend(true);
        const s = (await settingsRes.json()) as AppSettings;
        setSettings(s);
        setMetadata((prev) => {
          const hasStored = Boolean(localStorage.getItem(METADATA_STORAGE_KEY));
          if (hasStored) return prev;
          return {
            projectName: s.defaultProjectName,
            activityType: s.defaultActivityType,
            activityName: s.defaultActivityName,
            activityResponsible: s.defaultActivityResponsible,
            inspectionResponsible: s.defaultInspectionResponsible,
            towerLocation: s.defaultTowerLocation,
            notes: '',
          };
        });
        const list = (await evidencesRes.json()) as EvidenceRecord[];
        setEvidences(list);
        return;
      }

      // Static hosting mode (GitHub Pages)
      setHasServerBackend(false);
      const localSettings = loadLocalSettings(DEFAULT_SETTINGS);
      setSettings(localSettings);
      const localList = await listLocalEvidences();
      setEvidences(localList);
    } catch {
      setHasServerBackend(false);
      const localSettings = loadLocalSettings(DEFAULT_SETTINGS);
      setSettings(localSettings);
      const localList = await listLocalEvidences();
      setEvidences(localList);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchInitialData();
  }, [fetchInitialData]);

  // Real-time Server-Sent Events subscription (when running with Express backend)
  useEffect(() => {
    if (!hasServerBackend) return;
    const source = new EventSource(`${BASE}api/events`);

    source.addEventListener('evidence:created', (evt) => {
      try {
        const record = JSON.parse((evt as MessageEvent).data) as EvidenceRecord;
        setEvidences((prev) => {
          if (prev.some((item) => item.id === record.id)) return prev;
          return [record, ...prev];
        });
      } catch {
        // ignore parse errors
      }
    });

    source.addEventListener('evidence:updated', (evt) => {
      try {
        const updated = JSON.parse((evt as MessageEvent).data) as EvidenceRecord;
        setEvidences((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
        setSelectedEvidence((prev) => (prev && prev.id === updated.id ? updated : prev));
      } catch {
        // ignore
      }
    });

    source.addEventListener('evidence:deleted', (evt) => {
      try {
        const payload = JSON.parse((evt as MessageEvent).data) as { id: string };
        setEvidences((prev) => prev.filter((item) => item.id !== payload.id));
        setSelectedEvidence((prev) => (prev && prev.id === payload.id ? null : prev));
      } catch {
        // ignore
      }
    });

    source.addEventListener('settings:updated', (evt) => {
      try {
        const updatedSettings = JSON.parse((evt as MessageEvent).data) as AppSettings;
        setSettings(updatedSettings);
      } catch {
        // ignore
      }
    });

    return () => {
      source.close();
    };
  }, [hasServerBackend]);

  const uploadToServer = useCallback(
    async (item: {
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
    }): Promise<EvidenceRecord> => {
      if (!hasServerBackend) {
        const now = new Date().toISOString();
        const localRecord: EvidenceRecord = {
          id: item.id,
          imageUrl: item.imageDataUrl,
          rawImageUrl: item.rawImageDataUrl,
          projectName: item.metadata.projectName || 'Projeto não informado',
          activityType: item.metadata.activityType,
          activityName: item.metadata.activityName || 'Registro de Campo',
          activityResponsible: item.metadata.activityResponsible || 'Não informado',
          inspectionResponsible: item.metadata.inspectionResponsible || 'Não informado',
          towerLocation: item.metadata.towerLocation || 'Não informado',
          notes: item.metadata.notes || '',
          capturedAt: item.capturedAt,
          latitude: item.latitude,
          longitude: item.longitude,
          accuracyMeters: item.accuracyMeters,
          locationAddress: item.locationAddress,
          deviceLabel: item.deviceLabel,
          createdAt: now,
          updatedAt: now,
        };
        await putLocalEvidence(localRecord);
        return localRecord;
      }

      const response = await fetch(`${BASE}api/evidences`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: item.id,
          imageDataUrl: item.imageDataUrl,
          rawImageDataUrl: item.rawImageDataUrl,
          projectName: item.metadata.projectName,
          activityType: item.metadata.activityType,
          activityName: item.metadata.activityName,
          activityResponsible: item.metadata.activityResponsible,
          inspectionResponsible: item.metadata.inspectionResponsible,
          towerLocation: item.metadata.towerLocation,
          notes: item.metadata.notes,
          capturedAt: item.capturedAt,
          latitude: item.latitude,
          longitude: item.longitude,
          accuracyMeters: item.accuracyMeters,
          locationAddress: item.locationAddress,
          deviceLabel: item.deviceLabel,
        }),
      });
      if (!response.ok) {
        throw new Error('Erro no envio ao servidor.');
      }
      return (await response.json()) as EvidenceRecord;
    },
    [hasServerBackend]
  );

  const syncPendingUploads = useCallback(async () => {
    const queue = loadPendingQueue();
    if (queue.length === 0) return;

    for (const item of queue) {
      try {
        const created = await uploadToServer(item);
        setEvidences((prev) => (prev.some((x) => x.id === created.id) ? prev : [created, ...prev]));
        const nextQueue = removePendingUpload(item.id);
        setPendingQueue(nextQueue);
      } catch {
        break;
      }
    }
  }, [uploadToServer]);

  useEffect(() => {
    const handleOnline = () => {
      void syncPendingUploads();
    };
    window.addEventListener('online', handleOnline);
    if (navigator.onLine && pendingQueue.length > 0) {
      void syncPendingUploads();
    }
    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, [pendingQueue.length, syncPendingUploads]);

  const handleCaptureUpload = useCallback(
    async (payload: {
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
    }) => {
      if (hasServerBackend && !settings.autoUpload) {
        const nextQueue = enqueuePendingUpload({
          ...payload,
          queuedAt: new Date().toISOString(),
        });
        setPendingQueue(nextQueue);
        return { ok: false, queued: true };
      }

      try {
        const record = await uploadToServer(payload);
        setEvidences((prev) => (prev.some((x) => x.id === record.id) ? prev : [record, ...prev]));
        return { ok: true, record };
      } catch {
        const nextQueue = enqueuePendingUpload({
          ...payload,
          queuedAt: new Date().toISOString(),
        });
        setPendingQueue(nextQueue);
        return { ok: false, queued: true };
      }
    },
    [hasServerBackend, settings.autoUpload, uploadToServer]
  );

  const handleSaveEvidenceEdit = async (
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
  ) => {
    if (!hasServerBackend) {
      const existing = evidences.find((item) => item.id === id);
      if (!existing) throw new Error('Evidência não encontrada.');
      const updated: EvidenceRecord = {
        ...existing,
        projectName: updates.projectName || existing.projectName,
        activityType: updates.activityType,
        activityName: updates.activityName || existing.activityName,
        activityResponsible: updates.activityResponsible || 'Não informado',
        inspectionResponsible: updates.inspectionResponsible || 'Não informado',
        towerLocation: updates.towerLocation || 'Não informado',
        notes: updates.notes,
        locationAddress: updates.locationAddress,
        imageUrl: updates.imageDataUrl || existing.imageUrl,
        updatedAt: new Date().toISOString(),
      };
      await putLocalEvidence(updated);
      setEvidences((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setSelectedEvidence(updated);
      return;
    }

    const res = await fetch(`${BASE}api/evidences/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    if (!res.ok) {
      throw new Error('Falha ao atualizar registro.');
    }
    const updated = (await res.json()) as EvidenceRecord;
    setEvidences((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    setSelectedEvidence(updated);
  };

  const handleDeleteEvidence = async (id: string) => {
    if (!hasServerBackend) {
      await deleteLocalEvidence(id);
      setEvidences((prev) => prev.filter((item) => item.id !== id));
      return;
    }

    const res = await fetch(`${BASE}api/evidences/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      throw new Error('Falha ao excluir registro.');
    }
    setEvidences((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSaveSettings = async (payload: {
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
  }) => {
    let updated: AppSettings;
    if (!hasServerBackend) {
      updated = {
        ...settings,
        companyName: payload.companyName || 'CSS',
        appAuthor: payload.appAuthor || DEFAULT_SETTINGS.appAuthor,
        logoUrl: payload.resetLogo ? DEFAULT_LOGO : payload.logoDataUrl || settings.logoUrl,
        defaultProjectName: payload.defaultProjectName,
        defaultActivityType: payload.defaultActivityType,
        defaultActivityName: payload.defaultActivityName,
        defaultActivityResponsible: payload.defaultActivityResponsible,
        defaultInspectionResponsible: payload.defaultInspectionResponsible,
        defaultTowerLocation: payload.defaultTowerLocation,
        autoUpload: payload.autoUpload,
        showCoordinates: payload.showCoordinates,
        updatedAt: new Date().toISOString(),
      };
      saveLocalSettings(updated);
    } else {
      const res = await fetch(`${BASE}api/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw new Error('Falha ao salvar configurações.');
      }
      updated = (await res.json()) as AppSettings;
    }

    setSettings(updated);
    handleMetadataChange({
      ...metadata,
      projectName: updated.defaultProjectName || metadata.projectName,
      activityType: updated.defaultActivityType,
      activityName: updated.defaultActivityName || metadata.activityName,
      activityResponsible: updated.defaultActivityResponsible,
      inspectionResponsible: updated.defaultInspectionResponsible,
      towerLocation: updated.defaultTowerLocation || metadata.towerLocation,
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zones */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4 sm:gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('camera')}
            className="inline-flex items-center gap-2.5 text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 font-display"
          >
            <img
              src={APP_ICON}
              alt="EVIDENCIAL"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-lg object-cover shrink-0"
            />
            <span>EVIDENCIAL</span>
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setActiveTab('camera')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'camera'
                  ? 'text-slate-900 font-semibold border-b-2 border-emerald-700'
                  : 'hover:text-slate-900'
              }`}
            >
              Câmera ao Vivo
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('monitoring')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'monitoring'
                  ? 'text-slate-900 font-semibold border-b-2 border-emerald-700'
                  : 'hover:text-slate-900'
              }`}
            >
              Monitoramento Central
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'settings'
                  ? 'text-slate-900 font-semibold border-b-2 border-emerald-700'
                  : 'hover:text-slate-900'
              }`}
            >
              Logo e Projeto
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab(activeTab === 'camera' ? 'monitoring' : 'camera')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors min-h-[40px]"
            >
              {activeTab === 'camera' ? (
                <>
                  <LayoutGrid className="w-4 h-4" />
                  Ver Central ({evidences.length})
                </>
              ) : (
                <>
                  <Camera className="w-4 h-4" />
                  Abrir Câmera
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 pb-24 md:pb-8">
        {activeTab === 'camera' && (
          <CameraCapture
            settings={settings}
            metadata={metadata}
            onMetadataChange={handleMetadataChange}
            onCaptureUpload={handleCaptureUpload}
            pendingCount={pendingQueue.length}
            onSyncPending={() => void syncPendingUploads()}
          />
        )}

        {activeTab === 'monitoring' && (
          <MonitoringDashboard
            evidences={evidences}
            isLoading={isLoading}
            settings={settings}
            onOpenCamera={() => setActiveTab('camera')}
            onSelectEvidence={(record) => setSelectedEvidence(record)}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsPanel settings={settings} onSaveSettings={handleSaveSettings} />
        )}
      </main>

      <footer className="hidden md:block border-t border-slate-200 bg-white py-3 px-6 text-center text-xs text-slate-500">
        EVIDENCIAL · Registro de Evidências em Tempo Real · {settings.appAuthor}
      </footer>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-3 h-16">
        <button
          type="button"
          onClick={() => setActiveTab('camera')}
          className={`flex flex-col items-center justify-center gap-1 min-h-[44px] ${
            activeTab === 'camera' ? 'text-emerald-700 font-semibold' : 'text-slate-500'
          }`}
        >
          <Camera className="w-5 h-5" />
          <span className="text-[11px]">Câmera</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('monitoring')}
          className={`flex flex-col items-center justify-center gap-1 min-h-[44px] ${
            activeTab === 'monitoring' ? 'text-emerald-700 font-semibold' : 'text-slate-500'
          }`}
        >
          <LayoutGrid className="w-5 h-5" />
          <span className="text-[11px]">Central ({evidences.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className={`flex flex-col items-center justify-center gap-1 min-h-[44px] ${
            activeTab === 'settings' ? 'text-emerald-700 font-semibold' : 'text-slate-500'
          }`}
        >
          <Settings className="w-5 h-5" />
          <span className="text-[11px]">Logo / Projeto</span>
        </button>
      </nav>

      {/* Evidence Detail & Description Editor Modal */}
      {selectedEvidence && (
        <EvidenceModal
          record={selectedEvidence}
          settings={settings}
          onClose={() => setSelectedEvidence(null)}
          onSaveEdit={handleSaveEvidenceEdit}
          onDelete={handleDeleteEvidence}
        />
      )}
    </div>
  );
}
