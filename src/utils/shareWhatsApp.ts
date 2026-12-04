import { formatPtBrDateTime } from './watermark';

export interface ShareEvidencePayload {
  imageUrl: string;
  projectName: string;
  activityType: 'inspecao' | 'treinamento';
  activityName: string;
  activityResponsible: string;
  inspectionResponsible: string;
  towerLocation: string;
  notes?: string;
  capturedAt: string;
  latitude: number | null;
  longitude: number | null;
  locationAddress?: string;
}

export function buildWhatsAppSummary(item: ShareEvidencePayload): string {
  const dt = new Date(item.capturedAt);
  const { dateStr, timeStr } = formatPtBrDateTime(Number.isNaN(dt.getTime()) ? new Date() : dt);
  const tipo = item.activityType === 'treinamento' ? 'Treinamento' : 'Inspeção';

  const lines = [
    `*Registro de Campo — ${item.projectName || 'Projeto'}*`,
    `• *Tipo:* ${tipo}`,
    `• *Atividade:* ${item.activityName || 'Não informada'}`,
    `• *Local / Torre:* ${item.towerLocation || 'Não informado'}`,
    `• *Resp. Atividade:* ${item.activityResponsible || 'Não informado'}`,
    `• *Resp. Inspeção:* ${item.inspectionResponsible || 'Não informado'}`,
    `• *Data/Hora:* ${dateStr} às ${timeStr}`,
  ];

  if (item.latitude !== null && item.longitude !== null) {
    lines.push(`• *GPS:* ${item.latitude.toFixed(6)}, ${item.longitude.toFixed(6)}`);
    lines.push(`• *Mapa:* https://maps.google.com/?q=${item.latitude.toFixed(6)},${item.longitude.toFixed(6)}`);
  }
  if (item.locationAddress?.trim()) {
    lines.push(`• *Localização:* ${item.locationAddress.trim()}`);
  }
  if (item.notes?.trim()) {
    lines.push(`• *Obs.:* ${item.notes.trim()}`);
  }

  return lines.join('\n');
}

export async function shareEvidenceToWhatsApp(
  item: ShareEvidencePayload
): Promise<'shared-native' | 'opened-wa-link' | 'cancelled'> {
  const text = buildWhatsAppSummary(item);
  const safeTower = (item.towerLocation || 'campo').replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `evidencia_torre_${safeTower}.jpg`;

  // 1. Try native file sharing (works on Android Chrome & iOS Safari directly to WhatsApp with photo attached)
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      const response = await fetch(item.imageUrl);
      const blob = await response.blob();
      const file = new File([blob], filename, { type: 'image/jpeg' });

      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `${item.projectName} — Torre ${item.towerLocation}`,
          text,
        });
        return 'shared-native';
      }
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return 'cancelled';
    }
    // Fall through to WhatsApp link + download fallback
  }

  // 2. Fallback for desktop/iframe: download watermarked JPEG & open wa.me link via anchor click
  const dlLink = document.createElement('a');
  dlLink.href = item.imageUrl;
  dlLink.download = filename;
  document.body.appendChild(dlLink);
  dlLink.click();
  document.body.removeChild(dlLink);

  const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
  const waLink = document.createElement('a');
  waLink.href = waUrl;
  waLink.target = '_blank';
  waLink.rel = 'noopener noreferrer';
  document.body.appendChild(waLink);
  waLink.click();
  document.body.removeChild(waLink);

  return 'opened-wa-link';
}
