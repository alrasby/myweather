import test from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import { lookupPlace } from "./placeLookup.ts";

const response = (name: string) => new Response(JSON.stringify({ address: { city: name, country: "Oman" } }));

test("a name arriving after the old 2.8-second deadline is retained", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  t.mock.method(globalThis, "fetch", () => new Promise<Response>((resolve) => setTimeout(() => resolve(response("قريات")), 3100)));
  const pending = lookupPlace(23.192, 58.877);
  t.mock.timers.tick(3100);
  assert.equal((await pending)?.name, "قريات");
});

test("an unresponsive provider cannot discard the other provider's successful name", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  t.mock.method(globalThis, "fetch", (url: URL) => url.hostname.includes("nominatim")
    ? new Promise<Response>(() => {})
    : Promise.resolve(new Response(JSON.stringify({ locality: "الخوض", countryName: "Oman" }))));
  const pending = lookupPlace(23.6, 58.1);
  await setImmediate();
  // The secondary result remains available if the primary times out.
  t.mock.timers.tick(8000);
  assert.equal((await pending)?.name, "الخوض");
});

test("same-point concurrent lookups share requests and successful names survive network loss", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => response("مسقط"));
  const [a, b] = await Promise.all([lookupPlace(23.588, 58.383), lookupPlace(23.588, 58.383)]);
  assert.equal(a?.name, "مسقط");
  assert.equal(b?.name, "مسقط");
  assert.equal(fetch.mock.callCount(), 2);
  fetch.mock.mockImplementation(async () => { throw Error("offline"); });
  assert.equal((await lookupPlace(23.588, 58.383))?.name, "مسقط");
  assert.equal(fetch.mock.callCount(), 2);
});

test("failed lookups can recover and invalid coordinates never start network work", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => { throw Error("offline"); });
  assert.equal(await lookupPlace(23.2, 58.9), null);
  fetch.mock.mockImplementation(async () => response("Recovered"));
  assert.equal((await lookupPlace(23.2, 58.9))?.name, "Recovered");
  const count = fetch.mock.callCount();
  assert.equal(await lookupPlace(Number.NaN, 58), null);
  assert.equal(fetch.mock.callCount(), count);
});

test("a fast city-level response cannot outrank a later village name", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  t.mock.method(globalThis, "fetch", (url: URL) => {
    if (url.hostname.includes("nominatim")) {
      assert.equal(url.searchParams.get("zoom"), "16");
      return new Promise<Response>((resolve) => setTimeout(() => resolve(new Response(JSON.stringify({
        address: { village: "الخوض", county: "ولاية السيب", country: "عُمان" },
      }))), 150));
    }
    return Promise.resolve(new Response(JSON.stringify({ locality: "السيب", city: "السيب", principalSubdivision: "مسقط" })));
  });
  const pending = lookupPlace(23.604, 58.129);
  await setImmediate();
  t.mock.timers.tick(150);
  assert.equal((await pending)?.name, "الخوض");
});

test("a named suburb in Al Seeb outranks a numbered neighborhood block", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: URL) => url.hostname.includes("nominatim")
    ? new Response(JSON.stringify({ address: {
        neighbourhood: "المجمع 380", suburb: "المعبيلة الجنوبية", city: "ولاية السيب", country: "عمان",
      } }))
    : new Response(JSON.stringify({ locality: "ولاية السيب", city: "ولاية السيب" })));
  assert.equal((await lookupPlace(23.605, 58.129))?.name, "المعبيلة الجنوبية");
});

test("the local OSM label and its wilayat outrank a competing generic locality", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: URL) => url.hostname.includes("nominatim")
    ? new Response(JSON.stringify({ address: {
        suburb: "حي العرفان", city: "ولاية السيب", state: "محافظة مسقط", country: "عمان",
      } }))
    : new Response(JSON.stringify({ locality: "مسقط", city: "السيب" })));
  assert.deepEqual(await lookupPlace(23.5747, 58.299), {
    name: "حي العرفان", admin: "ولاية السيب", country: "عمان",
  });
});

test("a settlement from the secondary provider outranks a governorate", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: URL) => {
    const arabic = (url.searchParams.get("accept-language") ?? url.searchParams.get("localityLanguage")) === "ar";
    const governorate = arabic ? "محافظة جنوب الشرقية" : "South Al Sharqiyah Governorate";
    const town = arabic ? "الكامل والوافي" : "Al Kamil Wal Wafi";
    return new Response(JSON.stringify(url.hostname.includes("nominatim")
      ? { address: { state: governorate, country: "Oman" } }
      : { locality: town, city: town, principalSubdivision: governorate, countryName: "Oman" }));
  });
  assert.deepEqual(await lookupPlace(22.22, 59.19, "ar"), {
    name: "الكامل والوافي", admin: "محافظة جنوب الشرقية", country: "Oman",
  });
  assert.deepEqual(await lookupPlace(22.22, 59.19, "en"), {
    name: "Al Kamil Wal Wafi", admin: "South Al Sharqiyah Governorate", country: "Oman",
  });
});

test("a subdivision repeated as locality cannot outrank a named town", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: URL) => new Response(JSON.stringify(
    url.hostname.includes("nominatim")
      ? { address: { neighbourhood: "Block 12", town: "Al Mudayrib", state: "Ash Sharqiyah North" } }
      : { locality: "Ash Sharqiyah North", principalSubdivision: "Ash Sharqiyah North" },
  )));
  assert.deepEqual(await lookupPlace(22.26, 58.74, "en"), {
    name: "Al Mudayrib", admin: "Ash Sharqiyah North", country: "",
  });
});

test("the global ranking prefers settlements across scripts and both sides of the date line", async (t) => {
  const cases = [
    { lat: 43.06, lon: 141.35, lang: "ja", town: "札幌市", region: "北海道" },
    { lat: -16.77, lon: 179.34, lang: "en", town: "Savusavu", region: "Northern Division" },
    { lat: 51.88, lon: -176.66, lang: "en", town: "Adak", region: "Alaska" },
    { lat: -13.16, lon: -72.55, lang: "es", town: "Machupicchu Pueblo", region: "Cusco" },
  ];
  const provider = t.mock.method(globalThis, "fetch", async (url: URL) => {
    const primary = url.hostname.includes("nominatim");
    const lat = Number(url.searchParams.get(primary ? "lat" : "latitude"));
    const lon = Number(url.searchParams.get(primary ? "lon" : "longitude"));
    const fixture = cases.find((row) => row.lat === lat && row.lon === lon);
    assert.ok(fixture);
    assert.equal(url.searchParams.get(primary ? "accept-language" : "localityLanguage"), fixture.lang);
    return new Response(JSON.stringify(primary
      ? { address: { state: fixture.region } }
      : { city: fixture.town, principalSubdivision: fixture.region }));
  });
  for (const { lat, lon, lang, town, region } of cases) {
    assert.deepEqual(await lookupPlace(lat, lon, lang), { name: town, admin: region, country: "" });
  }
  assert.equal(provider.mock.callCount(), cases.length * 2);
});
