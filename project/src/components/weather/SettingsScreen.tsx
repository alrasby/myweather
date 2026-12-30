import { t } from "@/weather/i18n";
import { ChevronDown } from "lucide-react";
import { ANDROID_BUILD_CODE, ANDROID_VERSION_NAME, DESIGN_REVISION } from "@/weather/buildInfo";
import { useWeather } from "@/weather/store";
import type { Lang, MorningAt, Prefs, QuietHours, RefreshMin, ShadeKind } from "@/weather/types";
import { useEffect, useId, useState, type ReactNode } from "react";

export function SettingsScreen({ lang }: { lang: Lang }) {
  const prefs = useWeather((s) => s.prefs);
  const setPrefs = useWeather((s) => s.setPrefs);
  const clearCache = useWeather((s) => s.clearCache);
  const notice = useWeather((s) => s.notice);
  const setNotice = useWeather((s) => s.setNotice);
  const [widgetReady, setWidgetReady] = useState(false);
  useEffect(() => {
    const bridge = (window as unknown as { AndroidWidget?: { openSettings?: () => void } }).AndroidWidget;
    setWidgetReady(!!bridge?.openSettings);
  }, []);

  return (
    <div className="wx-settings h-full overflow-y-auto px-3 wx-bottom-clearance pt-2.5">
      <Card title={t(lang, "appearance")}>
        <Field label={t(lang, "language")} inline>
          <Chips
            value={prefs.lang}
            options={[
              ["system", t(lang, "system")],
              ["ar", t(lang, "arabic")],
              ["en", t(lang, "english")],
            ]}
            onChange={(langPref) => setPrefs({ lang: langPref })}
          />
        </Field>
        <Field label={t(lang, "theme")}>
          <Chips
            value={prefs.theme}
            options={[
              ["sun", lang === "ar" ? "شروق/غروب" : "Sun cycle", t(lang, "themeSun")],
              ["system", t(lang, "system")],
              ["light", t(lang, "light")],
              ["dark", t(lang, "dark")],
            ]}
            onChange={(theme) => setPrefs({ theme })}
          />
        </Field>
        <Toggle
          on={prefs.showTemperatureComparison}
          title={lang === "ar" ? "إظهار بطاقة مقارنة الحرارة" : "Show temperature comparison"}
          hint={lang === "ar" ? "تقارن عظمى اليوم بنفس التاريخ العام الماضي." : "Compare today’s high with the same date last year."}
          onClick={() => setPrefs({ showTemperatureComparison: !prefs.showTemperatureComparison })}
        />
      </Card>

      <Card title={t(lang, "units")}>
        <Field label={t(lang, "temperature")} inline>
          <Chips
            value={prefs.temp}
            options={[
              ["c", t(lang, "celsius")],
              ["f", t(lang, "fahrenheit")],
            ]}
            onChange={(temp) => setPrefs({ temp })}
          />
        </Field>
        <Field label={t(lang, "wind")} inline>
          <Chips
            value={prefs.wind}
            options={[
              ["kmh", t(lang, "kmh")],
              ["ms", t(lang, "ms")],
              ["mph", t(lang, "mph")],
              ["kn", t(lang, "kn")],
            ]}
            onChange={(wind) => setPrefs({ wind })}
          />
        </Field>
        <Field label={t(lang, "pressure")} inline>
          <Chips
            value={prefs.pressure}
            options={[
              ["hpa", t(lang, "hpa")],
              ["inhg", t(lang, "inhg")],
            ]}
            onChange={(pressure) => setPrefs({ pressure })}
          />
        </Field>
      </Card>

      <Card title={lang === "ar" ? "التحديث والبيانات" : "Refresh and data"}>
        <Field label={t(lang, "autoRefresh")}>
          <Chips
            cols={3}
            value={String(prefs.refreshMin)}
            options={[
              ["0", t(lang, "manual")],
              ["15", t(lang, "every15")],
              ["30", t(lang, "every30")],
              ["60", t(lang, "everyHour")],
              ["180", t(lang, "every3")],
              ["360", t(lang, "every6")],
            ]}
            onChange={(id) => setPrefs({ refreshMin: Number(id) as RefreshMin })}
          />
        </Field>

        <Toggle
          on={prefs.wifiOnly}
          disabled={prefs.refreshMin === 0}
          title={t(lang, "wifiOnly")}
          hint={prefs.refreshMin === 0 ? t(lang, "wifiNeedsRefresh") : undefined}
          onClick={() => setPrefs({ wifiOnly: !prefs.wifiOnly })}
        />
        <Toggle on={prefs.dataSaver} title={t(lang, "dataSaver")} hint={t(lang, "dataSaverHint")} onClick={() => setPrefs({ dataSaver: !prefs.dataSaver })} />
        <button
          type="button"
          className="cache-btn mt-3 h-12 w-full rounded-full text-xs font-semibold text-fg"
          onClick={() => {
            clearCache();
            window.setTimeout(() => setNotice(null), 1600);
          }}
        >
          {notice === "cleared" ? t(lang, "cleared") : t(lang, "clearCache")}
        </button>
      </Card>

      {widgetReady && (
        <Card title={t(lang, "widgetHome")}>
          <button
            type="button"
            className="wx-settings-action w-full min-h-12 rounded-xl border border-line px-3 py-2.5 text-start"
            onClick={() => {
              const bridge = (window as unknown as { AndroidWidget?: { openSettings?: () => void } }).AndroidWidget;
              bridge?.openSettings?.();
            }}
          >
            <span className="block text-sm font-semibold text-fg">{t(lang, "widgetGallery")}</span>
            <span className="mt-0.5 block text-xs leading-snug text-muted">{t(lang, "widgetHomeHint")}</span>
          </button>
        </Card>
      )}

      <Card title={lang === "ar" ? "التنبيهات والملخص" : "Alerts and summary"}>
        <Toggle on={prefs.alerts} title={t(lang, "alerts")} hint={t(lang, "alertsHint")} onClick={() => setPrefs({ alerts: !prefs.alerts })} />
        <div className={prefs.alerts ? "" : "pointer-events-none opacity-45"}>
        <Field label={t(lang, "rainFrom")} inline>
          <Chips
            disabled={!prefs.alerts}
            value={String(prefs.rainAlert)}
            options={[
              ["0.2", "0.2 mm"],
              ["1", "1 mm"],
              ["2", "2 mm"],
            ]}
            onChange={(id) => setPrefs({ rainAlert: Number(id) as Prefs["rainAlert"] })}
          />
        </Field>
        <Field label={t(lang, "windFrom")} inline>
          <Chips
            disabled={!prefs.alerts}
            value={String(prefs.windAlert)}
            options={[
              ["30", `30 ${t(lang, "kmh")}`],
              ["45", `45 ${t(lang, "kmh")}`],
              ["60", `60 ${t(lang, "kmh")}`],
            ]}
            onChange={(id) => setPrefs({ windAlert: Number(id) as Prefs["windAlert"] })}
          />
        </Field>
        <Field label={t(lang, "dustFrom")} inline>
          <Chips
            disabled={!prefs.alerts}
            value={String(prefs.dustAlert)}
            options={[
              ["80", "80"],
              ["150", "150"],
              ["250", "250"],
            ]}
            onChange={(id) => setPrefs({ dustAlert: Number(id) as Prefs["dustAlert"] })}
          />
        </Field>
        </div>
        <Field label={t(lang, "morningSum")} inline>
          <Chips
            value={prefs.morning}
            options={[
              ["5:30", "5:30"],
              ["6:00", "6:00"],
              ["6:30", "6:30"],
              ["7:30", "7:30"],
            ]}
            onChange={(morning) => setPrefs({ morning: morning as MorningAt })}
          />
        </Field>
        <Field label={t(lang, "quietHours")} inline>
          <Chips
            value={prefs.quiet}
            options={[
              ["off", t(lang, "off")],
              ["22-6", "22–6"],
              ["23-7", "23–7"],
            ]}
            onChange={(quiet) => setPrefs({ quiet: quiet as QuietHours })}
          />
        </Field>
      </Card>

      <Card title={t(lang, "map")}>
        <Field label={t(lang, "defaultLayer")}>
          <Chips
            value={String(prefs.mapLayer)}
            options={[
              ["1", t(lang, "tempLayer")],
              ["0", t(lang, "windLayer")],
              ["2", t(lang, "rainLayer")],
            ]}
            onChange={(id) => setPrefs({ mapLayer: Number(id) as ShadeKind })}
          />
        </Field>
        <Field label={t(lang, "timeSpan")} inline>
          <Chips
            value={String(prefs.mapHours === 72 ? 48 : prefs.mapHours)}
            options={[
              ["24", t(lang, "span24")],
              ["48", t(lang, "span48")],
            ]}
            onChange={(id) => setPrefs({ mapHours: Number(id) as Prefs["mapHours"] })}
          />
        </Field>
        <Field label={t(lang, "windMotion")} inline>
          <Chips
            value={prefs.particles}
            disabled={prefs.dataSaver}
            options={[
              ["low", t(lang, "motionLight")],
              ["med", lang === "ar" ? "متوازن" : "Balanced"],
              ["high", t(lang, "motionClear")],
            ]}
            onChange={(particles) => setPrefs({ particles })}
          />
        </Field>
        {prefs.dataSaver ? <p className="text-xs leading-relaxed text-muted">
          {lang === "ar" ? "أوقف توفير البيانات لتغيير كثافة حركة الرياح." : "Turn off data saver to change wind motion density."}
        </p> : null}
        <Toggle on={prefs.storms} title={t(lang, "storms")} hint={t(lang, "stormsHint")} onClick={() => setPrefs({ storms: !prefs.storms })} />
      </Card>

      <a href="https://nabdhserv.net/myweather-privacy.html" target="_blank" rel="noopener noreferrer"
        className="wx-card mb-2.5 flex min-h-12 items-center px-3.5 py-3 text-sm font-semibold text-fg">
        {lang === "ar" ? "سياسة الخصوصية" : "Privacy policy"}
      </a>

      <details className="wx-card wx-settings-card wx-sources-details mb-2.5 px-3.5 py-3">
        <summary className="wx-sources-summary flex min-h-12 cursor-pointer items-center justify-between gap-2 text-[0.9rem] font-semibold text-fg">
          {t(lang, "sources")}
          <ChevronDown aria-hidden="true" className="wx-sources-chevron size-4 shrink-0" />
        </summary>
        <div className="wx-sources-content">
        <p className="mt-1.5 text-[0.75rem] leading-relaxed text-muted">{t(lang, "sourcesBody")}</p>
        <nav aria-label={lang === "ar" ? "روابط المصادر والتراخيص" : "Sources and licenses"}
          className="wx-source-links mt-3 flex flex-wrap gap-2">
          {([
            ["Open-Meteo", "https://open-meteo.com/en/license"],
            ["MET Norway", "https://docs.api.met.no/doc/License.html"],
            ["ECMWF", "https://www.ecmwf.int/"],
            ["Esri", "https://www.esri.com/"],
            ["OpenStreetMap contributors", "https://www.openstreetmap.org/copyright"],
            ["GeoNames cities (CC BY 4.0)", "https://www.geonames.org/"],
            ["CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/"],
          ] as const).map(([label, href]) => (
            <a key={href} href={href} target="_blank" rel="noopener noreferrer" dir="ltr"
              className="inline-flex min-h-12 items-center rounded-full border border-line px-3 py-2 text-xs font-semibold text-fg">
              <bdi dir={/^[0-9]/.test(label) ? "ltr" : undefined}>{label}</bdi>
            </a>
          ))}
        </nav>

        </div>
      </details>
      <div className="flex justify-center pb-1 pt-1">
        <div className="flex max-w-full flex-col items-center gap-1">
          <span dir="ltr" className="wx-build-id px-2.5 py-1" aria-label={`Android build ${ANDROID_BUILD_CODE}, design ${DESIGN_REVISION}`}>
            MyWeather {ANDROID_VERSION_NAME} · Build {ANDROID_BUILD_CODE} · {DESIGN_REVISION}
          </span>
          <a href="https://nabdhserv.net/" target="_blank" rel="noopener noreferrer" dir="ltr" className="credit credit-glass inline-flex min-h-11 items-center rounded-full px-3 py-1 text-[0.68rem] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 active:opacity-75">
            Made with<span className="text-danger">♥</span>By NabdhServ.Net
          </a>
        </div>
      </div>
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="wx-card wx-settings-card">
      <h2 className="flex items-center gap-2 text-[0.95rem] font-semibold tracking-tight text-fg"><span aria-hidden="true" className="wx-settings-dot" />{title}</h2>
      <div className="wx-setting-body">{children}</div>
    </section>
  );
}

