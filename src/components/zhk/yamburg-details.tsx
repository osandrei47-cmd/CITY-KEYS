import { Section } from "@/components/layout/section";
import { Eyebrow } from "@/components/ui/eyebrow";
import { Button } from "@/components/ui/button";
import { PhotoLightbox } from "@/components/ui/photo-lightbox";

const photos = [
  ["aerial", "ЖК «Ямбург», корпус 4 — вид сверху на фасад и парковку"],
  ["parking", "Парковочные места вдоль дома на улице Воровского"],
  ["facade", "Остеклённые лоджии корпуса 4"],
  ["rear", "Обратная сторона корпуса 4 с высоты"],
  ["neighborhood", "Общий вид ЖК «Ямбург» и соседних улиц"],
].map(([id, alt]) => ({ id, alt, url: `/images/yamburg/gallery/${id}.webp` }));

export function YamburgGallery() {
  return (
    <Section id="photos" className="scroll-mt-14">
      <Eyebrow>Фотогалерея · Сентябрь 2026</Eyebrow>
      <h2 className="mb-6 mt-3 text-2xl font-extrabold">Корпус 4 и территория ЖК</h2>
      <PhotoLightbox
        photos={photos}
        containerClassName="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3"
        itemClassName="aspect-[4/3] first:col-span-2 first:aspect-video md:first:row-span-2 md:first:aspect-auto"
        sizes="(min-width: 1200px) 560px, (min-width: 768px) 50vw, 100vw"
        fallbackAlt="ЖК «Ямбург», корпус 4"
      />
    </Section>
  );
}

// Примерный центр корпуса по аэросъёмке.
const lat = 59.3818;
const lon = 28.6221;
const bounds = [lon - 0.0034, lat - 0.0019, lon + 0.0034, lat + 0.0019]
  .map(value => value.toFixed(5)).join(",");
const mapQuery = new URLSearchParams({ bbox: bounds, layer: "mapnik", marker: `${lat},${lon}` });
const yandex = `https://yandex.ru/maps/?ll=${lon},${lat}&z=17&pt=${lon},${lat},pm2rdm`;

export function YamburgMap() {
  return (
    <Section id="location" className="scroll-mt-14">
      <div className="grid items-center gap-7 md:grid-cols-[1fr_2fr]">
        <div>
          <Eyebrow>Расположение</Eyebrow>
          <h2 className="mt-3 text-2xl font-extrabold">Как добраться</h2>
          <p className="mt-4 font-semibold">Кингисепп, ул. Воровского, 50, корпус 4</p>
          <p className="mb-6 mt-2 text-sm leading-relaxed text-ink-secondary">
            Метка показывает примерное расположение дома. Подъезд можно выбрать на схеме фасада.
          </p>
          <Button href={yandex}>Открыть в Яндекс Картах ↗</Button>
        </div>
        <iframe
          title="ЖК «Ямбург», корпус 4 на карте Кингисеппа"
          src={`https://www.openstreetmap.org/export/embed.html?${mapQuery}`}
          className="h-[320px] w-full rounded-[4px] border border-line md:h-[420px]"
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
    </Section>
  );
}
