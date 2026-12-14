const STORAGE_KEY = "monitoring.download.period.id";
export const MAX_DOWNLOAD_DAYS = 31;
export const PERIOD_POLL_MS = 3000;

export const PERIOD_STATUS = {
  QUEUED: "queued",
  RUNNING: "running",
  SUCCESS: "success",
  FAILED: "failed",
};

const STATUS_LABELS = {
  [PERIOD_STATUS.QUEUED]: "В очереди",
  [PERIOD_STATUS.RUNNING]: "Скачивается",
  [PERIOD_STATUS.SUCCESS]: "Готово",
  [PERIOD_STATUS.FAILED]: "Ошибка",
};

export const periodStatusLabel = (status) => STATUS_LABELS[status] || "";

/**
 * Текст фазы для UI: сначала строка с бэка (`status_message`), иначе запасной ярлык по status.
 * @param {{ status?: string|null, status_message?: string|null, message?: string|null }} data
 */
export const resolvePeriodStatusText = (data) => {
  const fromApi =
    (typeof data?.status_message === "string" && data.status_message.trim()) ||
    (typeof data?.message === "string" && data.message.trim()) ||
    "";
  if (fromApi) return fromApi;
  return periodStatusLabel(data?.status) || "";
};

/** Вчерашняя календарная дата по Europe/Moscow в YYYY-MM-DD. */
export const getYesterdayMoscowInputValue = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Moscow",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (type) => parts.find((part) => part.type === type)?.value;
  const yyyy = Number(get("year"));
  const mm = Number(get("month"));
  const dd = Number(get("day"));
  const moscowToday = new Date(Date.UTC(yyyy, mm - 1, dd));
  moscowToday.setUTCDate(moscowToday.getUTCDate() - 1);
  const y = moscowToday.getUTCFullYear();
  const m = String(moscowToday.getUTCMonth() + 1).padStart(2, "0");
  const d = String(moscowToday.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

/** YYYY-MM-DD → ДД-ММ-ГГГГ для query API. */
export const toApiPeriodDate = (inputValue) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(inputValue ?? "").trim());
  if (!match) return "";
  const [, yyyy, mm, dd] = match;
  return `${dd}-${mm}-${yyyy}`;
};

const parseInputDate = (inputValue) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(inputValue ?? "").trim());
  if (!match) return null;
  const yyyy = Number(match[1]);
  const mm = Number(match[2]);
  const dd = Number(match[3]);
  const date = new Date(yyyy, mm - 1, dd);
  if (date.getFullYear() !== yyyy || date.getMonth() !== mm - 1 || date.getDate() !== dd) return null;
  return date;
};

/**
 * Клиентская валидация периода. Ошибки — тексты для полей.
 * @returns {{ start?: string, stop?: string } | null}
 */
export const validatePeriodInputs = (startInput, stopInput) => {
  const start = parseInputDate(startInput);
  const stop = parseInputDate(stopInput);
  const errors = {};

  if (!start) errors.start = "Укажите дату начала";
  if (!stop) errors.stop = "Укажите дату окончания";
  if (errors.start || errors.stop) return errors;

  if (start > stop) {
    errors.start = "Дата начала позже даты окончания";
    return errors;
  }

  const yesterday = parseInputDate(getYesterdayMoscowInputValue());
  if (yesterday && stop > yesterday) {
    errors.stop = "Можно выбрать только по вчерашний день";
    return errors;
  }

  const days = Math.floor((stop - start) / 86400000) + 1;
  if (days > MAX_DOWNLOAD_DAYS) {
    errors.stop = `Не более ${MAX_DOWNLOAD_DAYS} дней за раз`;
    return errors;
  }

  return null;
};

export const isPeriodDownloadActive = (status) =>
  status === PERIOD_STATUS.QUEUED || status === PERIOD_STATUS.RUNNING;

export const readStoredPeriodDownloadId = () => {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value && String(value).trim() ? String(value).trim() : null;
  } catch {
    return null;
  }
};

export const writeStoredPeriodDownloadId = (id) => {
  try {
    if (id) localStorage.setItem(STORAGE_KEY, String(id));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore quota / private mode */
  }
};

export const clearStoredPeriodDownloadId = () => writeStoredPeriodDownloadId(null);

/** Достаёт code из FastAPI detail-объекта 409. */
export const getConflictDetailCode = (error) => {
  const detail = error?.response?.data?.detail;
  if (detail && typeof detail === "object" && !Array.isArray(detail)) {
    return typeof detail.code === "string" ? detail.code : null;
  }
  return null;
};
