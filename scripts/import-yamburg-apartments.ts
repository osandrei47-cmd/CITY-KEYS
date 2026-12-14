import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import type { Apartment } from "@/payload-types";

type CsvRow = Record<string, string>;

type ApartmentTemplate = {
  section: number;
  templateNumber: number;
  rooms: number;
  areaTotal: number;
  areaLiving: number;
  areaKitchen: number;
  areaBalcony: number;
  areaWithBalcony: number;
  layoutCode: string;
  planImage: string;
  planWidth: number;
  planHeight: number;
};

type ApartmentPosition = {
  templateNumber: number;
  x: number;
  y: number;
};

type PrototypeMask = {
  h: number;
  runs: string;
};

type ApartmentImport = {
  apartmentKey: string;
  apartmentNumber: number;
  entrance: Apartment["entrance"];
  floor: number;
  rooms: Apartment["rooms"];
  areaTotal: number;
  areaWithBalcony: number;
  areaLiving: number;
  areaKitchen: number;
  areaBalcony: number;
  layoutCode: string;
};

const MATERIALS_ROOT =
  process.env.YAMBURG_MATERIALS_DIR ?? "D:\\ИП ОСИПОВ\\ЖК ЯМБУРГ 4 корпус (1)";
const SECTIONS_ROOT = path.join(
  MATERIALS_ROOT,
  "ЖК ЯМБУРГ 4 корпус",
  "Yamburg_all_5_sections",
);
const REGISTER_PATH = path.join(SECTIONS_ROOT, "Yamburg_apartment_register.csv");
const PROTOTYPE_PATH = path.join(MATERIALS_ROOT, "Ямбург — выбор квартиры.html");
const FACADE_PATH = path.join(MATERIALS_ROOT, "archive", "Прямой вид фасада жилого дома.png");
const OUTPUT_ROOT = path.join(process.cwd(), "public", "images", "yamburg");
const SOURCE_DATA_ROOT = path.join(process.cwd(), "src", "data");
const APPLY_TO_CMS = process.argv.includes("--apply");
const MASK_WIDTH = 700;

async function writeOptimizedImage(
  sourcePath: string,
  targetPath: string,
  width?: number,
  lossless = true,
): Promise<{ width: number; height: number }> {
  const image = sharp(sourcePath);
  if (width) image.resize({ width, withoutEnlargement: true });
  const webpOptions = lossless ? { lossless: true, effort: 6 } : { quality: 86, effort: 6 };
  await image.webp(webpOptions).toFile(targetPath);

  const metadata = await sharp(targetPath).metadata();
  if (!metadata.width || !metadata.height) {
    throw new Error(`Не удалось определить размеры файла ${targetPath}.`);
  }
  return { width: metadata.width, height: metadata.height };
}

function parseSemicolonCsv(contents: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < contents.length; index += 1) {
    const character = contents[index];

    if (character === '"') {
      if (quoted && contents[index + 1] === '"') {
        field += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
      continue;
    }

    if (character === ";" && !quoted) {
      row.push(field);
      field = "";
      continue;
    }

    if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && contents[index + 1] === "\n") index += 1;
      row.push(field);
      if (row.some((value) => value.length > 0)) rows.push(row);
      row = [];
      field = "";
      continue;
    }

    field += character;
  }

  if (quoted) throw new Error("В CSV осталась незакрытая кавычка.");
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

function parseRegister(contents: string): CsvRow[] {
  const rows = parseSemicolonCsv(contents.replace(/^\uFEFF/, ""));
  const [headers, ...dataRows] = rows;
  if (!headers) throw new Error("В реестре квартирографии отсутствует строка заголовков.");

  return dataRows.map((values, index) => {
    if (values.length !== headers.length) {
      throw new Error(`В строке ${index + 2} реестра ожидалось ${headers.length} полей, получено ${values.length}.`);
    }
    return Object.fromEntries(headers.map((header, column) => [header.trim(), values[column].trim()]));
  });
}

function requiredValue(row: CsvRow, field: string, line: number): string {
  const value = row[field];
  if (!value) throw new Error(`В строке ${line} реестра не заполнено поле «${field}».`);
  return value;
}

