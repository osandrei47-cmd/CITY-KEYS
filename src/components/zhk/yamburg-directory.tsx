import Link from "next/link";
import { JsonLd } from "@/components/seo/json-ld";
import { SITE_URL } from "@/lib/feed/constants";
import { formatArea, units } from "@/lib/yamburg-units";

const url = SITE_URL + "/zhk/yamburg";
const address = {
  "@type": "PostalAddress",
  addressCountry: "RU",
  addressRegion: "Ленинградская область",
  addressLocality: "Кингисепп",
  streetAddress: "улица Воровского, дом 50, корпус 4",
};
const building = {
  "@type": "ApartmentComplex",
  "@id": url + "#building",
  name: "ЖК «Ямбург», корпус 4",
  address,
  url,
};

export function ApartmentData({ unit }: { unit: (typeof units)[number] }) {
  const { apartmentNumber, floor, template, path } = unit;
  return (
    <JsonLd data={{
      "@context": "https://schema.org",
      "@type": "Apartment",
      name: `Квартира №${apartmentNumber} в ЖК «Ямбург», корпус 4`,
      url: SITE_URL + path,
      image: SITE_URL + template.planImage,
      containedInPlace: building,
      address,
      floorLevel: String(floor),
      numberOfRooms: template.rooms,
      floorSize: { "@type": "QuantitativeValue", value: template.areaTotal, unitCode: "MTK" },
    }} />
  );
}

const roomTypes = ["Однокомнатные", "Двухкомнатные", "Трёхкомнатные"];

export function ApartmentDirectory() {
  return (
    <div className="mt-10">
      <JsonLd data={{
        "@context": "https://schema.org",
        ...building,
        image: SITE_URL + "/images/yamburg/gallery/aerial.webp",
      }} />
      <h3 className="text-xl font-extrabold">Квартиры по количеству комнат</h3>
      <p className="mb-4 mt-2 text-sm leading-relaxed text-ink-secondary">
        Площадь указана без лоджии. Откройте нужную группу и выберите номер квартиры,
        чтобы посмотреть планировку, цену и статус.
      </p>
      {roomTypes.map((label, index) => {
        const group = units.filter(unit => unit.template.rooms === index + 1);
        const sizes = group.map(unit => unit.template.areaTotal);
        return (
          <details key={label} className="border-b border-line">
            <summary className="cursor-pointer py-4 font-bold hover:text-accent">
              {label} квартиры
              <span className="ml-3 inline-block text-sm font-medium text-ink-secondary">
                {formatArea(Math.min(...sizes))}–{formatArea(Math.max(...sizes))} м²
              </span>
            </summary>
            {Array.from(new Set(group.map(unit => unit.entrance))).map(entrance => (
              <div key={entrance} className="mb-5">
                <h4 className="mb-2 text-sm font-bold">Подъезд {entrance}</h4>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {group.filter(unit => unit.entrance === entrance).map(unit => (
                    <Link key={unit.path} href={unit.path} prefetch={false}
                      className="rounded border border-line bg-surface px-3 py-3 text-sm hover:border-accent">
                      <strong>Квартира №{unit.apartmentNumber}</strong> · {unit.floor} этаж · {formatArea(unit.template.areaTotal)} м²
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </details>
        );
      })}
      <h3 className="mb-4 mt-10 text-xl font-extrabold">Вопросы о корпусе 4</h3>
      <dl className="grid gap-5 text-sm leading-relaxed md:grid-cols-2">
        <div>
          <dt className="font-bold">Где находится корпус 4 ЖК «Ямбург»?</dt>
          <dd className="mt-1 text-ink-secondary">Ленинградская область, Кингисепп, ул. Воровского, д. 50, корпус 4. <a className="underline" href="#location">Показать на карте</a></dd>
        </div>
        <div>
          <dt className="font-bold">Какие этажи можно посмотреть?</dt>
          <dd className="mt-1 text-ink-secondary">В подъездах 1, 4 и 5 представлены этажи со 2-го по 9-й. В подъездах 2 и 3 квартиры на этажах со 2-го по 8-й проданы, поэтому в подборе остался 9-й этаж.</dd>
        </div>
        <div>
          <dt className="font-bold">Как узнать цену и наличие квартиры?</dt>
          <dd className="mt-1 text-ink-secondary">В карточке квартиры указаны статус и подтверждённые цены, если они уже известны. Если цены нет, нажмите «Уточнить стоимость», чтобы позвонить в CITY KEYS.</dd>
        </div>
        <div>
          <dt className="font-bold">Как записаться на просмотр?</dt>
          <dd className="mt-1 text-ink-secondary">В карточке нажмите «Записаться на просмотр» и оставьте имя и телефон. Агент уточнит наличие и согласует время. Для проданных и забронированных квартир запись закрыта.</dd>
        </div>
      </dl>
    </div>
  );
}
