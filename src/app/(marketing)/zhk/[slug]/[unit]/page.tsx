import { ApartmentData } from "@/components/zhk/yamburg-directory";
import { ViewingRequest } from "@/components/zhk/viewing-request";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { Phone } from "lucide-react";
import { getPayloadClient } from "@/lib/payload-client";
import { SITE_URL, AGENT_PHONE, AGENT_EMAIL } from "@/lib/feed/constants";
import { contacts } from "@/lib/nav";
import { buildCanonical, buildOpenGraph, buildTwitter } from "@/lib/seo";
import { units, formatArea, formatPrice, statusLabels } from "@/lib/yamburg-units";
import { Plan, Share } from "./actions";
import { PrintButton } from "@/components/ui/print-button";
import styles from "./unit.module.css";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string; unit: string }> };

async function resolveUnit(params: Props["params"]) {
  const { slug, unit } = await params;
  const item = units.find(entry => entry.path === `/zhk/${slug}/${unit}`);
  if (!item) notFound();
  return item;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { apartmentNumber, path, template, floor, entrance } = await resolveUnit(params);
  const title = `Квартира №${apartmentNumber} в ЖК «Ямбург», корпус 4 — CITY KEYS`;
  const description = `${template.rooms}-комнатная квартира, ${formatArea(template.areaTotal)} м². Кингисепп, подъезд ${entrance}, этаж ${floor}. Планировка и характеристики.`;
  const image = { url: template.planImage, alt: title, width: template.planWidth, height: template.planHeight };
  return {
    title, description, alternates: buildCanonical(path),
    openGraph: buildOpenGraph({ title, description, path, image }),
    twitter: buildTwitter({ title, description, image }),
  };
}

export default async function UnitPage({ params }: Props) {
  const unit = await resolveUnit(params);
  const { apartmentNumber, path, back, template, floor, entrance } = unit;
  const payload = await getPayloadClient();
  const { docs: [complex] } = await payload.find({
    collection: "residential-complexes", limit: 1, depth: 0,
    where: { slug: { equals: "yamburg" }, isPublished: { equals: true } },
  });
  if (!complex) notFound();
  const { docs: [saved] } = await payload.find({
    collection: "apartments", limit: 1, depth: 0,
    where: { residentialComplex: { equals: complex.id }, apartmentNumber: { equals: apartmentNumber } },
  });
  const status = saved?.status ?? "availability-unknown";
  const price = saved?.price;
  const rate = saved?.pricePerSquareMeter;
  const url = SITE_URL + path;
  const facts = [
    ["Общая без лоджии", template.areaTotal],
    ["Жилая", template.areaLiving],
    ["Кухня", template.areaKitchen],
    ["Лоджия", template.areaBalcony],
    ["С учётом лоджии", template.areaWithBalcony],
  ] as const;

  return (
    <article className={styles.sheet}>
      <ApartmentData unit={unit} />
      <Link href={back} className="no-print inline-flex py-2 text-sm text-ink-secondary hover:text-accent">
        ← К выбору квартир на {floor}-м этаже
      </Link>
      <div className="hidden print-only font-extrabold tracking-tight">CITY KEYS</div>
      <p className="mt-4 text-xs font-bold uppercase tracking-widest text-accent">ЖК «Ямбург» · Корпус 4 · Кингисепп</p>
      <h1 className="my-2 text-3xl font-extrabold tracking-tight md:text-4xl">Квартира №{apartmentNumber}</h1>
      <p className="text-sm text-ink-secondary">{template.rooms}-комнатная · {formatArea(template.areaTotal)} м² · Подъезд {entrance} · {floor} этаж</p>
      <div className={styles.grid}>
        <Plan src={template.planImage} alt={`Планировка квартиры №${apartmentNumber}`} />
        <div className={styles.info}>
          <dl>
            {facts.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-2 border-b border-line py-3 text-sm">
                <dt className="text-ink-secondary">{label}</dt>
                <dd className="whitespace-nowrap font-bold tabular-nums">{formatArea(value)} м²</dd>
              </div>
            ))}
          </dl>
          <div className={styles.pricing}>
            <p className="text-sm font-bold">{statusLabels[status]}</p>
            {price && price > 0 ? <p className="text-2xl font-extrabold">{formatPrice(price)}</p> : null}
            {rate && rate > 0 ? <p className="text-sm">{formatPrice(rate)} за м²</p> : null}
          </div>
          <div className="no-print flex flex-col gap-3">
            {status !== "sold" && status !== "reserved" && (
              <ViewingRequest key={apartmentNumber} apartmentNumber={apartmentNumber} />
            )}
            <a href={`tel:${AGENT_PHONE}`} className="inline-flex items-center justify-center gap-2 rounded-[3px] border border-accent px-3 py-3 text-sm font-bold text-accent hover:bg-accent/10">
              <Phone size={16} />{status === "sold" || status === "reserved" ? "Подобрать другую квартиру" : price && price > 0 ? "Позвонить в агентство" : "Уточнить стоимость"}
            </a>
            <PrintButton className="px-2" />
            <Share />
          </div>
        </div>
      </div>
      <div className="hidden print-only">
        <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-sm">
          <div><strong>CITY KEYS · {contacts.phone}</strong><br />{AGENT_EMAIL}<br />{url}</div>
          <QRCodeSVG value={url} size={96} marginSize={4} level="M" />
        </div>
      </div>
    </article>
  );
}
