import type { Lead } from "@/payload-types";
import { messengerLeadText } from "@/lib/messenger-lead-text";

export async function sendLeadMax(lead: Lead, token: string, userId: string): Promise<void> {
  if (!token || /\s/.test(token) || !/^[1-9]\d{0,18}$/.test(userId)) {
    throw new Error("Проверьте токен бота и ID пользователя MAX");
  }

  const endpoint = new URL("https://platform-api2.max.ru/messages");
  endpoint.searchParams.set("user_id", userId);
  endpoint.searchParams.set("disable_link_preview", "true");
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: { Authorization: token, "Content-Type": "application/json" },
      body: JSON.stringify({ text: messengerLeadText(lead) }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(6000),
    });
  } catch {
    throw new Error("Ошибка соединения с API MAX");
  }

  const status = response.status;
  await response.body?.cancel().catch(() => undefined);
  if (!response.ok) throw new Error(`API MAX вернул HTTP ${status}`);
}
