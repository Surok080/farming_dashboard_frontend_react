import { useCallback, useEffect, useRef, useState } from "react";
import { useSnackbar } from "notistack";
import {
  getApiErrorMessage,
  getMonitoringDownloadPeriodStatus,
  postMonitoringDownloadPeriod,
} from "../../../api/monitoring";
import { sanitizeDateInputYear } from "./monitoringUtils";
import {
  PERIOD_POLL_MS,
  PERIOD_STATUS,
  clearStoredPeriodDownloadId,
  getConflictDetailCode,
  getYesterdayMoscowInputValue,
  isPeriodDownloadActive,
  readStoredPeriodDownloadId,
  resolvePeriodStatusText,
  toApiPeriodDate,
  validatePeriodInputs,
  writeStoredPeriodDownloadId,
} from "./periodDownloadUtils";

const FAILED_USER_MESSAGE = "Не удалось загрузить данные. Попробуйте позже.";

const applyStatusPayload = (data) => {
  const status = data?.status ?? null;
  return {
    status,
    statusLabel: resolvePeriodStatusText(data),
    resultMessage: status === PERIOD_STATUS.FAILED ? FAILED_USER_MESSAGE : "",
  };
};

const resetTerminalUi = (setters) => {
  setters.setStatus(null);
  setters.setStatusLabel("");
  setters.setResultMessage("");
};

/**
 * @param {{ open: boolean }} params
 */
