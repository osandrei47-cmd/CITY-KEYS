import apartmentTemplates from "@/data/yamburg-apartment-templates.json";
import yamburgLayout from "@/data/yamburg-layout.json";
import type { Apartment } from "@/payload-types";

const templatesByKey = new Map(
  apartmentTemplates.map((template) => [
    `${template.section}-${template.templateNumber}`,
    template,
  ] as const),
);

export type Offer = Pick<Apartment, "status" | "price" | "pricePerSquareMeter">;
export type Offers = Partial<Record<number, Offer>>;

export const statusLabels: Record<Apartment["status"], string> = {
  "availability-unknown": "Наличие уточняется",
  available: "Свободна",
  reserved: "Забронирована",
  sold: "Продана",
};

export function formatArea(value: number): string {
  return new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatPrice(value: number): string {
  return `${new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 0,
  }).format(value)} ₽`;
}

export const units = yamburgLayout.sections.flatMap(section =>
  section.floors.flatMap(floor =>
    section.apartments.map((point, index) => {
      const template = templatesByKey.get(`${section.entrance}-${point.templateNumber}`);
      if (!template) throw new Error("Не найдена планировка квартиры");
      const apartmentNumber = section.apartmentOffset + (floor - 2) * section.apartments.length + index + 1;
      return {
        entrance: section.entrance, floor, index, template, apartmentNumber,
        path: `/zhk/yamburg/kvartira-${apartmentNumber}`,
        back: `/zhk/yamburg?unit=${apartmentNumber}#floor-plan`,
      };
    }),
  ),
);
