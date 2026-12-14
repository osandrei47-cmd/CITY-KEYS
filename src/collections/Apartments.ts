import type { CollectionConfig } from "payload";

export const Apartments: CollectionConfig = {
  slug: "apartments",
  labels: {
    singular: "Квартира в новостройке",
    plural: "Квартирография",
  },
  admin: {
    useAsTitle: "apartmentNumber",
    defaultColumns: [
      "apartmentNumber",
      "residentialComplex",
      "entrance",
      "floor",
      "rooms",
      "areaTotal",
      "price",
      "status",
    ],
    listSearchableFields: ["apartmentNumber", "apartmentKey"],
  },
  access: {
    read: () => true,
    create: ({ req }) => req.user?.role === "admin",
    update: ({ req }) => req.user?.role === "admin",
    delete: ({ req }) => req.user?.role === "admin",
  },
  fields: [
    {
      name: "apartmentKey",
      label: "Ключ квартиры",
      type: "text",
      required: true,
      unique: true,
      admin: {
        hidden: true,
        readOnly: true,
      },
    },
    {
      name: "residentialComplex",
      label: "Жилой комплекс",
      type: "relationship",
      relationTo: "residential-complexes",
      required: true,
    },
    {
      name: "apartmentNumber",
      label: "Номер квартиры",
      type: "number",
      required: true,
      min: 1,
      max: 256,
      index: true,
    },
    {
      type: "row",
      fields: [
        {
          name: "entrance",
          label: "Подъезд",
          type: "select",
          required: true,
          options: [
            { label: "1", value: "1" },
            { label: "2", value: "2" },
            { label: "3", value: "3" },
            { label: "4", value: "4" },
            { label: "5", value: "5" },
          ],
          admin: { width: "33%" },
        },
        {
          name: "floor",
          label: "Этаж",
          type: "number",
          required: true,
          min: 2,
          max: 9,
          index: true,
          admin: { width: "33%" },
        },
        {
          name: "rooms",
          label: "Количество комнат",
          type: "select",
          required: true,
          options: [
            { label: "1", value: "1" },
            { label: "2", value: "2" },
            { label: "3", value: "3" },
          ],
          admin: { width: "34%" },
        },
      ],
    },
    {
      type: "row",
      fields: [
        {
          name: "areaTotal",
          label: "Общая площадь без лоджии, м²",
          type: "number",
          required: true,
          min: 0,
          admin: { width: "50%" },
        },
        {
          name: "areaWithBalcony",
          label: "Площадь с учётом лоджии, м²",
          type: "number",
          min: 0,
          admin: { width: "50%" },
        },
      ],
    },
    {
      type: "row",
      fields: [
        {
          name: "areaLiving",
          label: "Жилая площадь, м²",
          type: "number",
          required: true,
          min: 0,
          admin: { width: "33%" },
        },
        {
          name: "areaKitchen",
          label: "Площадь кухни, м²",
          type: "number",
          required: true,
          min: 0,
          admin: { width: "33%" },
        },
        {
          name: "areaBalcony",
          label: "Площадь лоджии, м²",
          type: "number",
          required: true,
          min: 0,
          admin: { width: "34%" },
        },
      ],
    },
    {
      type: "row",
      fields: [
        {
          name: "pricePerSquareMeter",
          label: "Цена за м², ₽",
          type: "number",
          min: 0,
          admin: {
            width: "50%",
            description: "Не заполняйте, пока стоимость не подтверждена.",
          },
        },
        {
          name: "price",
          label: "Полная стоимость, ₽",
          type: "number",
          min: 0,
          admin: {
            width: "50%",
            description: "Не заполняйте, пока стоимость не подтверждена.",
          },
        },
      ],
    },
    {
      name: "status",
      label: "Статус квартиры",
      type: "select",
      required: true,
      defaultValue: "availability-unknown",
      index: true,
      options: [
        { label: "Наличие уточняется", value: "availability-unknown" },
        { label: "Свободна", value: "available" },
        { label: "Забронирована", value: "reserved" },
        { label: "Продана", value: "sold" },
      ],
    },
    {
      name: "layoutCode",
      label: "Код планировки",
      type: "text",
      required: true,
      admin: {
        readOnly: true,
        description: "Техническое поле для связи с планировкой из квартирографии.",
      },
    },
  ],
};
