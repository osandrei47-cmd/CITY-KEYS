"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { Share2, X, ZoomIn, ZoomOut } from "lucide-react";
import styles from "./unit.module.css";

export function Plan({ src, alt }: { src: string; alt: string }) {
  const modal = useRef<HTMLDialogElement>(null);
  const [zoom, setZoom] = useState(1);
  return (
    <>
      <button type="button" className={styles.plan} aria-label="Увеличить планировку"
        onClick={() => { setZoom(1); modal.current?.showModal(); }}>
        <Image src={src} alt={alt} fill unoptimized loading="eager" className="object-contain" />
        <span className="no-print absolute bottom-3 right-3 flex items-center gap-2 rounded bg-bg/90 px-3 py-2 text-xs font-bold text-white">
          <ZoomIn size={16} /> Увеличить
        </span>
      </button>
      <dialog ref={modal} aria-label={alt} className={styles.modal}>
        <div className="flex items-center justify-between bg-bg px-3 py-2 text-ink">
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Уменьшить" disabled={zoom === 1} className="p-3 disabled:opacity-40" onClick={() => setZoom(zoom - 0.5)}><ZoomOut /></button>
            {zoom * 100}%
            <button type="button" aria-label="Увеличить" disabled={zoom === 4} className="p-3 disabled:opacity-40" onClick={() => setZoom(zoom + 0.5)}><ZoomIn /></button>
          </div>
          <button type="button" aria-label="Закрыть" className="p-3" onClick={() => modal.current?.close()}><X /></button>
        </div>
        <div className="h-[calc(100dvh-64px)] overflow-auto">
          <div className="relative" style={{ width: zoom * 100 + "%", height: zoom * 100 + "%" }}>
            <Image src={src} alt={alt} fill unoptimized className="object-contain" />
          </div>
        </div>
      </dialog>
    </>
  );
}

export function Share() {
  const [message, setMessage] = useState("");
  async function share() {
    const url = window.location.origin + window.location.pathname;
    try {
      if (navigator.share) {
        await navigator.share({ title: document.title, url });
        return;
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Ссылка скопирована");
    } catch {
      setMessage(url);
    }
  }
  return (
    <div className="text-center text-sm">
      <button type="button" className="inline-flex items-center gap-2 p-2 hover:text-accent" onClick={share}>
        <Share2 size={16} /> Поделиться ссылкой
      </button>
      <p className="select-all break-all text-ink-secondary" role="status">{message}</p>
    </div>
  );
}
