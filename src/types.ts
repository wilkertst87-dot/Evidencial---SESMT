export type ActivityType = 'inspecao' | 'treinamento';

export interface AppSettings {
  companyName: string;
  appAuthor: string;
  logoUrl: string;
  defaultProjectName: string;
  defaultActivityType: ActivityType;
  defaultActivityName: string;
  defaultActivityResponsible: string;
  defaultInspectionResponsible: string;
  defaultTowerLocation: string;
  autoUpload: boolean;
  showCoordinates: boolean;
  updatedAt: string;
}

export interface EvidenceRecord {
  id: string;
  imageUrl: string;
  rawImageUrl?: string;
  projectName: string;
  activityType: ActivityType;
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

export interface CaptureMetadata {
  projectName: string;
  activityType: ActivityType;
  activityName: string;
  activityResponsible: string;
  inspectionResponsible: string;
  towerLocation: string;
  notes: string;
}

export interface PendingUploadItem {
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
  queuedAt: string;
}
