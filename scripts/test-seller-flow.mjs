// Node 24. No network, database or production credentials are used.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

const records = [],
  notifications = [];
const client = {
  create: async ({ collection, data }) => {
    assert.equal(collection, "leads");
    const doc = { ...data, id: records.length + 1 };
    for (const hook of Leads.hooks.beforeChange)
      await hook({ data: doc, req: {} });
    records.push(doc);
    for (const hook of Leads.hooks.afterChange)
      await hook({ doc, operation: "create" });
    return doc;
  },
};
export const getPayloadClient = async () => client;
export const sendLeadNotification = async () => {};
export const sendLeadTelegram = async () => {
  notifications.push("Unexpected Telegram");
};
export const sendLeadMax = async (lead) => {
  notifications.push(messengerLeadText(lead));
};

const fake = new Set([
  "payload-client",
  "send-lead-max",
  "send-lead-email",
  "send-lead-telegram",
]);
const hooks = registerHooks({
  resolve(spec, ctx, next) {
    if (!spec.startsWith("@/lib/")) return next(spec, ctx);
    const name = spec.slice(6);
    return {
      shortCircuit: true,
      url: fake.has(name)
        ? import.meta.url
        : new URL("../src/lib/" + name + ".ts", import.meta.url).href,
    };
  },
});
let Leads, messengerLeadText;
test("Форма → коллекция Leads → уведомление MAX (локально)", async () => {
  ({ Leads } = await import("../src/collections/Leads.ts"));
  ({ messengerLeadText } = await import("../src/lib/messenger-lead-text.ts"));
  const { POST } = await import("../src/app/api/seller/route.ts");
  hooks.deregister();
  process.env.MAX_BOT_TOKEN = "fake";
  process.env.MAX_USER_ID = "1";
  const input = {
    name: "Тест",
    phone: "+70000000000",
    consent: true,
    messenger: "MAX",
    town: "Кингисепп",
    street: "Примерная",
    house: "1",
    rooms: "2",
    area: "54,3",
    floor: "4",
    floors: "9",
    repair: "Можно жить",
    time: "До трёх месяцев",
    buy: "Дом",
  };
  const submit = (body) =>
    POST(
      new Request("http://localhost/api/seller", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    );
  for (const [offer, extra, label, detail] of [
    ["report", {}, "отчёт о стоимости", "54,3"],
    [
      "review",
      { link: "https://example.com/1" },
      "разбор объявления",
      "example.com/1",
    ],
    ["talk", {}, "консультация", "MAX"],
    [
      "talk",
      { comment: "Подготовка договора купли-продажи" },
      "консультация",
      "Подготовка договора",
    ],
  ]) {
    const res = await submit({ ...input, offer, ...extra });
    assert.equal(res.status, 200);
    const lead = records.at(-1),
      notice = notifications.at(-1);
    assert.equal(lead.source, "seller-" + offer);
    assert.equal(lead.dealStage, "new-lead");
    assert.ok(lead.consentDate && lead.message.includes(detail));
    assert.equal(lead.reportStatus, offer === "report" ? "pending" : undefined);
    assert.ok(notice.includes(label) && notice.endsWith("/leads/" + lead.id));
    for (const value of [input.name, input.phone, input.street, lead.message])
      assert.ok(!notice.includes(value));
    console.log(notice.split("\n")[1], "OK");
  }
  assert.equal(
    (await submit({ ...input, offer: "talk", consent: false })).status,
    400,
  );
  assert.equal(records.length, 4);
  assert.equal(notifications.length, 4);
});
