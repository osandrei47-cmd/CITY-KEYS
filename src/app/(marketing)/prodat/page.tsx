import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Container } from "@/components/layout/container";
import { buildCanonical, buildOpenGraph, buildTwitter } from "@/lib/seo";
import { Documents, LastReportButton, PrintButton, RequestButton } from "./actions";
import "./seller.css";

const title = "Продать квартиру в Кингисеппе — узнать стоимость | CITY KEYS";
const description =
  "Андрей Осипов подготовит бесплатный отчёт о стоимости вашей квартиры в Кингисеппе. Сравнение цен, разбор объявления и список документов для продажи.";
const path = "/prodat";
const image = {
  url: "/images/andrey-desk-laptop.JPG",
  width: 4176,
  height: 2784,
  alt: "Андрей Осипов, CITY KEYS",
};
export const metadata: Metadata = {
  title,
  description,
  alternates: buildCanonical(path),
  openGraph: buildOpenGraph({ title, description, path, image }),
  twitter: buildTwitter({ title, description, image }),
};
const faq = [
  [
    "Сколько стоит отчёт?",
    "Отчёт бесплатный. Вы сами решаете, нужна ли помощь с продажей. Стоимость сопровождения согласуем отдельно до начала работы.",
  ],
  [
    "Подойдёт ли отчёт для ипотеки?",
    "Это консультационный обзор рынка для продавца. Если банк запрашивает официальный отчёт об оценке, уточните у него требования к оценщику.",
  ],
  [
    "Как быстро удастся продать квартиру?",
    "Срок зависит от цены, состояния квартиры и спроса в вашем районе. В отчёте я объясню, как выбор стартовой цены может повлиять на срок продажи.",
  ],
  [
    "Можно ли одновременно продать квартиру и купить другую?",
    "Да. В заявке укажите, что планируете покупку. Обсудим бюджет, порядок расчётов и сроки передачи ключей по обеим сделкам.",
  ],
  [
    "Я живу в другом городе. С чего начать?",
    "Укажите адрес дома и характеристики квартиры. Для предварительного разбора достаточно этих данных. Отдельно согласуем показы и ваше участие в сделке.",
  ],
];
export default function Sell() {
  return (
    <article className="seller">
      <section className="sell-hero no-print">
        <Image
          src={image.url}
          alt={image.alt}
          fill
          priority
          sizes="(min-width: 960px) 60vw, 100vw"
        />
        <Container className="relative z-10">
          <p className="sell-tag">CITY KEYS &nbsp; / &nbsp; Кингисепп</p>
          <h1>
            За сколько можно продать <span>вашу квартиру?</span>
          </h1>
          <p className="sell-intro">
            Сравню вашу квартиру с похожими предложениями, объясню, с какой цены
            начать, и отправлю персональный отчёт в удобный мессенджер.
          </p>
          <div className="sell-row">
            <RequestButton />
            <RequestButton offer="talk" secondary />
          </div>
          <p className="mt-4 text-sm text-ink-secondary">
            Бесплатно · Без обязательств · Отчёт готовит Андрей Осипов
          </p>
        </Container>
      </section>
      <Container>
        <section id="sell-report" className="sell-section sell-grid">
          <div>
            <p className="sell-tag">01 &nbsp; / &nbsp; Персональный отчёт</p>
            <h2>Как выбрать цену для объявления</h2>
            <p>
              Посмотрю, с какими квартирами покупатели будут сравнивать вашу.
              Учту этаж, ремонт, площадь и расположение дома. Если по району
              есть данные о сделках, отдельно сравню их с ценами в объявлениях.
            </p>
            <p>
              В отчёте отмечу, что стоит исправить перед съёмкой, какой запас
              оставить на торг и когда пересмотреть цену.
            </p>
            <div className="no-print">
              <RequestButton label="Получить свой отчёт" />
            </div>
          </div>
          <div className="sell-paper">
            <div className="flex justify-between gap-2 text-xs font-bold tracking-widest">
              <span>CITY | KEYS</span>
              <span>ПРИМЕР ОТЧЁТА</span>
            </div>
            <h3>Двухкомнатная квартира</h3>
            <p>54 м² · 4 этаж из 9 · Кингисепп</p>
            {[
              ["Быстрая продажа", "5 200 000", "78%"],
              ["Рекомендуемый старт", "5 500 000", "89%"],
              ["С запасом на торг", "5 750 000", "97%"],
            ].map(([label, price, w], i) => (
              <div className="sell-bar" key={label}>
                <div>
                  {label}
                  <b>{price} ₽</b>
                </div>
                <div>
                  <i
                    style={{
                      width: w,
                      background: i === 1 ? "#ab6526" : "#b9b6ae",
                    }}
                  />
                </div>
              </div>
            ))}
            <p>
              Цифры условные. Для примера выбрана средняя цена старта, чтобы
              привлечь покупателей и оставить место для переговоров.
            </p>
            <PrintButton part="report" />
          </div>
        </section>
        <section className="sell-section no-print">
          <p className="sell-tag">02 &nbsp; / &nbsp; Сопровождение</p>
          <h2>От первого показа до передачи ключей</h2>
          <div className="grid gap-7 md:grid-cols-3">
            {[
              [
                "До публикации",
                "Проверим документы, выберем цену и подготовим квартиру к съёмке. Покажем планировку и детали, которые важны покупателю.",
              ],
              [
                "Поиск покупателя",
                "Размещу объявление, отвечу на звонки и организую показы. Обсудим предложения и условия торга.",
              ],
              [
                "Выход на сделку",
                "Согласуем договор, расчёты и дату освобождения квартиры. Пройдём регистрацию и оформим передачу ключей.",
              ],
            ].map(([name, copy]) => (
              <div key={name} className="border-t border-accent pt-5">
                <h3>{name}</h3>
                <p>{copy}</p>
              </div>
            ))}
          </div>
          <div className="sell-panel sell-row justify-between mt-8">
            <div>
              <h3>Объявление есть, а звонков мало?</h3>
              <p className="max-w-xl">
                Пришлите ссылку. Посмотрю на цену, первое фото и описание
                глазами покупателя и подскажу, что изменить.
              </p>
            </div>
            <RequestButton offer="review" label="Получить разбор объявления" />
          </div>
        </section>
        <section className="sell-section" id="sell-docs">
          <p className="sell-tag">03 &nbsp; / &nbsp; CITY KEYS</p>
          <h2>Документы для продажи квартиры</h2>
          <Documents />
        </section>
        <section className="sell-section sell-grid no-print">
          <div>
            <p className="sell-tag">04 &nbsp; / &nbsp; Вопросы продавцов</p>
            <h2>Перед продажей</h2>
            {faq.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
          <div className="sell-panel">
            <div className="flex items-center gap-4 mb-8">
              <Image
                src="/images/andrey-blue-building.jpg"
                alt=""
                width={72}
                height={72}
                className="rounded-full object-cover size-18"
              />
              <Link href="/andrey-osipov">Андрей Осипов</Link>
            </div>
            <blockquote>
              «На расстоянии этот добрый, отзывчивый и, главное, грамотный
              специалист помог мне продать квартиру в Кингисеппе».
            </blockquote>
            <p>
              Марина С. · Яндекс · <Link href="/otzyvy">Все отзывы</Link>
            </p>
            <RequestButton offer="talk" secondary />
          </div>
        </section>
        <LastReportButton />
      </Container>
    </article>
  );
}
