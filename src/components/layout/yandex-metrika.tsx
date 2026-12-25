"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

type Consent = "accepted" | "declined";
type CounterCommand = [number, "init" | "hit" | "reachGoal" | "destruct", ...unknown[]];
type Counter = ((...command: CounterCommand) => void) & {
  a?: CounterCommand[];
  l?: number;
};

const consentKey = "city-keys:analytics-consent";
const consentChanged = "city-keys:analytics-consent-changed";
let temporaryConsent: Consent | null = null;
let tagPromise: Promise<void> | undefined;

function getConsent(): Consent | null {
  if (temporaryConsent !== null) return temporaryConsent;
  try {
    const value = window.localStorage.getItem(consentKey);
    return value === "accepted" || value === "declined" ? value : null;
  } catch {
    return null;
  }
}

function subscribeToConsent(callback: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === consentKey || event.key === null) callback();
  }
  window.addEventListener("storage", onStorage);
  window.addEventListener(consentChanged, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(consentChanged, callback);
  };
}

function saveConsent(value: Consent) {
  temporaryConsent = value;
  try {
    window.localStorage.setItem(consentKey, value);
    temporaryConsent = null;
  } catch {
    // Выбор действует до закрытия страницы, если хранилище запрещено.
  }
  window.dispatchEvent(new Event(consentChanged));
}

function loadMetrika(browser: Window & { ym?: Counter }, counterId: number) {
  if (!tagPromise) {
    const queue: Counter = (...command) => (queue.a ??= []).push(command);
    queue.l = Date.now();
    browser.ym ??= queue;

    tagPromise = new Promise<void>((resolve, reject) => {
      const tag = document.createElement("script");
      tag.src = "https://mc.yandex.ru/metrika/tag.js?id=" + counterId;
      tag.async = true;
      tag.onload = () => resolve();
      tag.onerror = () => {
        tag.remove();
        tagPromise = undefined;
        reject(new Error("Не удалось загрузить Яндекс Метрику"));
      };
      document.head.appendChild(tag);
    });
  }
  return tagPromise;
}

function firstReferrer() {
  try {
    const url = new URL(document.referrer);
    if (url.protocol === "https:" || url.protocol === "http:") return url.origin;
  } catch {
    // При прямом заходе адрес предыдущей страницы отсутствует.
  }
  return "";
}

export function YandexMetrika({ counterId }: { counterId: number }) {
  const pathname = usePathname();
  const consent = useSyncExternalStore(subscribeToConsent, getConsent, () => null);
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const previousUrl = useRef("");
  const initialized = useRef(false);

  useEffect(() => {
    const browser: Window & { ym?: Counter } = window;
    if (consent !== "accepted") {
      if (initialized.current) browser.ym?.(counterId, "destruct");
      initialized.current = false;
      previousUrl.current = "";
      return;
    }
    if (!pathname || window.location.hostname !== "city-keys.ru") return;

    let obsolete = false;
    void loadMetrika(browser, counterId).then(() => {
      if (obsolete || getConsent() !== "accepted") return;
      if (!initialized.current) {
        browser.ym?.(counterId, "init", { defer: true, webvisor: false });
        initialized.current = true;
      }
      const url = window.location.origin + pathname;
      if (url === previousUrl.current) return;
      browser.ym?.(counterId, "hit", url, {
        referer: previousUrl.current || firstReferrer(),
        title: document.title,
      });
      previousUrl.current = url;
    }).catch(() => {
      // Блокировщик аналитики не должен мешать работе сайта.
    });

    function trackSeller(event: Event) {
      const goal = (event as CustomEvent).detail;
      if (pathname === "/prodat" && getConsent() === "accepted" && initialized.current &&
          typeof goal === "string" && /^(report|review|talk)_(open|sent)$/.test(goal)) {
        browser.ym?.(counterId, "reachGoal", "seller_" + goal);
      }
    }
    window.addEventListener("city-keys:seller", trackSeller);
    return () => {
      obsolete = true;
      window.removeEventListener("city-keys:seller", trackSeller);
    };
  }, [consent, counterId, pathname]);

  function choose(value: Consent) {
    saveConsent(value);
    setPreferencesOpen(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setPreferencesOpen(true)}
        className="self-start text-left text-[12px] text-ink-secondary underline hover:text-ink"
      >
        Настройки cookie
      </button>
      {consent === null || preferencesOpen ? (
        <section
          aria-label="Настройки аналитических cookie"
          className="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-3xl flex-col gap-3 rounded-lg border border-line bg-bg p-4 text-ink shadow-lg sm:bottom-5 sm:p-5"
        >
          <p className="text-sm leading-relaxed">
            С вашего согласия Яндекс Метрика помогает нам понять, какие страницы полезны посетителям.{" "}
            <Link href="/cookies" className="underline">Политика cookie</Link>
          </p>
          <div className="flex flex-wrap gap-2 text-sm font-semibold">
            <button type="button" onClick={() => choose("accepted")} className="rounded bg-accent px-4 py-2 text-accent-ink">
              Принять аналитические cookie
            </button>
            <button type="button" onClick={() => choose("declined")} className="rounded border border-line px-4 py-2">
              Отклонить
            </button>
          </div>
        </section>
      ) : null}
    </>
  );
}