export function useMonitoringPeriodDownload({ open }) {
  const { enqueueSnackbar } = useSnackbar();
  const yesterday = getYesterdayMoscowInputValue();

  const [startInput, setStartInputState] = useState(yesterday);
  const [stopInput, setStopInputState] = useState(yesterday);
  const [fieldErrors, setFieldErrors] = useState({ start: "", stop: "" });
  const [status, setStatus] = useState(null);
  const [statusLabel, setStatusLabel] = useState("");
  const [resultMessage, setResultMessage] = useState("");
  const [starting, setStarting] = useState(false);
  const [autoFilterPromptOpen, setAutoFilterPromptOpen] = useState(false);

  const pollTimerRef = useRef(null);
  const cancelledRef = useRef(false);
  const pendingPeriodRef = useRef({ start: "", stop: "" });
  const downloadIdRef = useRef(null);
  const statusRef = useRef(null);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  const setStartInput = useCallback((value) => {
    setStartInputState(sanitizeDateInputYear(value));
    setFieldErrors((prev) => ({ ...prev, start: "" }));
  }, []);

  const setStopInput = useCallback((value) => {
    setStopInputState(sanitizeDateInputYear(value));
    setFieldErrors((prev) => ({ ...prev, stop: "" }));
  }, []);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current != null) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const clearTerminalStorage = useCallback(() => {
    clearStoredPeriodDownloadId();
    downloadIdRef.current = null;
  }, []);

  const applyRemote = useCallback((data) => {
    const next = applyStatusPayload(data);
    setStatus(next.status);
    setStatusLabel(next.statusLabel);
    setResultMessage(next.resultMessage);
    if (data?.id) {
      downloadIdRef.current = data.id;
      // id держим до закрытия настроек после финала: иначе «Готово» не покажется при повторном входе
      writeStoredPeriodDownloadId(data.id);
    }
    return next;
  }, []);

  const fetchStatus = useCallback(
    async (downloadId) => {
      try {
        const { data } = await getMonitoringDownloadPeriodStatus(downloadId);
        if (cancelledRef.current) return null;
        return applyRemote(data);
      } catch (error) {
        if (cancelledRef.current) return null;
        if (error?.response?.status === 404) {
          clearTerminalStorage();
          stopPolling();
          resetTerminalUi({ setStatus, setStatusLabel, setResultMessage });
          return null;
        }
        return null;
      }
    },
    [applyRemote, clearTerminalStorage, stopPolling],
  );

  const startPolling = useCallback(
    (downloadId) => {
      stopPolling();
      pollTimerRef.current = setInterval(() => {
        fetchStatus(downloadId).then((next) => {
          if (!next) return;
          if (!isPeriodDownloadActive(next.status)) stopPolling();
        });
      }, PERIOD_POLL_MS);
    },
    [fetchStatus, stopPolling],
  );

  const runStart = useCallback(
    async ({ start, stop, allowUnfiltered }) => {
      setStarting(true);
      setResultMessage("");
      setStatusLabel("Запускаем…");
      setAutoFilterPromptOpen(false);
      pendingPeriodRef.current = { start, stop };
      try {
        const { data } = await postMonitoringDownloadPeriod({
          start,
          stop,
          allowUnfiltered,
        });
        if (cancelledRef.current) return;
        const next = applyRemote(data);
        enqueueSnackbar("Загрузка за период запущена", { variant: "info" });
        if (isPeriodDownloadActive(next.status)) startPolling(data.id);
      } catch (error) {
        if (cancelledRef.current) return;
        const code = getConflictDetailCode(error);
        if (error?.response?.status === 409 && code === "auto_filter_disabled") {
          setStatusLabel("");
          setAutoFilterPromptOpen(true);
          return;
        }
        if (error?.response?.status === 409 && code === "download_in_progress") {
          enqueueSnackbar("Загрузка за период уже выполняется", { variant: "warning" });
          const storedId = readStoredPeriodDownloadId() || downloadIdRef.current;
          if (storedId) {
            const next = await fetchStatus(storedId);
            if (next && isPeriodDownloadActive(next.status)) startPolling(storedId);
          }
          return;
        }
        setStatusLabel("");
        enqueueSnackbar(getApiErrorMessage(error, "Не удалось запустить загрузку"), {
          variant: "error",
        });
      } finally {
        if (!cancelledRef.current) setStarting(false);
      }
    },
    [applyRemote, enqueueSnackbar, fetchStatus, startPolling],
  );

  const startDownload = useCallback(async () => {
    if (starting || isPeriodDownloadActive(status)) return;
    const errors = validatePeriodInputs(startInput, stopInput);
    if (errors) {
      setFieldErrors({ start: errors.start || "", stop: errors.stop || "" });
      return;
    }
    setFieldErrors({ start: "", stop: "" });
    await runStart({
      start: toApiPeriodDate(startInput),
      stop: toApiPeriodDate(stopInput),
      allowUnfiltered: false,
    });
  }, [runStart, startInput, starting, status, stopInput]);

  const confirmAllowUnfiltered = useCallback(async () => {
    const { start, stop } = pendingPeriodRef.current;
    if (!start || !stop) {
      setAutoFilterPromptOpen(false);
      return;
    }
    await runStart({ start, stop, allowUnfiltered: true });
  }, [runStart]);

  const confirmEnableFilter = useCallback(
    async (enableAutoFilter) => {
      if (typeof enableAutoFilter !== "function") return;
      try {
        setStarting(true);
        await enableAutoFilter();
      } catch (error) {
        enqueueSnackbar(getApiErrorMessage(error, "Не удалось включить автофильтр"), {
          variant: "error",
        });
        setStarting(false);
        return;
      }
      setStarting(false);
      const { start, stop } = pendingPeriodRef.current;
      if (!start || !stop) {
        setAutoFilterPromptOpen(false);
        return;
      }
      await runStart({ start, stop, allowUnfiltered: false });
    },
    [enqueueSnackbar, runStart],
  );

  const dismissAutoFilterPrompt = useCallback(() => {
    setAutoFilterPromptOpen(false);
  }, []);

  useEffect(() => {
    cancelledRef.current = false;

    if (!open) {
      stopPolling();
      // Закрыли настройки: «Готово»/ошибку больше не поднимаем; активную задачу оставляем в storage
      if (!isPeriodDownloadActive(statusRef.current)) {
        clearTerminalStorage();
        resetTerminalUi({ setStatus, setStatusLabel, setResultMessage });
      }
      return undefined;
    }

    const yesterdayValue = getYesterdayMoscowInputValue();
    setStartInputState(yesterdayValue);
    setStopInputState(yesterdayValue);
    setFieldErrors({ start: "", stop: "" });
    setAutoFilterPromptOpen(false);

    const storedId = readStoredPeriodDownloadId();
    if (storedId) {
      downloadIdRef.current = storedId;
      fetchStatus(storedId).then((next) => {
        if (!next) return;
        if (isPeriodDownloadActive(next.status)) {
          startPolling(storedId);
          return;
        }
        // Терминальный статус при открытии: показали один раз, id из storage уже снят в applyRemote
      });
    } else {
      resetTerminalUi({ setStatus, setStatusLabel, setResultMessage });
    }

    return () => {
      cancelledRef.current = true;
      stopPolling();
    };
  }, [open, clearTerminalStorage, fetchStatus, startPolling, stopPolling]);

  const busy = starting || isPeriodDownloadActive(status);

  return {
    startInput,
    stopInput,
    setStartInput,
    setStopInput,
    fieldErrors,
    status,
    statusLabel,
    resultMessage,
    busy,
    starting,
    maxDate: getYesterdayMoscowInputValue(),
    autoFilterPromptOpen,
    startDownload,
    confirmAllowUnfiltered,
    confirmEnableFilter,
    dismissAutoFilterPrompt,
  };
}
