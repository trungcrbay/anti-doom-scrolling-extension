import { useEffect, useState } from "react";
import { APPS, STRINGS } from "./i18n.jsx";

const DEFAULTS = {
  enabled: true,
  showTimer: true,
  lang: navigator.language?.startsWith("vi") ? "vi" : "en",
  limitMinutes: 5,
  breakSeconds: 20,
  apps: APPS.map((a) => a.id),
  custom: [],
};
const EMPTY_STATS = { day: "", seconds: 0, px: 0, breaks: 0, sinceBreak: 0 };
const hasChrome = typeof chrome !== "undefined" && chrome.storage;
const today = () => new Date().toLocaleDateString("sv");

function useStorage(area, key, fallback) {
  const [val, setVal] = useState(fallback);
  useEffect(() => {
    if (!hasChrome) return;
    chrome.storage[area]
      .get(key)
      .then((r) => r[key] && setVal({ ...fallback, ...r[key] }));
    const onChange = (changes, a) =>
      a === area &&
      changes[key] &&
      setVal({ ...fallback, ...changes[key].newValue });
    chrome.storage.onChanged.addListener(onChange);
    return () => chrome.storage.onChanged.removeListener(onChange);
  }, []);
  return [val, setVal];
}

export default function App() {
  const [settings, setSettings] = useStorage("sync", "settings", DEFAULTS);
  const [rawStats] = useStorage("local", "stats", EMPTY_STATS);
  const [site, setSite] = useState("");
  const t = STRINGS[settings.lang] || STRINGS.vi;

  useEffect(() => {
    document.documentElement.lang = settings.lang;
  }, [settings.lang]);

  const stats =
    rawStats.day === today()
      ? rawStats
      : { ...EMPTY_STATS, sinceBreak: rawStats.sinceBreak };
  const limitSec = settings.limitMinutes * 60;
  const progress = Math.min(100, (stats.sinceBreak / limitSec) * 100);
  const left = Math.max(0, limitSec - stats.sinceBreak);
  const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;

  const update = (patch) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    if (hasChrome) chrome.storage.sync.set({ settings: next });
  };

  const toggleApp = (id) =>
    update({
      apps: settings.apps.includes(id)
        ? settings.apps.filter((x) => x !== id)
        : [...settings.apps, id],
    });

  const addSite = (e) => {
    e.preventDefault();
    const s = site
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/^www\./, "")
      .split("/")[0];
    if (s && !settings.custom.includes(s))
      update({ custom: [...settings.custom, s] });
    setSite("");
  };

  return (
    <main className={settings.enabled ? "" : "off"}>
      <header>
        <h1>{t.title}</h1>
        <div className="head-right">
          <div className="lang" role="group" aria-label="Language">
            {["vi", "en"].map((l) => (
              <button
                key={l}
                className={settings.lang === l ? "on" : ""}
                aria-pressed={settings.lang === l}
                onClick={() => update({ lang: l })}
              >
                {l.toUpperCase()}
              </button>
            ))}
          </div>
          <label className="switch" title={t.toggle}>
            <input
              type="checkbox"
              aria-label={t.toggle}
              checked={settings.enabled}
              onChange={(e) => update({ enabled: e.target.checked })}
            />
            <span />
          </label>
        </div>
      </header>

      <section className="story">
        <p className="lead">{t.lead(stats.seconds)}</p>
        <p className="meta">{t.meta(stats.breaks)}</p>
      </section>

      <section className="tide" aria-label={t.tideLabel}>
        <div className="tide-track">
          <div className="tide-fill" style={{ width: `${progress}%` }} />
        </div>
        <p>{left === 0 ? t.due : t.left(clock)}</p>
      </section>

      <section className="apps">
        <h2>{t.apps}</h2>
        <div className="app-grid">
          {APPS.map((a) => (
            <label key={a.id} className="app">
              <input
                type="checkbox"
                checked={settings.apps.includes(a.id)}
                onChange={() => toggleApp(a.id)}
              />
              <span>{a.label}</span>
            </label>
          ))}
        </div>
      </section>

      <section className="controls">
        <div className="row-switch">
          <span>{t.showTimer}</span>
          <label className="switch">
            <input
              type="checkbox"
              aria-label={t.showTimer}
              checked={settings.showTimer}
              onChange={(e) => update({ showTimer: e.target.checked })}
            />
            <span />
          </label>
        </div>
        <label>
          <span>{t.limit(settings.limitMinutes)}</span>
          <input
            type="range"
            min="1"
            max="30"
            value={settings.limitMinutes}
            onChange={(e) => update({ limitMinutes: +e.target.value })}
          />
        </label>
        <label>
          <span>{t.breath(settings.breakSeconds)}</span>
          <input
            type="range"
            min="5"
            max="60"
            step="5"
            value={settings.breakSeconds}
            onChange={(e) => update({ breakSeconds: +e.target.value })}
          />
        </label>
      </section>

      <section className="sites">
        <h2>{t.others}</h2>
        {settings.custom.length > 0 && (
          <ul>
            {settings.custom.map((s) => (
              <li key={s}>
                {s}
                <button
                  aria-label={t.remove(s)}
                  onClick={() =>
                    update({ custom: settings.custom.filter((x) => x !== s) })
                  }
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={addSite}>
          <input
            value={site}
            onChange={(e) => setSite(e.target.value)}
            placeholder={t.placeholder}
          />
          <button type="submit">{t.add}</button>
        </form>
      </section>
    </main>
  );
}
