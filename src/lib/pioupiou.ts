/**
 * API Pioupiou / OpenWindMap — vent temps réel des balises Windbird.
 * Les vitesses sont en km/h dans l'API, on convertit en m/s pour homogénéité
 * avec les données Open-Meteo déjà utilisées dans l'app.
 *
 * Doc: https://developers.pioupiou.fr/api/live/
 */

export interface PioupiouRealtimeWind {
  /** Timestamp ISO de la dernière mesure */
  date: string;
  /** Direction du vent en degrés (0-360) */
  heading: number;
  /** Vitesse moyenne en m/s */
  speedAvg: number;
  /** Vitesse max en m/s */
  speedMax: number;
  /** Vitesse min en m/s */
  speedMin: number;
  /** Nom de la station */
  stationName: string;
  /** État de la balise ("on" = active) */
  state: string;
  /** URL de la page publique */
  pageUrl: string;
}

const PIOUPIOU_API = "https://api.pioupiou.fr/v1/live-with-meta";

const KMH_TO_MS = 1 / 3.6;

/**
 * Récupère le vent temps réel d'une balise Windbird/Pioupiou.
 * Retourne null si la balise est hors ligne ou injoignable.
 */
export async function fetchPioupiouRealtime(
  windbirdId: number
): Promise<PioupiouRealtimeWind | null> {
  try {
    const url = `${PIOUPIOU_API}/${windbirdId}`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(8000),
    } as RequestInit);

    if (!res.ok) return null;

    const json = await res.json();
    const d = json.data;
    if (!d || d.status?.state !== "on") return null;

    const m = d.measurements;
    if (!m) return null;

    return {
      date: m.date,
      heading: m.wind_heading ?? 0,
      speedAvg: Math.round((m.wind_speed_avg ?? 0) * KMH_TO_MS * 10) / 10,
      speedMax: Math.round((m.wind_speed_max ?? 0) * KMH_TO_MS * 10) / 10,
      speedMin: Math.round((m.wind_speed_min ?? 0) * KMH_TO_MS * 10) / 10,
      stationName: d.meta?.name ?? `Windbird #${windbirdId}`,
      state: d.status.state,
      pageUrl: `https://www.openwindmap.org/windbird-${windbirdId}`,
    };
  } catch {
    return null;
  }
}
