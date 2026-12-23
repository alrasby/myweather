import type { ReverseHit } from "@/weather/reverse.functions";

type Candidate = { value: NonNullable<ReverseHit>; local: boolean };

function speech(lang: string): string {
  const code = (lang || "en").slice(0, 2).toLowerCase();
  return /^[a-z]{2}$/.test(code) ? code : "en";
}

async function addressFetch(url: URL, signal: AbortSignal): Promise<Response> {
  const headers = { Accept: "application/json" };
  const capacitor = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (capacitor?.isNativePlatform?.()) {
    const { boundedNativeFetch } = await import("./net");
    try {
      return await boundedNativeFetch(url.href, signal, 6_500, {
        ...headers, "User-Agent": "MyWeather/1.0 (https://nabdhserv.net)",
      });
    } catch (error) {
      if (signal.aborted) throw error;
    }
  }
  return fetch(url, { headers, signal });
}

async function fromNominatim(lat: number, lon: number, lang: string, signal: AbortSignal): Promise<Candidate | null> {
  const url = new URL("https://nominatim.openstreetmap.org/reverse");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("lat", String(lat));
  url.searchParams.set("lon", String(lon));
  url.searchParams.set("zoom", "16");
  url.searchParams.set("accept-language", speech(lang));
  const res = await addressFetch(url, signal);
  if (!res.ok) return null;
  const json = (await res.json()) as { address?: Record<string, string | undefined> };
  const address = json.address ?? {};
  const localNames = [address.neighbourhood, address.quarter, address.suburb, address.village,
    address.hamlet, address.isolated_dwelling, address.city_district]
    .map((name) => name?.trim()).filter((name): name is string => Boolean(name));
  const numberedBlock = /^(?:(?:block|sector|(?:ال)?مجمع|(?:ال)?مربع|بلوك)\s*)?[\p{Nd}\s-]+$/iu;
  const local = localNames.find((name) => !numberedBlock.test(name)) ?? localNames[0];
  const name = local || address.town || address.city || address.municipality || address.county || address.state;
  if (!name?.trim()) return null;
  return {
    local: Boolean(local),
    value: {
      name,
      admin: [address.city, address.town, address.municipality, address.county, address.state]
        .find((part) => part?.trim() && part.trim() !== name.trim()) || "",
      country: address.country || "",
    },
  };
}

async function fromBigData(lat: number, lon: number, lang: string, signal: AbortSignal): Promise<Candidate | null> {
  const url = new URL("https://api.bigdatacloud.net/data/reverse-geocode-client");
  url.searchParams.set("latitude", String(lat));
  url.searchParams.set("longitude", String(lon));
  url.searchParams.set("localityLanguage", speech(lang));
  const res = await addressFetch(url, signal);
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
  const key = `${lat.toFixed(4)},${lon.toFixed(4)}|${speech(lang)}`;
  const cached = placeNames.get(key);
  if (cached && Date.now() - cached.at < (cached.local ? 24 * 60 : 5) * 60_000) return cached.value;
  const pending = pendingNames.get(key);
  if (pending) return pending;
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout>;
  const deadline = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), 8000);
  });
  const available: Array<Candidate | null> = [null, null];
  const [primary, secondary] = [fromNominatim, fromBigData].map(async (provider, index) => {
    const result = await provider(lat, lon, lang, controller.signal).catch(() => null);
    available[index] = result;
    return result;
  });
  const preferred = primary.then((result) => result?.local ? result : secondary);
  const work = Promise.race([preferred, deadline]).then(() => {
    const chosen = available.find((result) => result?.local) ?? available.find(Boolean);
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
