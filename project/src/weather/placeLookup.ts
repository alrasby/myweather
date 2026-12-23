import type { ReverseHit } from "@/weather/reverse.functions";

type Candidate = { value: NonNullable<ReverseHit>; local: boolean };

function speech(lang: string): string {
  const code = (lang || "en").slice(0, 2).toLowerCase();
  return /^[a-z]{2}$/.test(code) ? code : "en";
}

async function fromNominatim(lat: number, lon: number, lang: string, signal: AbortSignal): Promise<Candidate | null> {
  const url = new URL("https://nominatim.openstreetmap.org/reverse");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("lat", String(lat));
  url.searchParams.set("lon", String(lon));
  url.searchParams.set("zoom", "16");
  url.searchParams.set("accept-language", speech(lang));
  const res = await fetch(url, { headers: { Accept: "application/json" }, signal });
  if (!res.ok) return null;
  const json = (await res.json()) as { address?: Record<string, string | undefined> };
  const address = json.address ?? {};
  const localNames = [address.neighbourhood, address.quarter, address.suburb, address.village,
    address.hamlet, address.isolated_dwelling, address.city_district]
    .map((name) => name?.trim()).filter((name): name is string => Boolean(name));
  const numberedBlock = /^(?:(?:block|sector|مجمع|مربع|بلوك)\s*)?[\p{Nd}\s-]+$/iu;
  const local = localNames.find((name) => !numberedBlock.test(name)) ?? localNames[0];
  const name = local || address.town || address.city || address.municipality || address.county || address.state;
  if (!name?.trim()) return null;
  return {
    local: Boolean(local),
    value: { name, admin: address.county || address.state || address.city || "", country: address.country || "" },
  };
}

async function fromBigData(lat: number, lon: number, lang: string, signal: AbortSignal): Promise<Candidate | null> {
  const url = new URL("https://api.bigdatacloud.net/data/reverse-geocode-client");
  url.searchParams.set("latitude", String(lat));
  url.searchParams.set("longitude", String(lon));
  url.searchParams.set("localityLanguage", speech(lang));
  const res = await fetch(url, { signal });
  if (!res.ok) return null;
  const json = (await res.json()) as {
    city?: string;
    locality?: string;
    principalSubdivision?: string;
    countryName?: string;
  };
  const name = json.locality || json.city || json.principalSubdivision;
  if (!name?.trim()) return null;
  const normalized = name.trim().toLocaleLowerCase();
  return {
    local: Boolean(json.locality) && ![json.city, json.principalSubdivision]
      .some((part) => part?.trim().toLocaleLowerCase() === normalized),
    value: {
      name,
      admin: json.city && json.city !== name ? json.city : json.principalSubdivision || "",
      country: json.countryName || "",
    },
  };
}

const placeNames = new Map<string, { at: number; value: NonNullable<ReverseHit>; local: boolean }>();
const pendingNames = new Map<string, Promise<ReverseHit>>();

/** Keep successful measured-point names through transient outages. */
export async function lookupPlace(lat: number, lon: number, lang = "ar"): Promise<ReverseHit> {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  const key = `${lat.toFixed(3)},${lon.toFixed(3)}|${speech(lang)}`;
  const cached = placeNames.get(key);
  if (cached && Date.now() - cached.at < (cached.local ? 24 * 60 : 5) * 60_000) return cached.value;
  const pending = pendingNames.get(key);
  if (pending) return pending;
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout>;
  const deadline = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), 8000);
  });
  const fallback: Candidate[] = [];
  const candidates = [fromNominatim, fromBigData].map(async (provider) => {
    const result = await provider(lat, lon, lang, controller.signal);
    if (result?.local) return result;
    if (result) fallback.push(result);
    throw new Error("No local place name");
  });
  const work = Promise.race([Promise.any(candidates).catch(() => null), deadline]).then((result) => {
    const chosen = result ?? fallback[0];
    if (chosen) {
      placeNames.set(key, { at: Date.now(), ...chosen });
      if (placeNames.size > 64) placeNames.delete(placeNames.keys().next().value!);
    }
    return chosen?.value ?? null;
  }).finally(() => {
    clearTimeout(timer!);
    controller.abort();
    pendingNames.delete(key);
  });
  pendingNames.set(key, work);
  return work;
}
