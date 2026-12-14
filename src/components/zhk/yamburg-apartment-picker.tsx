"use client";

import Image from "next/image";
import {
  type PointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import apartmentTemplates from "@/data/yamburg-apartment-templates.json";
import yamburgLayout from "@/data/yamburg-layout.json";
import type { Apartment } from "@/payload-types";

type SectionLayout = (typeof yamburgLayout.sections)[number];
type SectionPoint = SectionLayout["apartments"][number];
type ApartmentTemplate = (typeof apartmentTemplates)[number];

type EncodedMask = {
  h: number;
  runs: string;
};

type CachedMask = {
  entrance: number;
  pixels: Uint8Array;
};

type DisplayApartment = {
  apartmentNumber: number;
  index: number;
  template: ApartmentTemplate;
  status: Apartment["status"];
  price: number | null;
  pricePerSquareMeter: number | null;
};

const MASK_WIDTH = 700;
const PHONE_NUMBER = "+79531474885";

const templatesByKey = new Map(
  apartmentTemplates.map((template) => [
    `${template.section}-${template.templateNumber}`,
    template,
  ] as const),
);

const statusLabels: Record<Apartment["status"], string> = {
  "availability-unknown": "Наличие уточняется",
  available: "Свободна",
  reserved: "Забронирована",
  sold: "Продана",
};

function formatArea(value: number): string {
  return new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 2,
  }).format(value);
}

function formatPrice(value: number): string {
  return `${new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 0,
  }).format(value)} ₽`;
}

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

export function YamburgApartmentPicker({
  apartments,
}: {
  apartments: Apartment[];
}) {
  const [selectedEntrance, setSelectedEntrance] = useState<number | null>(null);
  const [selectedFloor, setSelectedFloor] = useState(2);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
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

  const savedApartments = useMemo(
    () => new Map(apartments.map((apartment) => [apartment.apartmentNumber, apartment])),
    [apartments],
  );

  const floorApartments = useMemo<DisplayApartment[]>(() => {
    if (!section) return [];

    return section.apartments.map((point, index) => {
      const template = templatesByKey.get(`${section.entrance}-${point.templateNumber}`);
      if (!template) {
        throw new Error(`Не найдена планировка подъезда ${section.entrance}, позиция ${point.templateNumber}.`);
      }

      const apartmentNumber =
        section.apartmentOffset + (selectedFloor - 2) * section.apartments.length + index + 1;
      const saved = savedApartments.get(apartmentNumber);

      return {
        apartmentNumber,
        index,
        template,
        status: saved?.status ?? "availability-unknown",
        price: saved?.price ?? null,
        pricePerSquareMeter: saved?.pricePerSquareMeter ?? null,
      };
    });
  }, [savedApartments, section, selectedFloor]);

  const activeHighlight = hoveredIndex ?? selectedIndex;
  const selectedApartment = selectedIndex === null
    ? null
    : floorApartments[selectedIndex] ?? null;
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
    <div className="flex flex-col gap-8">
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
                  if (index >= 0) setSelectedIndex(index);
                }}
              />
              {section.apartments.map((point, index) => {
                const apartmentNumber =
                  section.apartmentOffset +
                  (selectedFloor - 2) * section.apartments.length +
                  index +
                  1;
                return (
                  <button
                    key={`${point.templateNumber}-${index}`}
                    type="button"
                    aria-label={`Выбрать квартиру №${apartmentNumber}`}
                    aria-pressed={selectedIndex === index}
                    onClick={() => setSelectedIndex(index)}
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
                  </button>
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
              <button
                key={apartment.apartmentNumber}
                type="button"
                aria-pressed={selectedIndex === apartment.index}
                onClick={() => setSelectedIndex(apartment.index)}
                onPointerEnter={() => setHoveredIndex(apartment.index)}
                onPointerLeave={() => setHoveredIndex(null)}
                onFocus={() => setHoveredIndex(apartment.index)}
                onBlur={() => setHoveredIndex(null)}
                className={`flex items-center justify-between gap-4 rounded-[4px] border p-4 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${
                  selectedIndex === apartment.index
                    ? "border-accent bg-accent/10"
                    : "border-line bg-surface hover:border-accent/60"
                }`}
              >
                <span>
                  <span className="block text-[14px] font-bold">Квартира №{apartment.apartmentNumber}</span>
                  <span className="mt-1 block text-[12px] text-ink-secondary">
                    {apartment.template.rooms}-комн. · {formatArea(apartment.template.areaTotal)} м²
                  </span>
                </span>
                <span className="text-[11px] text-ink-secondary">{apartment.index + 1} из {floorApartments.length}</span>
              </button>
            ))}
          </div>

          {selectedApartment ? (
            <article
              className="grid gap-6 rounded-[4px] border border-line bg-surface p-5 md:grid-cols-[minmax(0,1fr)_minmax(280px,0.9fr)] md:p-7"
              aria-live="polite"
            >
              <div>
                <p className="text-[12px] font-bold uppercase tracking-wide text-accent">
                  Позиция {selectedApartment.index + 1}
                </p>
                <h4 className="mt-2 text-[20px] font-extrabold">
                  Квартира №{selectedApartment.apartmentNumber} · {selectedApartment.template.rooms}-комнатная
                </h4>
                <p className="mt-3 text-[13px] font-semibold text-ink-secondary">
                  Подъезд {section.entrance} · {selectedFloor} этаж
                </p>
                <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line pt-4 text-[13px]">
                  {[
                    ["Общая без лоджии", selectedApartment.template.areaTotal],
                    ["Жилая", selectedApartment.template.areaLiving],
                    ["Кухня", selectedApartment.template.areaKitchen],
                    ["Лоджия", selectedApartment.template.areaBalcony],
                    ["С учётом лоджии", selectedApartment.template.areaWithBalcony],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-ink-secondary">{label}</dt>
                      <dd className="mt-1 font-semibold">{formatArea(Number(value))} м²</dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-5 border-t border-line pt-4">
                  <p className="text-[12px] text-ink-secondary">Стоимость</p>
                  {selectedApartment.price !== null && selectedApartment.price > 0 ? (
                    <p className="mt-1 text-[18px] font-extrabold">{formatPrice(selectedApartment.price)}</p>
                  ) : (
                    <a
                      href={`tel:${PHONE_NUMBER}`}
                      className="mt-2 inline-flex rounded-[3px] bg-accent px-4 py-3 text-[13px] font-bold text-accent-ink transition-colors hover:bg-[#e3ac6c] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      Уточнить стоимость
                    </a>
                  )}
                  {selectedApartment.pricePerSquareMeter !== null &&
                  selectedApartment.pricePerSquareMeter > 0 ? (
                    <p className="mt-2 text-[12px] text-ink-secondary">
                      {formatPrice(selectedApartment.pricePerSquareMeter)} за м²
                    </p>
                  ) : null}
                </div>
                <p className="mt-4 text-[12px] font-semibold text-ink-secondary">
                  Статус: {statusLabels[selectedApartment.status]}
                </p>
              </div>
              <div className="relative flex min-h-[260px] items-center justify-center overflow-hidden rounded-[3px] bg-white">
                <Image
                  src={selectedApartment.template.planImage}
                  alt={`Планировка квартиры №${selectedApartment.apartmentNumber}`}
                  width={selectedApartment.template.planWidth}
                  height={selectedApartment.template.planHeight}
                  sizes="(max-width: 767px) 100vw, 45vw"
                  className="h-full max-h-[560px] w-full object-contain"
                />
              </div>
            </article>
          ) : null}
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
