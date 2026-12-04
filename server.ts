import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const DATA_DIR = path.resolve(__dirname, 'data');
const UPLOADS_DIR = path.resolve(__dirname, 'uploads');
const EVIDENCES_FILE = path.join(DATA_DIR, 'evidences.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');

const DEFAULT_LOGO_URL = '/assets/aistudio/WhatsApp_Image_2026-06-16_at_09.52.48_39174cbc.jpeg';

interface AppSettings {
  companyName: string;
  appAuthor: string;
  logoUrl: string;
  defaultProjectName: string;
  defaultActivityType: 'inspecao' | 'treinamento';
  defaultActivityName: string;
  defaultActivityResponsible: string;
  defaultInspectionResponsible: string;
  defaultTowerLocation: string;
  autoUpload: boolean;
  showCoordinates: boolean;
  updatedAt: string;
}

interface EvidenceRecord {
  id: string;
  imageUrl: string;
  rawImageUrl?: string;
  projectName: string;
  activityType: 'inspecao' | 'treinamento';
  activityName: string;
  activityResponsible: string;
  inspectionResponsible: string;
  towerLocation: string;
  notes: string;
  capturedAt: string;
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  locationAddress: string;
  deviceLabel: string;
  createdAt: string;
  updatedAt: string;
}

function ensureStorage(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
  if (!fs.existsSync(EVIDENCES_FILE)) {
    fs.writeFileSync(EVIDENCES_FILE, '[]', 'utf8');
  }
  if (!fs.existsSync(SETTINGS_FILE)) {
    const initialSettings: AppSettings = {
      companyName: 'CSS',
      appAuthor: 'Wilker Santos · SESMT Segurança do Trabalho',
      logoUrl: DEFAULT_LOGO_URL,
      defaultProjectName: 'LT 500kV — Inspeção de Campo',
      defaultActivityType: 'inspecao',
      defaultActivityName: 'Inspeção de Segurança e Montagem',
      defaultActivityResponsible: '',
      defaultInspectionResponsible: '',
      defaultTowerLocation: '97/1',
      autoUpload: true,
      showCoordinates: false,
      updatedAt: new Date().toISOString(),
    };
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(initialSettings, null, 2), 'utf8');
  }
}

function readSettings(): AppSettings {
  ensureStorage();
  try {
    const raw = fs.readFileSync(SETTINGS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      companyName: typeof parsed.companyName === 'string' && parsed.companyName.trim() ? parsed.companyName : 'CSS',
      appAuthor:
        typeof parsed.appAuthor === 'string' && parsed.appAuthor.trim()
          ? parsed.appAuthor
          : 'Wilker Santos · SESMT Segurança do Trabalho',
      logoUrl: typeof parsed.logoUrl === 'string' && parsed.logoUrl.trim() ? parsed.logoUrl : DEFAULT_LOGO_URL,
      defaultProjectName: typeof parsed.defaultProjectName === 'string' ? parsed.defaultProjectName : '',
      defaultActivityType: parsed.defaultActivityType === 'treinamento' ? 'treinamento' : 'inspecao',
      defaultActivityName: typeof parsed.defaultActivityName === 'string' ? parsed.defaultActivityName : '',
      defaultActivityResponsible: typeof parsed.defaultActivityResponsible === 'string' ? parsed.defaultActivityResponsible : '',
      defaultInspectionResponsible: typeof parsed.defaultInspectionResponsible === 'string' ? parsed.defaultInspectionResponsible : '',
      defaultTowerLocation: typeof parsed.defaultTowerLocation === 'string' ? parsed.defaultTowerLocation : '',
      autoUpload: typeof parsed.autoUpload === 'boolean' ? parsed.autoUpload : true,
      showCoordinates: typeof parsed.showCoordinates === 'boolean' ? parsed.showCoordinates : false,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return {
      companyName: 'CSS',
      appAuthor: 'Wilker Santos · SESMT Segurança do Trabalho',
      logoUrl: DEFAULT_LOGO_URL,
      defaultProjectName: 'LT 500kV — Inspeção de Campo',
      defaultActivityType: 'inspecao',
      defaultActivityName: 'Inspeção de Segurança e Montagem',
      defaultActivityResponsible: '',
      defaultInspectionResponsible: '',
      defaultTowerLocation: '97/1',
      autoUpload: true,
      showCoordinates: false,
      updatedAt: new Date().toISOString(),
    };
  }
}

function writeSettings(next: AppSettings): void {
  ensureStorage();
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(next, null, 2), 'utf8');
}

