import type { Lead } from "@/payload-types";
import { LEAD_SOURCE_LABELS } from "@/lib/lead-sources";

export function messengerLeadText(lead: Lead) {
  // Не пересылаем в мессенджеры контакты клиента и произвольный текст из формы.
  const apartment = lead.source === "katalog-obyekt"
    && lead.message?.match(/^Заявка на просмотр квартиры №(\d{1,4}) в ЖК «Ямбург», корпус 4\n/);
  const source = apartment
    ? `ЖК «Ямбург», корпус 4 · квартира №${apartment[1]}`
    : LEAD_SOURCE_LABELS[lead.source] ?? "Сайт";
  return [
    `CITY KEYS · Новая заявка №${lead.id}`,
    source,
    `https://city-keys.ru/staff-x7k2/collections/leads/${lead.id}`,
  ].join("\n");
}
