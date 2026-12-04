import { useCallback, useEffect, useRef, useState } from 'react';

export interface GeolocationState {
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  locationAddress: string;
  status: 'locating' | 'ready' | 'denied' | 'unavailable';
  errorMessage: string | null;
  refresh: () => void;
}

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatNominatimAddress(data: {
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
}): string | null {
  const addr = data.address;
  if (addr) {
    const parts = [
      addr.road,
      addr.suburb,
      addr.city || addr.town || addr.village || addr.municipality,
      addr.state,
    ].filter(Boolean);
    if (parts.length > 0) return parts.join(' - ');
  }
  return data.display_name ? data.display_name.slice(0, 140) : null;
}

export function useGeolocation(enabled = true): GeolocationState {
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(null);
  const [locationAddress, setLocationAddress] = useState<string>('');
  const [status, setStatus] = useState<GeolocationState['status']>('locating');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const lastGeocodedRef = useRef<{ lat: number; lon: number } | null>(null);

  const resolveAddress = useCallback(async (lat: number, lon: number) => {
    const prev = lastGeocodedRef.current;
    if (prev && haversineMeters(prev.lat, prev.lon, lat, lon) < 40) {
      return;
    }
    lastGeocodedRef.current = { lat, lon };

    // 1. Try local Express backend geocode endpoint first
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}api/geocode?lat=${lat.toFixed(6)}&lon=${lon.toFixed(6)}`);
      const ct = res.headers.get('content-type') || '';
      if (res.ok && ct.includes('application/json')) {
        const data = (await res.json()) as { address?: string | null };
        if (data.address) {
          setLocationAddress(data.address);
          return;
        }
      }
    } catch {
      // Fall through to client-side Nominatim for static GitHub Pages mode
    }

    // 2. Fallback to direct OpenStreetMap Nominatim lookup for static hosting (GitHub Pages)
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(6)}&lon=${lon.toFixed(6)}&accept-language=pt-BR`;
      const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
      if (!res.ok) return;
      const data = await res.json();
      const formatted = formatNominatimAddress(data);
      if (formatted) {
        setLocationAddress(formatted);
      }
    } catch {
      // Keep coordinate-only fallback if offline
    }
  }, []);

  const handleSuccess = useCallback(
    (pos: GeolocationPosition) => {
      const { latitude: lat, longitude: lon, accuracy } = pos.coords;
      setLatitude(lat);
      setLongitude(lon);
      setAccuracyMeters(Number.isFinite(accuracy) ? Math.round(accuracy) : null);
      setStatus('ready');
      setErrorMessage(null);
      void resolveAddress(lat, lon);
    },
    [resolveAddress]
  );

  const handleError = useCallback((err: GeolocationPositionError) => {
    if (err.code === err.PERMISSION_DENIED) {
      setStatus('denied');
      setErrorMessage('Permissão de localização negada. Ative o GPS no navegador.');
    } else {
      setStatus('unavailable');
      setErrorMessage('Sinal de GPS indisponível no momento.');
    }
  }, []);

  const refresh = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setStatus('unavailable');
      setErrorMessage('Geolocalização não suportada neste dispositivo.');
      return;
    }
    setStatus('locating');
    navigator.geolocation.getCurrentPosition(handleSuccess, handleError, {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 0,
    });
  }, [handleError, handleSuccess]);

  useEffect(() => {
    if (!enabled) return;
    if (!('geolocation' in navigator)) {
      setStatus('unavailable');
      setErrorMessage('Geolocalização não suportada neste dispositivo.');
      return;
    }

    const watchId = navigator.geolocation.watchPosition(handleSuccess, handleError, {
      enableHighAccuracy: true,
      timeout: 12000,
      maximumAge: 5000,
    });

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [enabled, handleError, handleSuccess]);

  return {
    latitude,
    longitude,
    accuracyMeters,
    locationAddress,
    status,
    errorMessage,
    refresh,
  };
}
