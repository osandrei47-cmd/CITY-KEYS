import { request } from "node:https";
import type { Lead } from "@/payload-types";
import { messengerLeadText } from "@/lib/messenger-lead-text";

export async function sendLeadTelegram(lead: Lead): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chat = process.env.TELEGRAM_CHAT_ID?.trim();
  if (!token && !chat) return;
  if (!token || !/^\d+:[\w-]+$/.test(token) || !chat || !/^[1-9]\d{0,15}$/.test(chat)) {
    throw new Error("Проверьте настройки личного чата Telegram");
  }

  // Не передаём URL с токеном в журналы fetch Next.js.
  await new Promise<void>((resolve, reject) => {
    const req = request({
      hostname: "api.telegram.org",
      path: `/bot${token}/sendMessage`,
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(6000),
    }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", chunk => { body += chunk; });
      res.on("error", () => reject(new Error("Ошибка чтения ответа Telegram")));
      res.on("end", () => {
        try {
          if (res.statusCode === 200 && JSON.parse(body).ok === true) return resolve();
        } catch { /* Ответ может содержать личные данные, не логируем его. */ }
        reject(new Error("Telegram не подтвердил доставку"));
      });
    });
    req.on("error", () => reject(new Error("Ошибка соединения с Telegram")));
    req.end(JSON.stringify({
      chat_id: chat,
      text: messengerLeadText(lead),
      link_preview_options: { is_disabled: true },
      protect_content: true,
    }));
  });
}
