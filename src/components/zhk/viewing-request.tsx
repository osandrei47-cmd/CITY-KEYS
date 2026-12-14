"use client";

import { useRef, useState, type FormEvent } from "react";
import { CalendarDays, X } from "lucide-react";

const primary = "inline-flex items-center justify-center gap-2 rounded-[3px] bg-accent px-3 py-3 text-sm font-bold text-accent-ink hover:brightness-110 disabled:opacity-50";
const field = "mt-1.5 block w-full rounded-[3px] border border-line bg-surface-2 px-3 py-3 text-base text-ink focus:border-accent focus:outline-none";

export function ViewingRequest({ apartmentNumber }: { apartmentNumber: number }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || sent) return;
    const data = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/yamburg-viewing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          apartmentNumber, name: data.get("name"), phone: data.get("phone"),
          consentGiven: data.has("consent"), honeypot: data.get("website"),
        }),
      });
      const result = await response.json();
      if (response.ok && result.success === true) setSent(true);
      else setError(result.error || "Проверьте данные и попробуйте ещё раз.");
    } catch {
      setError("Нет ответа от сайта. Проверьте соединение или позвоните нам.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <button type="button" className={primary} onClick={() => dialog.current?.showModal()}>
        <CalendarDays size={17} />{sent ? "Заявка отправлена" : "Записаться на просмотр"}
      </button>
      <dialog ref={dialog} aria-labelledby="viewing-title"
        className="no-print m-auto max-h-[92dvh] w-[calc(100%-2rem)] max-w-[440px] overscroll-contain rounded-md border border-line bg-surface p-5 text-ink backdrop:bg-black/75 sm:p-7">
        <button type="button" aria-label="Закрыть" onClick={() => dialog.current?.close()}
          className="absolute right-2 top-2 p-3 text-ink-secondary hover:text-accent"><X size={20} /></button>
        <p className="pr-8 text-xs font-bold uppercase tracking-wider text-accent">ЖК «Ямбург» · Корпус 4</p>
        <h2 id="viewing-title" className="mt-3 text-xl font-extrabold">Просмотр квартиры №{apartmentNumber}</h2>
        {sent ? (
          <div role="status" className="mt-4">
            <p className="font-bold">Заявка отправлена</p>
            <p className="mt-2 text-sm text-ink-secondary">Мы позвоним вам, чтобы уточнить наличие квартиры и согласовать время просмотра.</p>
            <button type="button" className={primary + " mt-5 w-full"} onClick={() => dialog.current?.close()}>К планировке</button>
          </div>
        ) : (
          <form method="post" onSubmit={submit} className="mt-3 flex flex-col gap-4 text-sm">
            <p className="text-ink-secondary">Оставьте контакты. Мы уточним наличие квартиры и согласуем с вами время просмотра.</p>
            <label>Имя
              <input name="name" autoComplete="given-name" maxLength={80} required placeholder="Как к вам обращаться" className={field} />
            </label>
            <label>Телефон
              <input type="tel" name="phone" autoComplete="tel" maxLength={30} required placeholder="+7 (___) ___-__-__" className={field} />
            </label>
            <input name="website" autoComplete="off" hidden tabIndex={-1} />
            <label className="flex items-start gap-2 text-xs leading-relaxed text-ink-secondary">
              <input name="consent" type="checkbox" required className="mt-0.5 size-4 shrink-0 accent-accent" />
              <span>Даю <a href="/personal-data-consent" target="_blank" rel="noopener" className="underline">согласие на обработку персональных данных</a> и принимаю <a href="/privacy-policy" target="_blank" rel="noopener" className="underline">политику конфиденциальности</a>.</span>
            </label>
            {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
            <button disabled={pending} className={primary} type="submit">{pending ? "Отправляем…" : "Отправить заявку"}</button>
          </form>
        )}
      </dialog>
    </>
  );
}
