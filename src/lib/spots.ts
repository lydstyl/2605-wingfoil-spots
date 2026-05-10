"use server";

import { db } from "@/db";
import { spots } from "@/db/schema";
import { eq } from "drizzle-orm";
import { fetchWindForecast, type SpotWindForecast } from "./open-meteo";
import { fetchPioupiouRealtime, type PioupiouRealtimeWind } from "./pioupiou";
import { fetchTideData, type TideData } from "./tides";

export async function getAllSpots() {
  return db.select().from(spots).orderBy(spots.name);
}

export async function getSpotWind(
  spotId: number
): Promise<{ spot: typeof spots.$inferSelect; wind: SpotWindForecast } | null> {
  const results = await db
    .select()
    .from(spots)
    .where(eq(spots.id, spotId))
    .limit(1);

  if (results.length === 0) return null;

  const spot = results[0];
  const wind = await fetchWindForecast(spot.latitude, spot.longitude);
  return { spot, wind };
}

export async function getAllSpotsWind(): Promise<
  { spot: typeof spots.$inferSelect; wind: SpotWindForecast }[]
> {
  const allSpots = await db.select().from(spots).orderBy(spots.name);

  const results = await Promise.all(
    allSpots.map(async (spot) => {
      const wind = await fetchWindForecast(spot.latitude, spot.longitude);
      return { spot, wind };
    })
  );

  return results;
}

/** Récupère le vent temps réel pour les spots ayant une balise Windbird */
export async function getRealtimeWindMap(): Promise<
  Map<number, PioupiouRealtimeWind>
> {
  const allSpots = await db.select().from(spots);
  const withWindbird = allSpots.filter((s) => s.windbirdId != null);

  if (withWindbird.length === 0) return new Map();

  const results = await Promise.all(
    withWindbird.map(async (spot) => {
      const data = await fetchPioupiouRealtime(spot.windbirdId!);
      return { spotId: spot.id, data };
    })
  );

  const map = new Map<number, PioupiouRealtimeWind>();
  for (const { spotId, data } of results) {
    if (data) map.set(spotId, data);
  }
  return map;
}

/** Récupère les marées pour les spots côtiers */
export async function getTideDataMap(): Promise<
  Map<number, TideData>
> {
  const allSpots = await db.select().from(spots);
  const coastal = allSpots.filter((s) => s.isCoastal === "true");

  if (coastal.length === 0) return new Map();

  const results = await Promise.all(
    coastal.map(async (spot) => {
      const data = await fetchTideData(spot.slug);
      return { spotId: spot.id, data };
    })
  );

  const map = new Map<number, TideData>();
  for (const { spotId, data } of results) {
    if (data) map.set(spotId, data);
  }
  return map;
}
