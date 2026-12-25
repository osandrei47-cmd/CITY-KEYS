"use client";
import { useState, useRef, useEffect } from "react";
import { ArrowUpRight, X, Printer } from "lucide-react";
import {
  forms,
  steps,
  validate,
  offers,
  type Offer,
  type Values,
} from "@/lib/seller";

function goal(name: string) {
  window.dispatchEvent(new CustomEvent("city-keys:seller", { detail: name }));
}
export function LastReportButton() {
  const [pastReport, setPastReport] = useState(false);
  useEffect(() => {
    const offer = document.querySelector("#sell-report .sell-primary");
    if (!offer) return;
    const update = () => setPastReport(offer.getBoundingClientRect().bottom <= 0);
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  return (
    <div className="sell-last no-print" data-sticky={pastReport}>
      <RequestButton />
    </div>
  );
}

export function RequestButton({
  offer = "report",
  secondary = false,
  topic,
  label,
}: {
  offer?: Offer;
  secondary?: boolean;
  topic?: string;
  label?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(0),
    [values, setValues] = useState<Values>({}),
    [consent, agree] = useState(false),
    [busy, setBusy] = useState(false),
    [done, finish] = useState(false),
    [error, setError] = useState("");
  const groups = forms[offer],
    last = step === groups.length - 1;
  function move(next: number) {
    setError("");
    setStep(next);
    requestAnimationFrame(() => {
      ref.current?.scrollTo(0, 0);
      ref.current?.querySelector("h2")?.focus();
    });
  }
  return (
    <>
      <button
        className={secondary ? "sell-secondary" : "sell-primary"}
        onClick={() => {
          if (done) {
            finish(false);
            move(0);
          }
          ref.current?.showModal();
          goal(offer + "_open");
        }}
      >
        {label || offers[offer][0]}
        <ArrowUpRight size={18} />
      </button>
      <dialog
        ref={ref}
        aria-label={topic || offers[offer][0]}
        className="sell-dialog"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <button
          className="absolute right-4 top-4 p-2"
          aria-label="Закрыть"
          disabled={busy}
          onClick={() => ref.current?.close()}
        >
          <X />
        </button>
        {done ? (
          <div role="status">
            <p className="sell-tag">CITY KEYS</p>
            <h2>Заявка принята</h2>
            <p>
              {offer === "report"
                ? "Я подготовлю отчёт и отправлю его"
                : "Я свяжусь с вами"}{" "}
              в {values.messenger}. Андрей Осипов
            </p>
            <button
              className="sell-secondary mt-6"
              onClick={() => {
                finish(false);
                move(0);
                setValues({});
                ref.current?.close();
              }}
            >
              Готово
            </button>
          </div>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              const problem = validate(groups[step], values);
              if (problem) return setError(problem);
              if (!last) return move(step + 1);
              if (!consent)
                return setError("Подтвердите согласие на обработку данных.");
              setBusy(true);
              setError("");
              try {
                const res = await fetch("/api/seller", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    ...values,
                    offer,
                    consent,
                    comment: topic
                      ? [topic, values.comment].filter(Boolean).join("\n")
                      : values.comment,
                  }),
                });
                if (!res.ok || !(await res.json()).success) throw Error();
                finish(true);
                agree(false);
                setValues({ messenger: values.messenger });
                goal(offer + "_sent");
              } catch {
                setError(
                  "Не удалось подтвердить отправку. Попробуйте ещё раз или свяжитесь через раздел «Контакты».",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            <p className="sell-tag">
              {offer === "report"
                ? "Отчёт · Шаг " + (step + 1) + " из 4"
                : "CITY KEYS"}
            </p>
            <h2 tabIndex={-1}>
              {offer === "report" ? steps[step] : topic || offers[offer][0]}
            </h2>
            {offer === "report" && (
              <progress
                value={step + 1}
                max={4}
                className="w-full h-1 mb-4 accent-accent"
              />
            )}
            <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
              <input
                hidden
                tabIndex={-1}
                autoComplete="off"
                name="website"
                onChange={(e) =>
                  setValues({ ...values, website: e.target.value })
                }
              />
              {groups[step].map((f) => {
                const props = {
                  name: f.id,
                  required: !f.optional,
                  value: values[f.id] || "",
                  onChange: (
                    e: React.ChangeEvent<
                      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
                    >,
                  ) => {
                    setValues({ ...values, [f.id]: e.target.value });
                    setError("");
                  },
                };
                return (
                  <label
                    key={f.id}
                    className={
                      ["link", "comment", "town", "kitchen"].includes(f.id)
                        ? "sm:col-span-2"
                        : ""
                    }
                  >
                    {f.label}
                    {f.optional ? "" : " *"}
                    {f.options ? (
                      <select {...props}>
                        <option value="">Выберите</option>
                        {f.options.map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                    ) : f.type === "textarea" ? (
                      <textarea {...props} rows={2} maxLength={topic && f.max ? f.max - topic.length - 1 : f.max} />
                    ) : (
                      <input
                        {...props}
                        type={
                          f.type === "url" || f.type === "tel" ? f.type : "text"
                        }
                        placeholder={f.hint}
                        autoComplete={
                          f.id === "phone"
                            ? "tel"
                            : f.id === "name"
                              ? "name"
                              : "off"
                        }
                        inputMode={
                          f.type === "area"
                            ? "decimal"
                            : f.type === "floor" || f.type === "price"
                              ? "numeric"
                              : undefined
                        }
                        maxLength={f.max ?? 100}
                      />
                    )}
                  </label>
                );
              })}
            </fieldset>
            {last && (
              <>
                <p className="text-sm my-4">
                  Если контакт не указан, напишу по номеру телефона. Проверьте,
                  что вас можно найти в выбранном мессенджере.
                </p>
                <label className="block text-sm">
                  <input
                    type="checkbox"
                    required
                    checked={consent}
                    disabled={busy}
                    onChange={(e) => agree(e.target.checked)}
                  />{" "}
                  Даю{" "}
                  <a href="/personal-data-consent" target="_blank">
                    согласие на обработку персональных данных
                  </a>{" "}
                  и принимаю{" "}
                  <a href="/privacy-policy" target="_blank">
                    политику конфиденциальности
                  </a>
                  .
                </label>
              </>
            )}
            {error && (
              <p role="alert" className="mt-4 text-red-300">
                {error} <a href="/kontakty">Контакты</a>
              </p>
            )}
            <div className="flex flex-wrap gap-3 mt-6">
              {step > 0 && (
                <button
                  type="button"
                  className="sell-secondary"
                  disabled={busy}
                  onClick={() => move(step - 1)}
                >
                  Назад
                </button>
              )}
              <button type="submit" className="sell-primary" disabled={busy}>
                {busy ? "Отправляем…" : last ? offers[offer][1] : "Далее"}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
const situations = [
  [
    "Купили в браке",
    "Уточните, потребуется ли нотариальное согласие супруга. Подготовьте брачный договор, если он есть.",
  ],
  [
    "Есть детские доли",
    "Заранее обсудите условия продажи с органом опеки и нотариусом. Уточните пакет для предварительного разрешения.",
  ],
  [
    "Квартира в ипотеке",
    "Запросите у банка остаток долга и порядок продажи квартиры с обременением.",
  ],
  [
    "Был маткапитал",
    "Проверьте документы о выделении долей членам семьи и актуальные сведения ЕГРН.",
  ],
  ["Получили в наследство", "Подготовьте свидетельство о праве на наследство."],
  [
    "Несколько владельцев",
    "Проверьте состав участников сделки. Если продаёте только долю, обсудите с нотариусом уведомление совладельцев.",
  ],
  [
    "Действует представитель",
    "Проверьте срок и объём полномочий в доверенности.",
  ],
  [
    "Была перепланировка",
    "Сравните план с фактической планировкой и соберите документы о согласовании.",
  ],
];
export function PrintButton({ part }: { part: "report" | "docs" }) {
  return (
    <button
      className="sell-secondary no-print"
      onClick={() => {
        document.body.dataset.sellPrint = part;
        window.print();
      }}
    >
      <Printer size={17} />
      Печать / Сохранить PDF
    </button>
  );
}
export function Documents() {
  const [selected, set] = useState<string[]>([]);
  return (
    <div className="sell-docs">
      <div className="no-print">
        <p>
          Отметьте, что относится к вашей квартире. Список обновится. Данные
          останутся на этом устройстве.
        </p>
        {situations.map(([name]) => (
          <label key={name}>
            <input
              type="checkbox"
              checked={selected.includes(name)}
              onChange={(e) =>
                set(
                  e.target.checked
                    ? [...selected, name]
                    : selected.filter((s) => s !== name),
                )
              }
            />
            {name}
          </label>
        ))}
      </div>
      <div className="sell-panel" aria-live="polite">
        <h3>Что подготовить к продаже</h3>
        <ul>
          <li>Паспорта собственников.</li>
          <li>
            Документ, по которому получили квартиру. Например, договор
            купли-продажи или дарения.
          </li>
          <li>Выписку из ЕГРН для проверки собственников и обременений.</li>
        </ul>
        <h3>Для покупателя или банка</h3>
        <p>Могут потребоваться дополнительные документы по запросу.</p>
        {selected.length > 0 && (
          <>
            <h3>Для вашей ситуации</h3>
            <ul>
              {situations
                .filter(([name]) => selected.includes(name))
                .map(([name, item]) => (
                  <li key={name}>
                    <b>{name}.</b> {item}
                  </li>
                ))}
            </ul>
          </>
        )}
        <div className="sell-contract">
          <h3>Договор купли-продажи</h3>
          <p>К сделке необходимо подготовить проект договора купли-продажи.</p>
          <p>
            В CITY KEYS можно отдельно заказать подготовку договора. Составим
            проект с учётом условий вашей сделки, внесём согласованные правки
            и подготовим финальную версию для подписания.
          </p>
          <div className="no-print">
            <RequestButton
              offer="talk"
              topic="Подготовка договора купли-продажи"
              label="Узнать стоимость договора"
            />
          </div>
        </div>
        <PrintButton part="docs" />
      </div>
    </div>
  );
}
