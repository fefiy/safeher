import Geolocation from 'react-native-geolocation-service';
import type { GeoPoint } from '../api/contract';
import { ensureForegroundLocation } from '../sos/permissions';

/** Current position, or null when location is off or not allowed. Never throws. */
export async function getCurrentLocation(timeoutMs = 10000): Promise<GeoPoint | null> {
  if (!(await ensureForegroundLocation())) {
    return null;
  }
  return new Promise((resolve) => {
    Geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60000 },
    );
  });
}