function parseNumber(value: string, field: string, line: number): number {
  const parsed = Number(value.replace(",", "."));
  if (!Number.isFinite(parsed)) {
    throw new Error(`В строке ${line} реестра некорректное число в поле «${field}»: ${value}.`);
  }
  return parsed;
}

function readPrototypeJson<T>(source: string, name: string, endMarker: string): T {
  const declaration = `const ${name}=`;
  const start = source.indexOf(declaration);
  if (start < 0) throw new Error(`В HTML-прототипе не найдено объявление ${declaration}`);

  const valueStart = start + declaration.length;
  const end = source.indexOf(endMarker, valueStart);
  if (end < 0) throw new Error(`В HTML-прототипе не найден маркер конца ${name}.`);

  const valueEnd = source.lastIndexOf(";", end);
  if (valueEnd < valueStart) throw new Error(`Не удалось определить границы ${name} в HTML-прототипе.`);

  return JSON.parse(source.slice(valueStart, valueEnd)) as T;
}

function readEntranceZones(source: string): Array<[number, number, number, number[][]]> {
  const match = source.match(/const entries\s*=\s*(\[[\s\S]*?\]);/);
  if (!match) throw new Error("В HTML-прототипе не найдены контуры подъездов.");
  return JSON.parse(match[1]) as Array<[number, number, number, number[][]]>;
}

function readMasks(source: string): Record<string, PrototypeMask> {
  const match = source.match(/const masks=(\{[\s\S]*?\});\s*function openSection/);
  if (!match) throw new Error("В HTML-прототипе не найдены маски квартир.");

  const masks = JSON.parse(match[1]) as Record<string, PrototypeMask>;
  for (const section of ["1", "2", "3", "4", "5"]) {
    const mask = masks[section];
    if (!mask || !Number.isInteger(mask.h) || !mask.runs) {
      throw new Error(`В HTML-прототипе отсутствует маска для подъезда ${section}.`);
    }

    const encoded = Buffer.from(mask.runs, "base64");
    if (encoded.length % 3 !== 0) {
      throw new Error(`Маска подъезда ${section} имеет некорректную длину.`);
    }
    let pixels = 0;
    for (let index = 0; index < encoded.length; index += 3) {
      pixels += encoded[index + 1] * 256 + encoded[index + 2];
    }
    if (pixels !== MASK_WIDTH * mask.h) {
      throw new Error(`Маска подъезда ${section}: ожидалось ${MASK_WIDTH * mask.h} пикселей, получено ${pixels}.`);
    }
  }

  return masks;
}

function entranceValue(value: number): Apartment["entrance"] {
  switch (value) {
    case 1:
      return "1";
    case 2:
      return "2";
    case 3:
      return "3";
    case 4:
      return "4";
    case 5:
      return "5";
    default:
      throw new Error(`Неизвестный номер подъезда: ${value}.`);
  }
}

function roomsValue(value: number): Apartment["rooms"] {
  switch (value) {
    case 1:
      return "1";
    case 2:
      return "2";
    case 3:
      return "3";
    default:
      throw new Error(`Неизвестное количество комнат: ${value}.`);
  }
}