function Field({ label, children, inline = false }: {
  label: string; children: ReactNode; inline?: boolean;
}) {
  const labelId = useId();
  return (
    <div className={`wx-setting-field ${inline ? "wx-setting-field-inline" : ""}`}>
      <p id={labelId} className="wx-setting-label">{label}</p>
      <div className="wx-setting-control" role="group" aria-labelledby={labelId}>{children}</div>
    </div>
  );
}

function Chips<T extends string>({
  value,
  options,
  onChange,
  cols,
  disabled,
}: {
  value: T;
  options: [T, string, string?][];
  onChange: (value: T) => void;
  cols?: number;
  disabled?: boolean;
}) {
  const columns = cols ?? options.length;
  const grid = Boolean(cols && options.length > cols);
  return (
    <div
      className={`chip-track wx-settings-chips gap-0.5 p-0.5 ${grid ? "chip-grid grid" : "grid"} ${disabled ? "opacity-45" : ""}`}
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
    >
      {options.map(([id, label, accessibleLabel]) => {
        const on = value === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onChange(id)}
            className={`flex min-h-11 w-full items-center justify-center rounded-full px-1 py-1 text-center text-[0.73rem] leading-snug ${on ? "chip-on font-semibold" : "text-fg/85"}`}
            aria-pressed={on}
            aria-label={accessibleLabel ?? label}
            disabled={disabled}
          >
            <bdi dir={/^[0-9]/.test(label) ? "ltr" : undefined}>{label}</bdi>
          </button>
        );
      })}
    </div>
  );
}

function Toggle({ on, title, hint, onClick, disabled }: { on: boolean; title: string; hint?: string; onClick: () => void; disabled?: boolean }) {
  return (
    <div className={`wx-settings-toggle-row flex items-center gap-2.5 border-t border-line pt-2 ${disabled ? "opacity-45" : ""}`}>
      <div className="min-w-0 flex-1">
        <p className="text-[0.8rem] font-semibold leading-snug text-fg">{title}</p>
        {hint ? <p className="mt-0.5 text-[0.72rem] leading-snug text-muted">{hint}</p> : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-label={title}
        aria-checked={on}
        disabled={disabled}
        onClick={onClick}
        className="wx-settings-toggle grid h-12 w-12 shrink-0 place-items-center rounded-xl"
      >
        <span className="wx-toggle-track" aria-hidden="true"><span className="wx-toggle-thumb" /></span>
      </button>
    </div>
  );
}
