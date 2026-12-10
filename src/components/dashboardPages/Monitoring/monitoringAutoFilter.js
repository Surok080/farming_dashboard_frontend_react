import dayjs from "dayjs";
import {
  MONITORING_STATUS_CANCELED,
  MONITORING_STATUS_CONFIRMED,
  MONITORING_STATUS_PARTIALLY_CONFIRMED,
  MONITORING_STATUS_RAW,
  MONITORING_STATUS_READY_FOR_1C,
} from "./monitoringConstants";

export const DEFAULT_FILTER_SETTINGS = {
  enabled: false,
  min_agro_zone_percent: 1,
  min_visit_interval_seconds: 10,
  min_speed_kmh: 5,
  max_speed_kmh: 15,
};

export const DEFAULT_REPORT_SETTINGS = {
  enabled: false,
  send_time: "07:30",
  send_agro_zones_enabled: true,
  send_equipment_enabled: false,
  send_excel_enabled: false,
};

export const COLUMN_SORT_BY = {
  period: "period_start",
  geozone: "field_name",
  device: "trailer_name",
  operation: "tech_operation_name",
  driver: "driver_name",
  productionHa: "area_worked",
  mileage: "mileage",
};

const FIELD_LABELS = {
  driver: "водитель",
  tech_operation: "техоперация",
  trailer: "прицеп",
};

const CHECK_LABELS = {
  agro_zone_percent: ["агрозона", "%"],
  visit_duration: ["время визита", "секунды"],
  speed: ["скорость", "км/ч"],
};

const GENERIC_LEGEND = [
  { id: 1, tone: "canceled", left: "Отклонена", right: "Не прошла пороги. Причина видна в карточке" },
  { id: 2, tone: "confirmed", left: "Подтверждена", right: "Прошла пороги, обязательные поля заполнены" },
  { id: 3, tone: "partial", left: "Подтверждена частично", right: "Прошла пороги, но не заполнены обязательные поля" },
  { id: 4, tone: "plain", left: "Сырая операция", right: "Нет данных для расчёта порогов, пустая строка" },
];

export const monitoringStatusActions = (status) => ({
  canReturn: [MONITORING_STATUS_CONFIRMED, MONITORING_STATUS_CANCELED, MONITORING_STATUS_PARTIALLY_CONFIRMED].includes(status),
  canReject: [MONITORING_STATUS_RAW, MONITORING_STATUS_PARTIALLY_CONFIRMED].includes(status),
  canConfirm: [MONITORING_STATUS_RAW, MONITORING_STATUS_PARTIALLY_CONFIRMED].includes(status),
  canPublish1C: status === MONITORING_STATUS_CONFIRMED,
  showPartialLabel: status === MONITORING_STATUS_PARTIALLY_CONFIRMED,
});

export const formatSourceChangedAt = (value) => {
  if (!value) return null;
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format("DD.MM.YYYY HH:mm") : null;
};

export const isSendTimeAllowed = (value) => {
  const match = /^(\d{2}):(\d{2})$/.exec(String(value ?? "").trim());
  if (!match) return false;
  const minutes = Number(match[1]) * 60 + Number(match[2]);
  return minutes >= 5 * 60 && minutes <= 22 * 60;
};

const formatCheck = (key, check) => {
  const [label, unit] = CHECK_LABELS[key] ?? [key, ""];
  const valueText = check?.value == null ? "нет данных" : `${check.value}${unit ? ` ${unit}` : ""}`;
  const bounds = [];
  if (check?.min != null) bounds.push(`минимум ${check.min}`);
  if (check?.max != null) bounds.push(`максимум ${check.max}`);
  return bounds.length ? `${label}: ${valueText} при ${bounds.join(", ")}` : `${label}: ${valueText}`;
};

export const buildLegend = (row) => {
  const items = GENERIC_LEGEND.map((item) => ({ ...item, active: false, extra: [] }));
  const result = row?.auto_filter_result;
  if (!result) return items;
  const checks = result.checks ?? {};
  if (row.status === MONITORING_STATUS_CANCELED) {
    items[0].active = true;
    items[0].extra = Object.entries(checks)
      .filter(([, check]) => check?.passed === false && check?.value != null)
      .map(([key, check]) => formatCheck(key, check));
  } else if (row.status === MONITORING_STATUS_CONFIRMED || row.status === MONITORING_STATUS_READY_FOR_1C) {
    items[1].active = true;
  } else if (row.status === MONITORING_STATUS_PARTIALLY_CONFIRMED) {
    items[2].active = true;
    const names = (result.missing_fields ?? []).map((code) => FIELD_LABELS[code] ?? code);
    if (names.length) items[2].extra = [names.join(", ")];
  } else if (row.status === MONITORING_STATUS_RAW) {
    items[3].active = true;
    items[3].extra = Object.entries(checks)
      .filter(([, check]) => check?.value == null)
      .map(([key, check]) => formatCheck(key, check));
  }
  return items;
};

export const canceledExclusionLines = (row) => {
  if (row?.status !== MONITORING_STATUS_CANCELED) return [];
  return buildLegend(row).find((item) => item.id === 1)?.extra ?? [];
};