function readEvidences(): EvidenceRecord[] {
  ensureStorage();
  try {
    const raw = fs.readFileSync(EVIDENCES_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as EvidenceRecord[]) : [];
  } catch {
    return [];
  }
}

function writeEvidences(items: EvidenceRecord[]): void {
  ensureStorage();
  fs.writeFileSync(EVIDENCES_FILE, JSON.stringify(items, null, 2), 'utf8');
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function sanitizeId(value: unknown): string {
  if (typeof value === 'string' && /^[a-zA-Z0-9_-]{4,64}$/.test(value)) {
    return value;
  }
  return `ev_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
}

function saveBase64Image(dataUrl: string, filePrefix: string, maxBytes: number): string {
  const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) {
    throw new Error('Formato de imagem inválido. Utilize JPEG, PNG ou WEBP.');
  }
  const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > maxBytes) {
    throw new Error('Tamanho da imagem excede o limite permitido.');
  }
  const safeName = `${filePrefix}.${ext}`;
  const targetPath = path.resolve(UPLOADS_DIR, safeName);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error('Caminho de arquivo inválido.');
  }
  fs.writeFileSync(targetPath, buffer);
  return `/api/uploads/${safeName}`;
}

function removeUploadedFile(imageUrl: string | undefined): void {
  if (!imageUrl || !imageUrl.startsWith('/api/uploads/')) return;
  const filename = imageUrl.slice('/api/uploads/'.length);
  if (!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(filename)) return;
  const targetPath = path.resolve(UPLOADS_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) return;
  if (fs.existsSync(targetPath)) {
    try {
      fs.unlinkSync(targetPath);
    } catch {
      // ignore cleanup failure
    }
  }
}

// SSE Client Registry
const sseClients = new Set<Response>();

function broadcastEvent(eventName: string, payload: unknown): void {
  const message = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(message);
    } catch {
      sseClients.delete(client);
    }
  }
}

async function startServer(): Promise<void> {
  ensureStorage();
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  // Real-time Server-Sent Events stream
  app.get('/api/events', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    sseClients.add(res);
    res.write(`event: connected\ndata: ${JSON.stringify({ connectedAt: new Date().toISOString(), clients: sseClients.size })}\n\n`);

    const heartbeat = setInterval(() => {
      try {
        res.write(': heartbeat\n\n');
      } catch {
        clearInterval(heartbeat);
        sseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    });
  });

  // Safe uploaded asset serving
  app.get('/api/uploads/:filename', (req: Request, res: Response) => {
    const filename = String(req.params.filename || '');
    if (!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(filename)) {
      res.status(400).json({ error: 'Nome de arquivo inválido.' });
      return;
    }
    const resolved = path.resolve(UPLOADS_DIR, filename);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Arquivo não encontrado.' });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(resolved);
  });

  // Reverse geocoding proxy (strict numeric lat/lon validation, fixed upstream host)
  app.get('/api/geocode', async (req: Request, res: Response) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      res.status(400).json({ error: 'Coordenadas inválidas.' });
      return;
    }
    try {
      const url = new URL('https://nominatim.openstreetmap.org/reverse');
      url.searchParams.set('format', 'jsonv2');
      url.searchParams.set('lat', lat.toFixed(6));
      url.searchParams.set('lon', lon.toFixed(6));
      url.searchParams.set('accept-language', 'pt-BR');

      const upstream = await fetch(url.toString(), {
        headers: {
          'User-Agent': 'CSS-Campo-Inspecoes/1.0',
        },
        signal: AbortSignal.timeout(3500),
      });
      if (!upstream.ok) {
        res.json({ address: null });
        return;
      }
      const data = (await upstream.json()) as {
        address?: {
          road?: string;
          suburb?: string;
          city?: string;
          town?: string;
          village?: string;
          municipality?: string;
          state?: string;
        };
        display_name?: string;
      };
      const addr = data.address;
      if (addr) {
        const parts = [
          addr.road,
          addr.suburb,
          addr.city || addr.town || addr.village || addr.municipality,
          addr.state,
        ].filter(Boolean);
        if (parts.length > 0) {
          res.json({ address: parts.join(' - ') });
          return;
        }
      }
      res.json({ address: data.display_name ? data.display_name.slice(0, 140) : null });
    } catch {
      res.json({ address: null });
    }
  });

  // Get & update settings (including editable company logo)
  app.get('/api/settings', (_req: Request, res: Response) => {
    res.json(readSettings());
  });

  app.put('/api/settings', (req: Request, res: Response) => {
    const current = readSettings();
    const body = (req.body || {}) as Record<string, unknown>;

    let nextLogoUrl = current.logoUrl;
    if (body.resetLogo === true) {
      if (current.logoUrl !== DEFAULT_LOGO_URL) {
        removeUploadedFile(current.logoUrl);
      }
      nextLogoUrl = DEFAULT_LOGO_URL;
    } else if (typeof body.logoDataUrl === 'string' && body.logoDataUrl.startsWith('data:image/')) {
      try {
        const savedPath = saveBase64Image(
          body.logoDataUrl,
          `logo_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          3 * 1024 * 1024
        );
        if (current.logoUrl !== DEFAULT_LOGO_URL) {
          removeUploadedFile(current.logoUrl);
        }
        nextLogoUrl = savedPath;
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Logo inválida.' });
        return;
      }
    }

    const updated: AppSettings = {
      companyName: sanitizeText(body.companyName ?? current.companyName, 80) || 'CSS',
      appAuthor: sanitizeText(body.appAuthor ?? current.appAuthor, 120) || 'Wilker Santos · SESMT Segurança do Trabalho',
      logoUrl: nextLogoUrl,
      defaultProjectName: sanitizeText(body.defaultProjectName ?? current.defaultProjectName, 140),
      defaultActivityType:
        body.defaultActivityType === 'treinamento'
          ? 'treinamento'
          : body.defaultActivityType === 'inspecao'
            ? 'inspecao'
            : current.defaultActivityType,
      defaultActivityName: sanitizeText(body.defaultActivityName ?? current.defaultActivityName, 160),
      defaultActivityResponsible: sanitizeText(
        body.defaultActivityResponsible ?? current.defaultActivityResponsible,
        120
      ),
      defaultInspectionResponsible: sanitizeText(
        body.defaultInspectionResponsible ?? current.defaultInspectionResponsible,
        120
      ),
      defaultTowerLocation: sanitizeText(body.defaultTowerLocation ?? current.defaultTowerLocation, 80),
      autoUpload: typeof body.autoUpload === 'boolean' ? body.autoUpload : current.autoUpload,
      showCoordinates: typeof body.showCoordinates === 'boolean' ? body.showCoordinates : current.showCoordinates,
      updatedAt: new Date().toISOString(),
    };

    writeSettings(updated);
    broadcastEvent('settings:updated', updated);
    res.json(updated);
  });

  // List evidences
  app.get('/api/evidences', (_req: Request, res: Response) => {
    const list = readEvidences().sort(
      (a, b) => new Date(b.capturedAt).getTime() - new Date(a.capturedAt).getTime()
    );
    res.json(list);
  });

  // Create evidence (automatic cloud upload from camera)
  app.post('/api/evidences', (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const id = sanitizeId(body.id);

    const existingList = readEvidences();
    const existingItem = existingList.find((item) => item.id === id);
    if (existingItem) {
      res.status(200).json(existingItem);
      return;
    }

    if (typeof body.imageDataUrl !== 'string') {
      res.status(400).json({ error: 'Imagem obrigatória.' });
      return;
    }

    let imageUrl: string;
    let rawImageUrl: string | undefined;
    try {
      imageUrl = saveBase64Image(body.imageDataUrl, id, 10 * 1024 * 1024);
      if (typeof body.rawImageDataUrl === 'string' && body.rawImageDataUrl.startsWith('data:image/')) {
        rawImageUrl = saveBase64Image(body.rawImageDataUrl, `${id}_raw`, 10 * 1024 * 1024);
      }
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao processar imagem.' });
      return;
    }

    const now = new Date().toISOString();
    const latitude = typeof body.latitude === 'number' && Number.isFinite(body.latitude) ? body.latitude : null;
    const longitude = typeof body.longitude === 'number' && Number.isFinite(body.longitude) ? body.longitude : null;
    const accuracyMeters =
      typeof body.accuracyMeters === 'number' && Number.isFinite(body.accuracyMeters) ? body.accuracyMeters : null;

    const record: EvidenceRecord = {
      id,
      imageUrl,
      rawImageUrl,
      projectName: sanitizeText(body.projectName, 140) || 'Projeto não informado',
      activityType: body.activityType === 'treinamento' ? 'treinamento' : 'inspecao',
      activityName: sanitizeText(body.activityName, 160) || 'Registro de Campo',
      activityResponsible: sanitizeText(body.activityResponsible, 120) || 'Não informado',
      inspectionResponsible: sanitizeText(body.inspectionResponsible, 120) || 'Não informado',
      towerLocation: sanitizeText(body.towerLocation, 80) || 'Não informado',
      notes: sanitizeText(body.notes, 500),
      capturedAt: sanitizeText(body.capturedAt, 40) || now,
      latitude,
      longitude,
      accuracyMeters,
      locationAddress: sanitizeText(body.locationAddress, 200),
      deviceLabel: sanitizeText(body.deviceLabel, 80) || 'Dispositivo Móvel',
      createdAt: now,
      updatedAt: now,
    };

    const nextList = [record, ...existingList];
    writeEvidences(nextList);
    broadcastEvent('evidence:created', record);
    res.status(201).json(record);
  });

  // Update any description / metadata (and optionally re-watermarked image)
  app.patch('/api/evidences/:id', (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    if (!/^[a-zA-Z0-9_-]{4,64}$/.test(id)) {
      res.status(400).json({ error: 'ID inválido.' });
      return;
    }

    const list = readEvidences();
    const index = list.findIndex((item) => item.id === id);
    if (index === -1) {
      res.status(404).json({ error: 'Evidência não encontrada.' });
      return;
    }

    const current = list[index];
    const body = (req.body || {}) as Record<string, unknown>;

    let nextImageUrl = current.imageUrl;
    if (typeof body.imageDataUrl === 'string' && body.imageDataUrl.startsWith('data:image/')) {
      try {
        const versionedId = `${id}_v${Date.now()}`;
        nextImageUrl = saveBase64Image(body.imageDataUrl, versionedId, 10 * 1024 * 1024);
        removeUploadedFile(current.imageUrl);
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao atualizar imagem.' });
        return;
      }
    }

    const updated: EvidenceRecord = {
      ...current,
      imageUrl: nextImageUrl,
      projectName:
        body.projectName !== undefined
          ? sanitizeText(body.projectName, 140) || current.projectName
          : current.projectName,
      activityType:
        body.activityType === 'treinamento'
          ? 'treinamento'
          : body.activityType === 'inspecao'
            ? 'inspecao'
            : current.activityType,
      activityName:
        body.activityName !== undefined
          ? sanitizeText(body.activityName, 160) || current.activityName
          : current.activityName,
      activityResponsible:
        body.activityResponsible !== undefined
          ? sanitizeText(body.activityResponsible, 120) || 'Não informado'
          : current.activityResponsible,
      inspectionResponsible:
        body.inspectionResponsible !== undefined
          ? sanitizeText(body.inspectionResponsible, 120) || 'Não informado'
          : current.inspectionResponsible,
      towerLocation:
        body.towerLocation !== undefined
          ? sanitizeText(body.towerLocation, 80) || 'Não informado'
          : current.towerLocation,
      notes: body.notes !== undefined ? sanitizeText(body.notes, 500) : current.notes,
      locationAddress:
        body.locationAddress !== undefined
          ? sanitizeText(body.locationAddress, 200)
          : current.locationAddress,
      updatedAt: new Date().toISOString(),
    };

    list[index] = updated;
    writeEvidences(list);
    broadcastEvent('evidence:updated', updated);
    res.json(updated);
  });

  // Delete evidence
  app.delete('/api/evidences/:id', (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    if (!/^[a-zA-Z0-9_-]{4,64}$/.test(id)) {
      res.status(400).json({ error: 'ID inválido.' });
      return;
    }

    const list = readEvidences();
    const target = list.find((item) => item.id === id);
    if (!target) {
      res.status(404).json({ error: 'Evidência não encontrada.' });
      return;
    }

    removeUploadedFile(target.imageUrl);
    removeUploadedFile(target.rawImageUrl);

    const nextList = list.filter((item) => item.id !== id);
    writeEvidences(nextList);
    broadcastEvent('evidence:deleted', { id });
    res.json({ ok: true, id });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CSS Campo Central Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
