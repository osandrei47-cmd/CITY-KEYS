export const offers = {
  report: ["Узнать стоимость квартиры", "Получить бесплатный отчёт"],
  review: ["Разбор объявления", "Получить разбор"],
  talk: ["Обсудить продажу", "Отправить заявку"],
} as const;
export type Offer = keyof typeof offers;
export type Field = {
  id: string;
  label: string;
  options?: string[];
  optional?: boolean;
  type?: string;
  hint?: string;
  max?: number;
};
export const steps = [
  "Где находится квартира?",
  "Какая у вас квартира?",
  "Когда хотите продать?",
  "Как с вами связаться?",
];
const link = {
  id: "link",
  label: "Ссылка на объявление",
  type: "url",
  hint: "https://…",
  max: 600,
};
const contact: Field[] = [
  { id: "name", label: "Имя", max: 70 },
  { id: "phone", label: "Телефон", type: "tel", hint: "+7 900 000-00-00" },
  {
    id: "messenger",
    label: "Куда написать",
    options: ["Telegram", "MAX", "WhatsApp"],
  },
  {
    id: "handle",
    label: "Контакт в мессенджере",
    optional: true,
    hint: "Если отличается от телефона",
  },
  {
    id: "comment",
    label: "Комментарий",
    type: "textarea",
    optional: true,
    max: 600,
  },
];
const report: Field[][] = [
  [
    { id: "town", label: "Населённый пункт", hint: "Кингисепп" },
    { id: "street", label: "Улица", hint: "Без номера квартиры" },
    { id: "house", label: "Дом и корпус", max: 24 },
  ],
  [
    {
      id: "rooms",
      label: "Комнаты",
      options: ["Студия", "1", "2", "3", "4", "5 и более"],
    },
    { id: "area", label: "Общая площадь, м²", type: "area" },
    { id: "floor", label: "Этаж", type: "floor" },
    { id: "floors", label: "Этажей в доме", type: "floor" },
    {
      id: "repair",
      label: "Состояние",
      options: ["Без отделки", "Нужен ремонт", "Можно жить", "Свежий ремонт"],
    },
    {
      id: "balcony",
      label: "Балкон или лоджия",
      options: ["Есть", "Нет"],
      optional: true,
    },
    { id: "kitchen", label: "Кухня, м²", type: "area", optional: true },
  ],
  [
    {
      id: "time",
      label: "Срок продажи",
      options: [
        "Как можно скорее",
        "В течение месяца",
        "До трёх месяцев",
        "До полугода",
        "Пока узнаю стоимость",
      ],
    },
    {
      id: "buy",
      label: "Покупка взамен",
      options: [
        "Новостройка",
        "Вторичное жильё",
        "Дом",
        "Не планирую",
        "Ещё решаю",
      ],
    },
    { id: "price", label: "Желаемая цена, ₽", optional: true, type: "price" },
    {
      id: "mortgage",
      label: "Есть ипотека?",
      options: ["Да", "Нет"],
      optional: true,
    },
    { ...link, optional: true },
  ],
  contact,
];
export const forms: Record<Offer, Field[][]> = {
  report,
  review: [[link, ...contact]],
  talk: [contact],
};
export type Values = Record<string, string>;
export function validate(fields: Field[], v: Values) {
  for (const f of fields) {
    const s = v[f.id]?.trim() || "";
    if (!s && f.optional) continue;
    const error = "Проверьте поле «" + f.label + "»";
    if (
      !s ||
      s.length > (f.max ?? 100) ||
      (f.options && !f.options.includes(s)) ||
      (f.type !== "textarea" && /[\r\n]/.test(s))
    )
      return error;
    if (
      f.type === "tel" &&
      !/^(?:\+?7|8)?\d{10}$/.test(s.replace(/[\s()-]/g, ""))
    )
      return "Укажите российский номер телефона с кодом оператора.";
    if (f.type === "url") {
      try {
        const u = new URL(s);
        if (
          !["https:", "http:"].includes(u.protocol) ||
          !u.hostname.includes(".") ||
          u.username ||
          u.password
        )
          return error;
      } catch {
        return error;
      }
    }
    if (f.type === "floor" && !/^[1-9]\d{0,2}$/.test(s)) return error;
    if (
      f.type === "area" &&
      (!/^\d{1,4}([.,]\d{1,2})?$/.test(s) || Number(s.replace(",", ".")) <= 0)
    )
      return error;
    if (f.type === "price" && !/^[1-9]\d{0,11}$/.test(s.replace(/\s/g, "")))
      return error;
  }
  if (fields.some((f) => f.id === "floor")) {
    if (+v.floor > +v.floors) return "Этаж квартиры выше этажности дома.";
    if (
      v.kitchen &&
      Number(v.kitchen.replace(",", ".")) > Number(v.area.replace(",", "."))
    )
      return "Площадь кухни превышает общую площадь.";
  }
}
export function sellerData(input: unknown) {
  if (
    !input ||
    typeof input !== "object" ||
    !("offer" in input) ||
    !("consent" in input) ||
    input.consent !== true
  )
    return;
  const kind = input.offer;
  if (kind !== "report" && kind !== "review" && kind !== "talk") return;
  const fields = forms[kind].flat();
  const v: Values = {};
  for (const { id } of fields) {
    const value = (input as Record<string, unknown>)[id];
    if (value !== undefined && typeof value !== "string") return;
    v[id] = value?.trim() || "";
  }
  if (validate(fields, v)) return;
  return {
    name: v.name,
    phone: v.phone,
    source: ("seller-" + kind) as `seller-${Offer}`,
    consentGiven: true,
    dealStage: "new-lead" as const,
    reportStatus: kind === "report" ? ("pending" as const) : undefined,
    message: [
      offers[kind][0],
      ...fields
        .filter((f) => !["name", "phone"].includes(f.id) && v[f.id])
        .map((f) => f.label + ": " + v[f.id]),
      ...(!v.handle ? ["Контакт в мессенджере совпадает с телефоном"] : []),
    ].join("\n"),
  };
}
