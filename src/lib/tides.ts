/**
 * Module marées — récupère les données de marée depuis tide-forecast.com.
 * Seuls les spots côtiers ont des marées significatives.
 */

export interface TideEvent {
  type: "High" | "Low";
  time: string; // format "HH:MM" (24h)
  heightM: number;
}

export interface TideData {
  events: TideEvent[];
  maxHeight: number;
  minHeight: number;
  next: TideEvent | null;
  nextHigh: TideEvent | null;
  nextLow: TideEvent | null;
  direction: "rising" | "falling" | null;
  springTide: string | null;
}

const TIDE_STATIONS: Record<string, string> = {
  "leffrinckoucke": "Leffrinckoucke",
  "wimereux": "Wimereux",
  "zeebrugge": "Zeebrugge-Belgium",
};

// Wissant n'a pas de page dédiée — on utilise Wimereux comme référence
function getStationSlug(spotSlug: string): string | null {
  if (spotSlug === "wissant") return "Wimereux";
  return TIDE_STATIONS[spotSlug] ?? null;
}

function parseTime12h(time: string, ampm: string): string {
  const [h, m] = time.split(":").map(Number);
  let h24 = h;
  if (ampm === "PM" && h !== 12) h24 = h + 12;
  if (ampm === "AM" && h === 12) h24 = 0;
  return `${String(h24).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function toMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

export async function fetchTideData(spotSlug: string): Promise<TideData | null> {
  const stationSlug = getStationSlug(spotSlug);
  if (!stationSlug) return null;

  try {
    const url = `https://www.tide-forecast.com/locations/${stationSlug}/tides/latest`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(10000),
      headers: { "User-Agent": "Mozilla/5.0" },
    });
    if (!res.ok) return null;

    const html = await res.text();

    // Extraire les marées du tableau HTML
    const regex =
      /<tr><td>(Low|High) Tide<\/td><td><b>\s*(\d{1,2}:\d{2})\s*(AM|PM)<\/b>.*?<b class="js-two-units-length-value__primary">([\d.]+) m<\/b>/g;
    const allMatches: TideEvent[] = [];
    let match;
    while ((match = regex.exec(html)) !== null) {
      allMatches.push({
        type: match[1] as "High" | "Low",
        time: parseTime12h(match[2], match[3]),
        heightM: parseFloat(match[4]),
      });
    }

    if (allMatches.length === 0) return null;

    // Les 4 premières marées sont aujourd'hui (2 hautes + 2 basses),
    // les suivantes sont les jours suivants
    const todayEvents = allMatches.slice(0, 4);

    const maxHeight = Math.max(...todayEvents.map((e) => e.heightM));
    const minHeight = Math.min(...todayEvents.map((e) => e.heightM));

    // Déterminer la prochaine marée
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();

    const upcoming = todayEvents.filter((e) => toMinutes(e.time) > nowMin);
    const next = upcoming.length > 0 ? upcoming[0] : todayEvents[0];

    const nextHigh = todayEvents.find((e) => e.type === "High" && toMinutes(e.time) > nowMin)
      ?? todayEvents.find((e) => e.type === "High") ?? null;

    const nextLow = todayEvents.find((e) => e.type === "Low" && toMinutes(e.time) > nowMin)
      ?? todayEvents.find((e) => e.type === "Low") ?? null;

    // Direction : si la prochaine marée est haute → montante, sinon descendante
    let direction: "rising" | "falling" | null = null;
    if (next) {
      direction = next.type === "High" ? "rising" : "falling";
    }

    // Vive-eau
    const springMatch = html.match(
      /Next high Spring Tide.*?(\d+ [A-Za-z]+).*?height: ([\d.]+)m/
    );
    const springTide = springMatch
      ? `Prochaine vive-eau : ${springMatch[1]} (${springMatch[2]}m)`
      : null;

    return {
      events: todayEvents,
      maxHeight,
      minHeight,
      next,
      nextHigh,
      nextLow,
      direction,
      springTide,
    };
  } catch {
    return null;
  }
}
