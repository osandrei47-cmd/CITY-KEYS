"use client";

import Image from "next/image";
import {
  type PointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import yamburgLayout from "@/data/yamburg-layout.json";
import { units, formatArea, formatPrice, statusLabels, type Offers, type Offer } from "@/lib/yamburg-units";

type SectionLayout = (typeof yamburgLayout.sections)[number];
type SectionPoint = SectionLayout["apartments"][number];

type EncodedMask = {
  h: number;
  runs: string;
};

type CachedMask = {
  entrance: number;
  pixels: Uint8Array;
};

const MASK_WIDTH = 700;

function decodeMask(mask: EncodedMask): Uint8Array {
  const encoded = window.atob(mask.runs);
  if (encoded.length % 3 !== 0) throw new Error("Некорректная длина маски.");

  const pixels = new Uint8Array(MASK_WIDTH * mask.h);
  let cursor = 0;
  for (let index = 0; index < encoded.length; index += 3) {
    const label = encoded.charCodeAt(index);
    const length = encoded.charCodeAt(index + 1) * 256 + encoded.charCodeAt(index + 2);
    if (length === 0 || cursor + length > pixels.length) {
      throw new Error("Некорректная последовательность контуров.");
    }
    pixels.fill(label, cursor, cursor + length);
    cursor += length;
  }

  if (cursor !== pixels.length) throw new Error("Размер маски не совпадает с планом этажа.");
  return pixels;
}

function findApartmentIndex(
  event: Pick<PointerEvent<HTMLCanvasElement>, "clientX" | "clientY" | "currentTarget">,
  pixels: Uint8Array,
  points: SectionPoint[],
): number {
  const rect = event.currentTarget.getBoundingClientRect();
  const x = Math.floor(((event.clientX - rect.left) * MASK_WIDTH) / rect.width);
  const height = pixels.length / MASK_WIDTH;
  const y = Math.floor(((event.clientY - rect.top) * height) / rect.height);
  if (x < 0 || x >= MASK_WIDTH || y < 0 || y >= height) return -1;

  for (const delta of [0, -1, 1, -MASK_WIDTH, MASK_WIDTH, -2, 2, -MASK_WIDTH * 2, MASK_WIDTH * 2]) {
    const pixelIndex = y * MASK_WIDTH + x + delta;
    if (pixelIndex < 0 || pixelIndex >= pixels.length) continue;

    const candidateX = pixelIndex % MASK_WIDTH;
    const candidateY = Math.floor(pixelIndex / MASK_WIDTH);
    if (Math.abs(candidateX - x) > 2 || Math.abs(candidateY - y) > 2) continue;

    const label = pixels[pixelIndex];
    if (!label) continue;
    const index = points.findIndex((point) => point.templateNumber === label);
    if (index >= 0) return index;
  }

  return -1;
}

function polygonStyle(points: number[][], width: number, height: number) {
  return {
    clipPath: `polygon(${points
      .map(([x, y]) => `${(x / width) * 100}% ${(y / height) * 100}%`)
      .join(", ")})`,
  };
}

const statusColor: Record<Offer["status"], string> = {
  "availability-unknown": "text-ink-secondary",
  available: "text-emerald-300",
  reserved: "text-accent",
  sold: "text-ink-secondary",
};

function OfferSummary({ offer }: { offer?: Offer }) {
  const status = offer?.status ?? "availability-unknown";
  const price = offer?.price;
  const rate = offer?.pricePerSquareMeter;
  return (
    <span className="mt-3 block border-t border-line pt-2 text-xs">
      <span className={`block font-semibold ${statusColor[status]}`}>{statusLabels[status]}</span>
      {price && price > 0 ? <span className="mt-1 block text-sm font-bold">{formatPrice(price)}</span> : null}
      {rate && rate > 0 ? <span className="mt-1 block text-ink-secondary">{formatPrice(rate)} за м²</span> : null}
    </span>
  );
}

export function YamburgApartmentPicker({ offers }: { offers: Offers }) {
  const unit = useSearchParams().get("unit");
  return <FloorPicker key={unit} unit={unit} offers={offers} />;
}

function FloorPicker({ unit, offers }: { unit: string | null; offers: Offers }) {
  const router = useRouter();
  const initial = units.find(item => String(item.apartmentNumber) === unit);
  const [selectedEntrance, setSelectedEntrance] = useState<number | null>(initial?.entrance ?? null);
  const [selectedFloor, setSelectedFloor] = useState(initial?.floor ?? 2);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(initial?.index ?? null);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [hoveredEntrance, setHoveredEntrance] = useState<number | null>(null);
  const [cachedMask, setCachedMask] = useState<CachedMask | null>(null);
  const [loadingMask, setLoadingMask] = useState(false);
  const [maskError, setMaskError] = useState<string | null>(null);
  const maskCache = useRef(new Map<number, Uint8Array>());
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const section = selectedEntrance === null
    ? null
    : yamburgLayout.sections.find((item) => item.entrance === selectedEntrance) ?? null;

  const floorApartments = useMemo(
    () => units.filter(item => item.entrance === selectedEntrance && item.floor === selectedFloor),
    [selectedEntrance, selectedFloor],
  );
  const activeHighlight = hoveredIndex ?? selectedIndex;

  function remember(index: number) {
    window.history.replaceState(null, "", floorApartments[index].back);
    setSelectedIndex(index);
  }

  const activeLookup =
    section && cachedMask?.entrance === section.entrance ? cachedMask.pixels : null;

  useEffect(() => {
    if (!section) return;

    const cached = maskCache.current.get(section.entrance);
    if (cached) {
      setCachedMask({ entrance: section.entrance, pixels: cached });
      setLoadingMask(false);
      setMaskError(null);
      return;
    }

    let cancelled = false;
    setCachedMask(null);
    setLoadingMask(true);
    setMaskError(null);

    fetch("/images/yamburg/floor-masks.json")
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json() as Promise<Record<string, EncodedMask>>;
      })
      .then((masks) => {
        const mask = masks[String(section.entrance)];
        if (!mask) throw new Error(`Нет маски подъезда ${section.entrance}.`);
        const pixels = decodeMask(mask);
        if (!cancelled) {
          maskCache.current.set(section.entrance, pixels);
          setCachedMask({ entrance: section.entrance, pixels });
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setMaskError(
            error instanceof Error
              ? `Не удалось загрузить контуры квартир: ${error.message}`
              : "Не удалось загрузить контуры квартир.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingMask(false);
      });

    return () => {
      cancelled = true;
    };
  }, [section]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !section || !activeLookup) return;

    canvas.width = MASK_WIDTH;
    canvas.height = section.maskHeight;
    const context = canvas.getContext("2d");
    if (!context) {
      setMaskError("Браузер не смог отобразить контуры квартир на плане.");
      return;
    }

    const image = context.createImageData(MASK_WIDTH, section.maskHeight);
    if (activeHighlight !== null) {
      const selectedTemplate = section.apartments[activeHighlight]?.templateNumber;
      if (selectedTemplate !== undefined) {
        for (let index = 0; index < activeLookup.length; index += 1) {
          if (activeLookup[index] !== selectedTemplate) continue;
          const pixel = index * 4;
          image.data[pixel] = 255;
          image.data[pixel + 1] = 189;
          image.data[pixel + 2] = 72;
          image.data[pixel + 3] = 168;
        }
      }
    }
    context.putImageData(image, 0, 0);
  }, [activeHighlight, activeLookup, section]);

  function chooseEntrance(entrance: number) {
    const nextSection = yamburgLayout.sections.find((item) => item.entrance === entrance);
    if (!nextSection) throw new Error(`Не найдена схема подъезда ${entrance}.`);

    setSelectedEntrance(entrance);
    setSelectedFloor(nextSection.floors[0]);
    setSelectedIndex(null);
    setHoveredIndex(null);
  }

  function chooseFloor(floor: number) {
    setSelectedFloor(floor);
    setSelectedIndex(null);
    setHoveredIndex(null);
  }

  function backToEntrances() {
    setSelectedEntrance(null);
    setSelectedFloor(2);
    setSelectedIndex(null);
    setHoveredIndex(null);
    setCachedMask(null);
    setMaskError(null);
  }

  function handleMapMove(event: PointerEvent<HTMLCanvasElement>) {
    if (!activeLookup || !section || event.pointerType === "touch") return;
    const index = findApartmentIndex(event, activeLookup, section.apartments);
    event.currentTarget.style.cursor = index >= 0 ? "pointer" : "default";
    setHoveredIndex(index >= 0 ? index : null);
  }

  return (
    <div id="floor-plan" className="flex scroll-mt-20 flex-col gap-8">
      {section ? (
        <>
          <div className="flex flex-col gap-5">
            <button
              type="button"
              onClick={backToEntrances}
              className="w-fit text-left text-[13px] font-semibold text-ink-secondary transition-colors hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
            >
              ← Все подъезды
            </button>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[12px] font-semibold uppercase tracking-wide text-accent">
                  Подъезд {section.entrance}
                </p>
                <h3 className="mt-1 text-[20px] font-extrabold">Выберите этаж и квартиру</h3>
              </div>
              <div className="flex flex-wrap gap-2" aria-label="Выбор этажа">
                {section.floors.map((floor) => (
                  <button
                    key={floor}
                    type="button"
                    aria-pressed={selectedFloor === floor}
                    onClick={() => chooseFloor(floor)}
                    className={`rounded-[3px] border px-3 py-2 text-[12px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${
                      selectedFloor === floor
                        ? "border-accent bg-accent text-accent-ink"
                        : "border-line bg-surface text-ink-secondary hover:border-accent/60 hover:text-ink"
                    }`}
                  >
                    {floor} этаж
                  </button>
                ))}
              </div>
            </div>
            {section.entrance === 2 || section.entrance === 3 ? (
              <p className="text-[13px] leading-relaxed text-ink-secondary">
                Этажи 2–8 проданы. В выборе сохранены только квартиры 99–104 и 147–152 на 9-м этаже.
              </p>
            ) : null}
          </div>

          <div className="overflow-x-auto rounded-[4px] border border-line bg-white">
            <figure
              className="relative mx-auto w-full max-w-[1050px]"
              style={{
                aspectRatio: `${section.width} / ${section.height}`,
                minWidth: "700px",
              }}
            >
              <Image
                src={section.image}
                alt={`Типовой план этажа, подъезд ${section.entrance}`}
                fill
                sizes="(max-width: 700px) 700px, 1050px"
                className="object-contain"
              />
              <canvas
                ref={canvasRef}
                aria-hidden="true"
                className="absolute inset-0 z-10 h-full w-full"
                onPointerMove={handleMapMove}
                onPointerLeave={() => setHoveredIndex(null)}
                onClick={(event) => {
                  if (!activeLookup || !section) return;
                  const index = findApartmentIndex(event, activeLookup, section.apartments);
                  if (index >= 0) {
                    remember(index);
                    router.push(floorApartments[index].path);
                  }
                }}
              />
              {section.apartments.map((point, index) => {
                const { apartmentNumber, path } = floorApartments[index];
                return (
                  <Link
                    key={apartmentNumber}
                    href={path}
                    prefetch={false}
                    aria-label={`Выбрать квартиру №${apartmentNumber}. ${statusLabels[offers[apartmentNumber]?.status ?? "availability-unknown"]}`}
                    onNavigate={() => remember(index)}
                    onPointerEnter={() => setHoveredIndex(index)}
                    onPointerLeave={() => setHoveredIndex(null)}
                    onFocus={() => setHoveredIndex(index)}
                    onBlur={() => setHoveredIndex(null)}
                    style={{
                      left: `${point.x / 10.5}%`,
                      top: `${(point.y * 100) / section.coordinateHeight}%`,
                    }}
                    className={`absolute z-20 flex h-7 min-w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border px-1 text-[10px] font-extrabold shadow-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                      selectedIndex === index
                        ? "border-accent bg-accent text-accent-ink"
                        : "border-ink/50 bg-bg/80 text-ink hover:border-accent hover:bg-accent hover:text-accent-ink"
                    }`}
                  >
                    {index + 1}
                  </Link>
                );
              })}
            </figure>
          </div>

          {loadingMask ? (
            <p className="text-[13px] text-ink-secondary" role="status">
              Загружаем контуры квартир…
            </p>
          ) : null}
          {maskError ? (
            <p className="text-[13px] text-red-300" role="alert">
              {maskError} Выберите квартиру по списку ниже.
            </p>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {floorApartments.map((apartment) => (
              <Link
                key={apartment.apartmentNumber}
                href={apartment.path}
                prefetch={false}
                onNavigate={() => remember(apartment.index)}
                onPointerEnter={() => setHoveredIndex(apartment.index)}
                onPointerLeave={() => setHoveredIndex(null)}
                onFocus={() => setHoveredIndex(apartment.index)}
                onBlur={() => setHoveredIndex(null)}
                className={`flex items-start justify-between gap-2 rounded-[4px] border p-4 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${
                  selectedIndex === apartment.index
                    ? "border-accent bg-accent/10"
                    : "border-line bg-surface hover:border-accent/60"
                }`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-bold">Квартира №{apartment.apartmentNumber}</span>
                  <span className="mt-1 block text-[12px] text-ink-secondary">
                    {apartment.template.rooms}-комн. · {formatArea(apartment.template.areaTotal)} м²
                  </span>
                  <OfferSummary offer={offers[apartment.apartmentNumber]} />
                </span>
                <span className="text-[11px] text-ink-secondary">{apartment.index + 1} из {floorApartments.length}</span>
              </Link>
            ))}
          </div>

        </>
      ) : (
        <>
          <div>
            <p className="max-w-3xl text-[14px] leading-relaxed text-ink-secondary">
              Выберите подъезд на фасаде или в списке. Нумерация подъездов идёт справа налево; для каждого
              доступного этажа номера квартир сохранены по утверждённой квартирографии.
            </p>
          </div>
          <figure
            className="relative mx-auto w-full max-w-[1200px] overflow-hidden rounded-[4px] border border-line"
            style={{ aspectRatio: `${yamburgLayout.facade.width} / ${yamburgLayout.facade.height}` }}
          >
            <Image
              src={yamburgLayout.facade.image}
              alt="Фасад ЖК «Ямбург», корпус 4"
              width={yamburgLayout.facade.width}
              height={yamburgLayout.facade.height}
              sizes="(max-width: 768px) 100vw, 1200px"
              className="block h-auto w-full"
            />
            <div className="pointer-events-none absolute inset-0">
              {yamburgLayout.entranceZones.map((zone) => {
                const active = hoveredEntrance === zone.entrance;
                const style = polygonStyle(
                  zone.points,
                  yamburgLayout.facade.width,
                  yamburgLayout.facade.height,
                );
                return (
                  <button
                    key={zone.entrance}
                    type="button"
                    aria-label={`Выбрать подъезд ${zone.entrance}`}
                    style={style}
                    onClick={() => chooseEntrance(zone.entrance)}
                    onPointerEnter={() => setHoveredEntrance(zone.entrance)}
                    onPointerLeave={() => setHoveredEntrance(null)}
                    onFocus={() => setHoveredEntrance(zone.entrance)}
                    onBlur={() => setHoveredEntrance(null)}
                    className="group pointer-events-auto absolute inset-0 h-full w-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute inset-0 border-2 border-accent transition-colors ${
                        active ? "bg-accent/15" : "border-transparent"
                      }`}
                    />
                    <span className="sr-only">Подъезд {zone.entrance}</span>
                  </button>
                );
              })}
              {yamburgLayout.entranceZones.map((zone) => (
                <button
                  key={`marker-${zone.entrance}`}
                  type="button"
                  aria-label={`Выбрать подъезд ${zone.entrance}`}
                  style={{
                    left: `${(zone.marker.x / yamburgLayout.facade.width) * 100}%`,
                    top: `${(zone.marker.y / yamburgLayout.facade.height) * 100}%`,
                  }}
                  onClick={() => chooseEntrance(zone.entrance)}
                  onPointerEnter={() => setHoveredEntrance(zone.entrance)}
                  onPointerLeave={() => setHoveredEntrance(null)}
                  onFocus={() => setHoveredEntrance(zone.entrance)}
                  onBlur={() => setHoveredEntrance(null)}
                  className={`pointer-events-auto absolute z-10 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-[13px] font-extrabold shadow-md transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                    hoveredEntrance === zone.entrance
                      ? "border-accent bg-accent text-accent-ink"
                      : "border-white bg-bg/80 text-white"
                  }`}
                >
                  {zone.entrance}
                </button>
              ))}
            </div>
          </figure>
          <div className="grid gap-2 sm:grid-cols-5" aria-label="Выбор подъезда">
            {yamburgLayout.entranceZones.map((zone) => (
              <button
                key={`entrance-${zone.entrance}`}
                type="button"
                onClick={() => chooseEntrance(zone.entrance)}
                onPointerEnter={() => setHoveredEntrance(zone.entrance)}
                onPointerLeave={() => setHoveredEntrance(null)}
                onFocus={() => setHoveredEntrance(zone.entrance)}
                onBlur={() => setHoveredEntrance(null)}
                className={`rounded-[3px] border px-4 py-3 text-[13px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${
                  hoveredEntrance === zone.entrance
                    ? "border-accent bg-accent text-accent-ink"
                    : "border-line bg-surface text-ink hover:border-accent/60"
                }`}
              >
                Подъезд {zone.entrance}
              </button>
            ))}
          </div>
          <p className="text-[12px] text-ink-secondary">
            Подъезды 1, 4 и 5 — этажи 2–9. Подъезды 2 и 3 — только 9-й этаж.
          </p>
        </>
      )}
    </div>
  );
}