function validatePositions(
  positions: ApartmentImport[],
  templates: ApartmentTemplate[],
  layouts: number[][][],
): void {
  const expectedRanges = [
    [1, 56],
    [99, 104],
    [147, 152],
    [153, 208],
    [209, 256],
  ];
  const expectedFloors = [
    [2, 3, 4, 5, 6, 7, 8, 9],
    [9],
    [9],
    [2, 3, 4, 5, 6, 7, 8, 9],
    [2, 3, 4, 5, 6, 7, 8, 9],
  ];
  if (templates.length !== 32) throw new Error(`Ожидалось 32 планировки, получено ${templates.length}.`);
  if (positions.length !== 172) throw new Error(`Ожидалось 172 позиции квартир, получено ${positions.length}.`);

  const apartmentNumbers = new Set(positions.map((position) => position.apartmentNumber));
  if (apartmentNumbers.size !== positions.length) throw new Error("В расчётной нумерации есть дубликаты.");

  for (let sectionIndex = 0; sectionIndex < layouts.length; sectionIndex += 1) {
    const section = sectionIndex + 1;
    const sectionPositions = positions.filter((position) => position.entrance === entranceValue(section));
    const numbers = sectionPositions.map((position) => position.apartmentNumber).sort((a, b) => a - b);
    const [rangeStart, rangeEnd] = expectedRanges[sectionIndex];
    if (numbers[0] !== rangeStart || numbers[numbers.length - 1] !== rangeEnd) {
      throw new Error(`Номера подъезда ${section} не совпадают с утверждённым диапазоном.`);
    }

    const floors = [...new Set(sectionPositions.map((position) => position.floor))].sort((a, b) => a - b);
    if (floors.join(",") !== expectedFloors[sectionIndex].join(",")) {
      throw new Error(`Этажи подъезда ${section} не совпадают с утверждённым списком.`);
    }
  }

  for (const position of positions) {
    if (!templates.some((template) =>
      template.section === Number(position.entrance) && template.layoutCode === position.layoutCode
    )) {
      throw new Error(`Для квартиры №${position.apartmentNumber} не найдена исходная планировка ${position.layoutCode}.`);
    }
  }
}

