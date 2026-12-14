import { getPayloadClient } from "@/lib/payload-client";
import { SITE_URL } from "@/lib/feed/constants";
import { formatArea, units } from "@/lib/yamburg-units";

function fail(error: string, status = 400) {
  return Response.json({ success: false, error }, { status });
}

export async function POST(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return fail("Неверный формат запроса.", 415);
  }
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return fail("Некорректный запрос.");
  if (body.honeypot) return Response.json({ success: true });

  const unit = units.find(item => item.apartmentNumber === body.apartmentNumber);
  if (!unit) return fail("Квартира не найдена.", 404);
  if (body.consentGiven !== true) return fail("Подтвердите согласие на обработку данных.");

  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!/^[\p{L}\p{M} .’'-]{1,80}$/u.test(name) || !/\p{L}/u.test(name)) {
    return fail("Проверьте имя.");
  }
  const raw = typeof body.phone === "string" ? body.phone.trim() : "";
  const digits = raw.replace(/\D/g, "");
  if (!/^\+?[\d ()-]{10,30}$/.test(raw) || !/^[78]?\d{10}$/.test(digits)) {
    return fail("Укажите телефон в формате +7 (___) ___-__-__.");
  }
  const phone = "+7" + digits.slice(-10);
  const { apartmentNumber, entrance, floor, template, path } = unit;
  try {
    const payload = await getPayloadClient();
    const { docs: [complex] } = await payload.find({
      collection: "residential-complexes", limit: 1, depth: 0,
      where: { slug: { equals: "yamburg" }, isPublished: { equals: true } },
    });
    if (!complex) return fail("Запись на просмотр закрыта.", 404);
    const { docs: [saved] } = await payload.find({
      collection: "apartments", limit: 1, depth: 0,
      where: { residentialComplex: { equals: complex.id }, apartmentNumber: { equals: apartmentNumber } },
    });
    if (saved?.status === "sold" || saved?.status === "reserved") {
      return fail("Эта квартира уже продана или забронирована. Выберите другую квартиру.", 409);
    }
    await payload.create({
      collection: "leads",
      data: {
        name, phone, consentGiven: true, source: "katalog-obyekt", dealStage: "new-lead",
        message: [
          `Заявка на просмотр квартиры №${apartmentNumber} в ЖК «Ямбург», корпус 4`,
          `Подъезд ${entrance}, этаж ${floor}, комнат: ${template.rooms}, площадь без лоджии: ${formatArea(template.areaTotal)} м²`,
          `Планировка: ${SITE_URL}${path}`,
        ].join("\n"),
      },
    });
    return Response.json({ success: true });
  } catch {
    console.error("[yamburg-viewing] Не удалось сохранить заявку на просмотр");
    return fail("Не удалось отправить заявку. Попробуйте ещё раз или позвоните нам.", 503);
  }
}
