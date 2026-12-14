/**
 * Синхронизирует схему БД с текущим конфигом коллекций (Payload dev push —
 * тот же механизм, что запускает `next dev` при старте: drizzle pushSchema
 * для аддитивных изменений полей, см.
 * node_modules/@payloadcms/drizzle/dist/utilities/pushDevSchema.js).
 *
 * Нужен после добавления/изменения полей в src/collections/*. В проекте нет
 * файлов миграций — схема накатывается именно этим push-ом.
 *
 * Какую БД синхронизировать — определяется env-файлом:
 *   npx tsx scripts/sync-schema.ts               # аргумента нет:
 *       .env.prod.local если он есть (боевая), иначе .env.local (dev)
 *   npx tsx scripts/sync-schema.ts .env.local        # явно dev
 *   npx tsx scripts/sync-schema.ts .env.prod.local   # явно прод
 *
 * ВАЖНО: `next build` читает .env.local (city_keys_dev) — если рядом лежит
 * .env.prod.local, вызов без аргумента синхронизирует ПРОД, а не dev, и
 * локальная сборка всё равно упадёт. Для локальной сборки синхронизируйте
 * dev явно: `npx tsx scripts/sync-schema.ts .env.local`.
 *
 * NODE_ENV не должен быть "production" — иначе push не сработает
 * (в проде Payload ждёт файлы миграций, которых тут нет).
 */
import { existsSync } from "node:fs";

const ENV_ARG = process.argv[2];
const ENV_FILE = ENV_ARG
  ? ENV_ARG
  : existsSync(".env.prod.local")
    ? ".env.prod.local"
    : ".env.local";
if (!existsSync(ENV_FILE)) {
  console.error(`env-файл "${ENV_FILE}" не найден.`);
  process.exit(1);
}
process.loadEnvFile(ENV_FILE);

if (process.env.NODE_ENV === "production") {
  console.error("NODE_ENV=production — push отключён. Снимите NODE_ENV и повторите.");
  process.exit(1);
}

function dbLabel(): string {
  const url = process.env.DATABASE_URL || "";
  const match = url.match(/@([^/]+)\/([^?]+)/);
  return match ? `${match[1]}/${match[2]}` : "(DATABASE_URL не задан)";
}

async function main() {
  console.log(`[sync-schema] env: ${ENV_FILE}`);
  console.log(`[sync-schema] БД: ${dbLabel()}`);

  const { getPayload } = await import("payload");
  const { default: config } = await import("@payload-config");

  // Сам вызов init → connect → pushDevSchema (адаптер @payloadcms/db-postgres,
  // connect.js: NODE_ENV !== 'production' && push !== false).
  const payload = await getPayload({ config });

  // Адаптер @payloadcms/db-postgres после connect держит pg.Pool в .pool
  // (см. node_modules/@payloadcms/db-postgres/dist/connect.js) — в типах
  // BaseDatabaseAdapter его нет, поэтому явный каст.
  const pool = (payload.db as unknown as {
    pool: { query: (text: string, params?: unknown[]) => Promise<{ rows: unknown[] }> };
  }).pool;

  const columnExists = async (table: string, column: string): Promise<boolean> => {
    const { rows } = await pool.query(
      `select 1 from information_schema.columns where table_name = $1 and column_name = $2`,
      [table, column],
    );
    return rows.length > 0;
  };

  // ВАЖНО про relationship-поле Listings.project:
  // одиночная связь (без hasMany, не полиморфная) в @payloadcms/db-postgres —
  // это ПРЯМАЯ FK-колонка `<name>_id` на таблице самой коллекции, ровно как
  // существующий listings.residential_complex_id. В таблицу listings_rels
  // уходят только hasMany / полиморфные связи. Поэтому проверяем
  // listings.project_id, а НЕ listings_rels.projects_id.
  const checks: Array<[string, string]> = [
    ["listings", "badge"],
    ["leads", "interest_type"],
    ["listings", "project_id"],
    // Projects.gallery — hasMany upload → таблица связей projects_rels
    // (колонка media_id, path='gallery'). Одиночный coverPhoto по-прежнему
    // прямая колонка projects.cover_photo_id, её тут не проверяем.
    ["projects_rels", "media_id"],
    // Кнопка «Опубликовать в ВК» в карточке объекта (см. src/lib/vk.ts) —
    // отметка о публикации, простые скалярные колонки на listings.
    ["listings", "vk_published_at"],
    ["listings", "vk_post_id"],
    // Глобал vk-oauth (src/globals/VkOAuth.ts) — хранилище VK ID
    // access_token/refresh_token для публикации от имени админа группы.
    ["vk_oauth", "access_token"],
    ["vk_oauth", "device_id"],
    // Квартирография для страницы ЖК «Ямбург», корпус 4.
    ["apartments", "apartment_key"],
    ["apartments", "residential_complex_id"],
    ["apartments", "apartment_number"],
    ["apartments", "entrance"],
    ["apartments", "floor"],
    ["apartments", "price"],
    ["apartments", "status"],
  ];

  let allOk = true;
  for (const [table, column] of checks) {
    const ok = await columnExists(table, column);
    allOk &&= ok;
    console.log(`  ${ok ? "✅" : "❌"} ${table}.${column}`);
  }

  // Функциональные проверки: заставляем Payload собрать и выполнить SQL,
  // который трогает новые поля. Если чего-то нет — бросит ту же ошибку
  // "column ... does not exist", что валила next build.
  const probes: Array<[string, () => Promise<unknown>]> = [
    [
      "listings.project",
      () =>
        payload.find({
          collection: "listings",
          where: { project: { exists: false } },
          limit: 1,
          depth: 0,
        }),
    ],
    [
      "projects.gallery",
      () => payload.find({ collection: "projects", limit: 1, depth: 1 }),
    ],
    [
      "apartments",
      () => payload.find({ collection: "apartments", limit: 1, depth: 0 }),
    ],
  ];
  for (const [label, run] of probes) {
    try {
      await run();
      console.log(`  ✅ payload.find по ${label} отрабатывает`);
    } catch (error) {
      allOk = false;
      console.log(
        `  ❌ payload.find по ${label} упал: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  console.log(
    allOk
      ? "\n[sync-schema] схема синхронизирована."
      : "\n[sync-schema] НЕ ВСЕ колонки на месте — см. вывод выше.",
  );
  process.exit(allOk ? 0 : 1);
}

main().catch((error) => {
  console.error("[sync-schema] ошибка:", error);
  process.exit(1);
});