async function prepareAssets() {
  for (const requiredPath of [REGISTER_PATH, PROTOTYPE_PATH, FACADE_PATH]) {
    if (!existsSync(requiredPath)) throw new Error(`Не найден исходный файл: ${requiredPath}`);
  }

  const register = parseRegister(readFileSync(REGISTER_PATH, "utf8"));
  const prototype = readFileSync(PROTOTYPE_PATH, "utf8");
  const layouts = readPrototypeJson<number[][][]>(prototype, "layout", "const heights=");
  const heights = readPrototypeJson<number[]>(prototype, "heights", "const offsets=");
  const offsets = readPrototypeJson<number[]>(prototype, "offsets", "function home()");
  const masks = readMasks(prototype);
  const entranceZones = readEntranceZones(prototype);

  if (layouts.length !== 5 || heights.length !== 5 || offsets.length !== 5) {
    throw new Error("В HTML-прототипе ожидались данные для пяти подъездов.");
  }

  const sectionSources: Array<{
    entrance: number;
    image: string;
    width: number;
    height: number;
    maskHeight: number;
    coordinateHeight: number;
    apartmentOffset: number;
    floors: number[];
    apartments: ApartmentPosition[];
  }> = [];
  const templates: ApartmentTemplate[] = [];

  mkdirSync(path.join(OUTPUT_ROOT, "sections"), { recursive: true });
  mkdirSync(path.join(OUTPUT_ROOT, "plans"), { recursive: true });
  mkdirSync(SOURCE_DATA_ROOT, { recursive: true });

  for (const row of register) {
    const line = register.indexOf(row) + 2;
    const section = parseNumber(requiredValue(row, "Секция", line), "Секция", line);
    const templateNumber = parseNumber(
      requiredValue(row, "Условный номер в комплекте", line),
      "Условный номер в комплекте",
      line,
    );
    const planFile = requiredValue(row, "Файл планировки", line);
    const sourcePath = path.join(SECTIONS_ROOT, `section_${String(section).padStart(2, "0")}`, planFile);
    const planImageName = `${path.parse(planFile).name}.webp`;
    const targetPath = path.join(OUTPUT_ROOT, "plans", planImageName);
    if (!existsSync(sourcePath)) throw new Error(`Не найден файл планировки: ${sourcePath}`);
    const imageMetadata = await writeOptimizedImage(sourcePath, targetPath, 1600);

    templates.push({
      section,
      templateNumber,
      rooms: parseNumber(requiredValue(row, "Комнат", line), "Комнат", line),
      areaTotal: parseNumber(requiredValue(row, "Общая без лоджии, м²", line), "Общая без лоджии, м²", line),
      areaLiving: parseNumber(requiredValue(row, "Жилая, м²", line), "Жилая, м²", line),
      areaKitchen: parseNumber(requiredValue(row, "Кухня, м²", line), "Кухня, м²", line),
      areaBalcony: parseNumber(requiredValue(row, "Лоджии, полная площадь, м²", line), "Лоджии, полная площадь, м²", line),
      areaWithBalcony: parseNumber(requiredValue(row, "С учётом лоджии, м²", line), "С учётом лоджии, м²", line),
      layoutCode: planFile.replace(/_plan\.png$/i, ""),
      planImage: `/images/yamburg/plans/${planImageName}`,
      planWidth: imageMetadata.width,
      planHeight: imageMetadata.height,
    });
  }

  if (new Set(templates.map((template) => `${template.section}-${template.templateNumber}`)).size !== templates.length) {
    throw new Error("В CSV квартирографии есть повторяющиеся секции и номера планировок.");
  }
  if (templates.length !== 32) throw new Error(`В CSV квартирографии ожидалось 32 планировки, получено ${templates.length}.`);

  const facadeTarget = path.join(OUTPUT_ROOT, "facade.webp");
  const facadeMetadata = await writeOptimizedImage(FACADE_PATH, facadeTarget, undefined, false);

  const positions: ApartmentImport[] = [];
  for (let sectionIndex = 0; sectionIndex < layouts.length; sectionIndex += 1) {
    const entrance = sectionIndex + 1;
    const sourceFile = path.join(
      SECTIONS_ROOT,
      `section_${String(entrance).padStart(2, "0")}`,
      `section_${String(entrance).padStart(2, "0")}_source.png`,
    );
    if (!existsSync(sourceFile)) throw new Error(`Не найдена типовая схема подъезда ${entrance}: ${sourceFile}`);

    const targetFile = path.join(OUTPUT_ROOT, "sections", `section_${String(entrance).padStart(2, "0")}.webp`);
    const imageMetadata = await writeOptimizedImage(sourceFile, targetFile, 2100);

    const fixedFloor = entrance === 2 || entrance === 3;
    const floors = fixedFloor ? [9] : [2, 3, 4, 5, 6, 7, 8, 9];
    const apartments: ApartmentPosition[] = layouts[sectionIndex].map(([templateNumber, x, y]) => ({
      templateNumber,
      x,
      y,
    }));

    sectionSources.push({
      entrance,
      image: `/images/yamburg/sections/section_${String(entrance).padStart(2, "0")}.webp`,
      width: imageMetadata.width,
      height: imageMetadata.height,
      maskHeight: masks[String(entrance)].h,
      coordinateHeight: heights[sectionIndex],
      apartmentOffset: offsets[sectionIndex],
      floors,
      apartments,
    });

    for (const floor of floors) {
      for (const [positionIndex, layout] of apartments.entries()) {
        const template = templates.find(
          (item) => item.section === entrance && item.templateNumber === layout.templateNumber,
        );
        if (!template) {
          throw new Error(`Для подъезда ${entrance} не найдена планировка ${layout.templateNumber}.`);
        }

        positions.push({
          apartmentKey: `yamburg-4-${offsets[sectionIndex] + (floor - 2) * apartments.length + positionIndex + 1}`,
          apartmentNumber: offsets[sectionIndex] + (floor - 2) * apartments.length + positionIndex + 1,
          entrance: entranceValue(entrance),
          floor,
          rooms: roomsValue(template.rooms),
          areaTotal: template.areaTotal,
          areaWithBalcony: template.areaWithBalcony,
          areaLiving: template.areaLiving,
          areaKitchen: template.areaKitchen,
          areaBalcony: template.areaBalcony,
          layoutCode: template.layoutCode,
        });
      }
    }
  }

  validatePositions(positions, templates, layouts);

  const manifest = {
    facade: {
      image: "/images/yamburg/facade.webp",
      width: facadeMetadata.width,
      height: facadeMetadata.height,
    },
    entranceZones: entranceZones.map(([entrance, x, y, points]) => ({
      entrance,
      marker: { x, y },
      points,
    })),
    sections: sectionSources,
  };

  writeFileSync(
    path.join(SOURCE_DATA_ROOT, "yamburg-layout.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  writeFileSync(
    path.join(SOURCE_DATA_ROOT, "yamburg-apartment-templates.json"),
    `${JSON.stringify(templates, null, 2)}\n`,
  );
  writeFileSync(path.join(OUTPUT_ROOT, "floor-masks.json"), `${JSON.stringify(masks)}\n`);

  return { positions, templates };
}

async function importIntoLocalCms(positions: ApartmentImport[]): Promise<void> {
  if (!existsSync(".env.local")) {
    throw new Error("Для импорта в CMS нужен .env.local с подключением к dev-базе.");
  }

  process.loadEnvFile(".env.local");
  if (process.env.NODE_ENV === "production") {
    throw new Error("Импорт квартирографии запрещён при NODE_ENV=production.");
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("В .env.local не задан DATABASE_URL.");

  const database = new URL(databaseUrl);
  const databaseName = decodeURIComponent(database.pathname.replace(/^\/+/, "").split("/")[0]);
  if (databaseName !== "city_keys_dev") {
    throw new Error(
      `Импорт остановлен: ожидается база city_keys_dev, получена «${databaseName || "неизвестно"}».`,
    );
  }

  const [{ getPayload }, { default: config }] = await Promise.all([
    import("payload"),
    import("@payload-config"),
  ]);
  const payload = await getPayload({ config });

  try {
    const { docs: complexes } = await payload.find({
      collection: "residential-complexes",
      where: { slug: { equals: "yamburg" } },
      depth: 0,
      limit: 2,
    });
    if (complexes.length > 1) {
      throw new Error(`Найдено несколько записей ЖК со slug yamburg: ${complexes.length}.`);
    }

    const complex =
      complexes[0] ??
      (await payload.create({
        collection: "residential-complexes",
        data: {
          title: "Ямбург",
          slug: "yamburg",
          shortDescription: 'Новый 4 корпус жилого комплекса "Ямбург"',
          address:
            "Ленинградская область, город Кингисепп, улица Воровского, дом 50, корпус 4",
          developer: 'ООО "Балт-Строй"',
          status: "under-construction",
          isPublished: true,
        },
      }));

    if (!complex.address?.includes("Воровского") || !complex.address.includes("50")) {
      throw new Error("Запись yamburg не подтверждает адрес ул. Воровского, д. 50; импорт отменён.");
    }

    const { docs: existingApartments } = await payload.find({
      collection: "apartments",
      where: { apartmentKey: { in: positions.map((position) => position.apartmentKey) } },
      depth: 0,
      limit: 200,
    });
    const existingByKey = new Map(existingApartments.map((apartment) => [apartment.apartmentKey, apartment]));
    let created = 0;
    let updated = 0;

    for (const position of positions) {
      const data = {
        apartmentKey: position.apartmentKey,
        residentialComplex: complex.id,
        apartmentNumber: position.apartmentNumber,
        entrance: position.entrance,
        floor: position.floor,
        rooms: position.rooms,
        areaTotal: position.areaTotal,
        areaWithBalcony: position.areaWithBalcony,
        areaLiving: position.areaLiving,
        areaKitchen: position.areaKitchen,
        areaBalcony: position.areaBalcony,
        layoutCode: position.layoutCode,
      };
      const existing = existingByKey.get(position.apartmentKey);

      if (existing) {
        await payload.update({
          collection: "apartments",
          id: existing.id,
          data,
        });
        updated += 1;
      } else {
        await payload.create({
          collection: "apartments",
          data: {
            ...data,
            status: "availability-unknown",
          },
          draft: false,
        });
        created += 1;
      }
    }

    console.log(`CMS: создано ${created}, обновлено ${updated}; цены и статусы сохранены без изменений.`);
  } finally {
    await payload.destroy();
  }
}

async function main(): Promise<void> {
  const { positions, templates } = await prepareAssets();
  console.log(`Подготовлено планировок: ${templates.length}; квартир: ${positions.length}.`);

  if (APPLY_TO_CMS) {
    await importIntoLocalCms(positions);
  } else {
    console.log("CMS не изменялась. Для импорта только в city_keys_dev повторите с флагом --apply.");
  }
}

main()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    console.error("[import-yamburg-apartments] Ошибка:", error);
    process.exit(1);
  });
