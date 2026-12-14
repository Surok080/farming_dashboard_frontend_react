import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  InputAdornment,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import { useSnackbar } from "notistack";
import {
  getApiErrorMessage,
  getAutoReportSettings,
  postAutoReportSettings,
} from "../../../api/notifications";
import {
  getMonitoringAutoDownloadStatus,
  getMonitoringFilterSettings,
  postMonitoringFilterSettings,
  toggleMonitoringAutoDownload,
} from "../../../api/monitoring";
import { DEFAULT_FILTER_SETTINGS, DEFAULT_REPORT_SETTINGS, isSendTimeAllowed } from "./monitoringAutoFilter";
import { formatSecondsAsTime, parseTimeToSeconds } from "./monitoringUtils";
import PeriodDownloadSection from "./PeriodDownloadSection";
import ReportMailingsSection from "./ReportMailingsSection";
import { useMonitoringPeriodDownload } from "./useMonitoringPeriodDownload";

const EMPTY_FIELD_ERRORS = {
  percent: "",
  interval: "",
  speed: "",
  sendTime: "",
};

const parseFiniteNumber = (value) => {
  const raw = String(value ?? "").trim().replace(",", ".");
  if (raw === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
};

const parsePercent = (value) => {
  const n = parseFiniteNumber(value);
  if (n == null || n < 0 || n > 100) return null;
  return n;
};

const pickNumber = (value, fallback) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const pickBool = (value, fallback) => (value == null ? Boolean(fallback) : Boolean(value));

const asObject = (data) => (data && typeof data === "object" && !Array.isArray(data) ? data : {});

const filterFieldsFrom = (data, fallback) => {
  const source = asObject(data);
  const base = fallback ?? DEFAULT_FILTER_SETTINGS;
  return {
    enabled: source.enabled == null ? Boolean(base.enabled) : Boolean(source.enabled),
    min_agro_zone_percent: pickNumber(source.min_agro_zone_percent, base.min_agro_zone_percent),
    min_visit_interval_seconds: pickNumber(source.min_visit_interval_seconds, base.min_visit_interval_seconds),
    min_speed_kmh: pickNumber(source.min_speed_kmh, base.min_speed_kmh),
    max_speed_kmh: pickNumber(source.max_speed_kmh, base.max_speed_kmh),
  };
};

const reportFieldsFrom = (data, fallback) => {
  const source = asObject(data);
  const base = fallback ?? DEFAULT_REPORT_SETTINGS;
  const raw = typeof source.send_time === "string" ? source.send_time.trim() : "";
  const match = /^(\d{2}:\d{2})/.exec(raw);
  return {
    enabled: source.enabled == null ? Boolean(base.enabled) : Boolean(source.enabled),
    send_time: match ? match[1] : raw || base.send_time,
    send_agro_zones_enabled: pickBool(source.send_agro_zones_enabled, base.send_agro_zones_enabled),
    send_equipment_enabled: pickBool(source.send_equipment_enabled, base.send_equipment_enabled),
    send_excel_enabled: pickBool(source.send_excel_enabled, base.send_excel_enabled),
  };
};

const MonitoringSettingsDialog = ({ open, onClose, onFilterSaved }) => {
  const { enqueueSnackbar } = useSnackbar();

  const [autoEnabled, setAutoEnabled] = useState(false);
  const [statusLoading, setStatusLoading] = useState(false);
  const [toggleLoading, setToggleLoading] = useState(false);

  const [settingsLoading, setSettingsLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const [filterEnabled, setFilterEnabled] = useState(DEFAULT_FILTER_SETTINGS.enabled);
  const [filterSwitchLoading, setFilterSwitchLoading] = useState(false);
  const [reportSwitchLoading, setReportSwitchLoading] = useState(false);
  const persistedFilterRef = useRef(DEFAULT_FILTER_SETTINGS);
  const persistedReportRef = useRef(DEFAULT_REPORT_SETTINGS);
  const [percentInput, setPercentInput] = useState(String(DEFAULT_FILTER_SETTINGS.min_agro_zone_percent));
  const [visitIntervalInput, setVisitIntervalInput] = useState(
    formatSecondsAsTime(DEFAULT_FILTER_SETTINGS.min_visit_interval_seconds),
  );
  const [minSpeedInput, setMinSpeedInput] = useState(String(DEFAULT_FILTER_SETTINGS.min_speed_kmh));
  const [maxSpeedInput, setMaxSpeedInput] = useState(String(DEFAULT_FILTER_SETTINGS.max_speed_kmh));
  const [reportEnabled, setReportEnabled] = useState(DEFAULT_REPORT_SETTINGS.enabled);
  const [sendTime, setSendTime] = useState(DEFAULT_REPORT_SETTINGS.send_time);
  const [sendAgroZones, setSendAgroZones] = useState(DEFAULT_REPORT_SETTINGS.send_agro_zones_enabled);
  const [sendEquipment, setSendEquipment] = useState(DEFAULT_REPORT_SETTINGS.send_equipment_enabled);
  const [sendExcel, setSendExcel] = useState(DEFAULT_REPORT_SETTINGS.send_excel_enabled);
  const [fieldErrors, setFieldErrors] = useState(EMPTY_FIELD_ERRORS);

  const periodDownload = useMonitoringPeriodDownload({ open });

  const applyFilterFields = useCallback((fields) => {
    const next = {
      enabled: Boolean(fields.enabled),
      min_agro_zone_percent: fields.min_agro_zone_percent,
      min_visit_interval_seconds: fields.min_visit_interval_seconds,
      min_speed_kmh: fields.min_speed_kmh,
      max_speed_kmh: fields.max_speed_kmh,
    };
    persistedFilterRef.current = next;
    setFilterEnabled(next.enabled);
    setPercentInput(String(next.min_agro_zone_percent));
    setVisitIntervalInput(formatSecondsAsTime(next.min_visit_interval_seconds));
    setMinSpeedInput(String(next.min_speed_kmh));
    setMaxSpeedInput(String(next.max_speed_kmh));
  }, []);

  const applyReportFields = useCallback((fields) => {
    const hasText = Boolean(fields.send_agro_zones_enabled || fields.send_equipment_enabled);
    const next = {
      enabled: Boolean(fields.enabled),
      send_time: fields.send_time,
      send_agro_zones_enabled: Boolean(fields.send_agro_zones_enabled),
      send_equipment_enabled: Boolean(fields.send_equipment_enabled),
      send_excel_enabled: hasText ? Boolean(fields.send_excel_enabled) : false,
    };
    persistedReportRef.current = next;
    setReportEnabled(next.enabled);
    setSendTime(next.send_time);
    setSendAgroZones(next.send_agro_zones_enabled);
    setSendEquipment(next.send_equipment_enabled);
    setSendExcel(next.send_excel_enabled);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    const isCancelled = () => cancelled;
    setSettingsLoading(true);
    setLoadFailed(false);
    setFieldErrors(EMPTY_FIELD_ERRORS);

    const loadAutoStatus = async () => {
      setStatusLoading(true);
      try {
        const { data } = await getMonitoringAutoDownloadStatus();
        if (isCancelled()) return;
        setAutoEnabled(Boolean(data?.enabled));
      } catch (error) {
        if (isCancelled()) return;
        enqueueSnackbar(getApiErrorMessage(error, "Не удалось загрузить статус автоскачивания"), {
          variant: "error",
        });
      } finally {
        if (!isCancelled()) setStatusLoading(false);
      }
    };

    const loadFilter = async () => {
      try {
        const { data } = await getMonitoringFilterSettings();
        if (isCancelled()) return;
        applyFilterFields(filterFieldsFrom(data, DEFAULT_FILTER_SETTINGS));
      } catch (error) {
        if (isCancelled()) return;
        if (error?.response?.status === 404) {
          applyFilterFields(DEFAULT_FILTER_SETTINGS);
          return;
        }
        setLoadFailed(true);
        enqueueSnackbar(getApiErrorMessage(error, "Не удалось загрузить настройки фильтра"), {
          variant: "error",
        });
      }
    };

    const loadReport = async () => {
      try {
        const { data } = await getAutoReportSettings();
        if (isCancelled()) return;
        applyReportFields(reportFieldsFrom(data, DEFAULT_REPORT_SETTINGS));
      } catch (error) {
        if (isCancelled()) return;
        if (error?.response?.status === 404) {
          applyReportFields(DEFAULT_REPORT_SETTINGS);
          return;
        }
        setLoadFailed(true);
        enqueueSnackbar(getApiErrorMessage(error, "Не удалось загрузить настройки отчёта"), {
          variant: "error",
        });
      }
    };

    Promise.all([loadAutoStatus(), loadFilter(), loadReport()]).finally(() => {
      if (!isCancelled()) setSettingsLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [open, enqueueSnackbar, applyFilterFields, applyReportFields]);

  const handleFilterToggle = async (event) => {
    const next = event.target.checked;
    if (filterSwitchLoading || settingsLoading || savingRef.current) return;
    setFilterSwitchLoading(true);
    const payload = { ...persistedFilterRef.current, enabled: next };
    try {
      const res = await postMonitoringFilterSettings(payload);
      const saved = filterFieldsFrom(res?.data, payload);
      persistedFilterRef.current = saved;
      setFilterEnabled(saved.enabled);
      onFilterSaved?.(saved);
      if (!saved.enabled) {
        try {
          const reportRes = await getAutoReportSettings();
          const report = reportFieldsFrom(reportRes?.data, persistedReportRef.current);
          applyReportFields(report);
        } catch (reportError) {
          if (reportError?.response?.status === 404) {
            applyReportFields({ ...persistedReportRef.current, enabled: false });
          }
        }
      }
    } catch (error) {
      enqueueSnackbar(getApiErrorMessage(error, "Не удалось изменить автофильтрование"), {
        variant: "error",
      });
    } finally {
      setFilterSwitchLoading(false);
    }
  };

  const enableAutoFilterForPeriod = useCallback(async () => {
    const payload = { ...persistedFilterRef.current, enabled: true };
    const res = await postMonitoringFilterSettings(payload);
    const saved = filterFieldsFrom(res?.data, payload);
    persistedFilterRef.current = saved;
    setFilterEnabled(saved.enabled);
    onFilterSaved?.(saved);
  }, [onFilterSaved]);

  const handleReportToggle = async (event) => {
    const next = event.target.checked;
    if (reportSwitchLoading || settingsLoading || savingRef.current) return;
    setReportSwitchLoading(true);
    const payload = {
      enabled: next,
      send_time: persistedReportRef.current.send_time,
      send_agro_zones_enabled: sendAgroZones,
      send_equipment_enabled: sendEquipment,
      send_excel_enabled: sendExcel,
    };
    try {
      const res = await postAutoReportSettings(payload);
      const saved = reportFieldsFrom(res?.data, payload);
      applyReportFields(saved);
    } catch (error) {
      enqueueSnackbar(getApiErrorMessage(error, "Не удалось изменить уведомления"), {
        variant: "error",
      });
    } finally {
      setReportSwitchLoading(false);
    }
  };

  const handleToggleAuto = async () => {
    setToggleLoading(true);
    try {
      const { data } = await toggleMonitoringAutoDownload();
      setAutoEnabled(Boolean(data?.enabled));
      enqueueSnackbar(
        data?.message || (data?.enabled ? "Автоскачивание включено" : "Автоскачивание выключено"),
        { variant: "success" },
      );
    } catch (error) {
      enqueueSnackbar(getApiErrorMessage(error, "Не удалось изменить автоскачивание"), {
        variant: "error",
      });
    } finally {
      setToggleLoading(false);
    }
  };

  const handleAgroZonesChange = (checked) => {
    setSendAgroZones(checked);
    if (!checked && !sendEquipment) setSendExcel(false);
  };

  const handleEquipmentChange = (checked) => {
    setSendEquipment(checked);
    if (!checked && !sendAgroZones) setSendExcel(false);
  };

  const handleExcelChange = (checked) => {
    if (!(sendAgroZones || sendEquipment)) {
      setSendExcel(false);
      return;
    }
    setSendExcel(checked);
  };

  const handleSave = async () => {
    if (savingRef.current || settingsLoading || loadFailed) return;

    const nextErrors = { ...EMPTY_FIELD_ERRORS };
    const percent = parsePercent(percentInput);
    if (percent == null) {
      nextErrors.percent = "Укажите процент от 0 до 100";
    }
    const seconds = parseTimeToSeconds(visitIntervalInput);
    if (seconds == null) {
      nextErrors.interval = "Укажите время в формате ЧЧ:ММ:СС";
    }
    const minSpeed = parseFiniteNumber(minSpeedInput);
    const maxSpeed = parseFiniteNumber(maxSpeedInput);
    if (minSpeed == null || maxSpeed == null) {
      nextErrors.speed = "Укажите скорость";
    } else if (minSpeed > maxSpeed) {
      nextErrors.speed = "Минимальная скорость не может быть больше максимальной";
    }
    if (!isSendTimeAllowed(sendTime)) {
      nextErrors.sendTime = "Время отправки должно быть с 05:00 до 22:00";
    }
    setFieldErrors(nextErrors);
    if (nextErrors.percent || nextErrors.interval || nextErrors.speed || nextErrors.sendTime) return;

    const hasTextReport = sendAgroZones || sendEquipment;
    const filterPayload = {
      enabled: Boolean(filterEnabled),
      min_agro_zone_percent: percent,
      min_visit_interval_seconds: seconds,
      min_speed_kmh: minSpeed,
      max_speed_kmh: maxSpeed,
    };
    const reportPayload = {
      enabled: Boolean(reportEnabled),
      send_time: sendTime,
      send_agro_zones_enabled: Boolean(sendAgroZones),
      send_equipment_enabled: Boolean(sendEquipment),
      send_excel_enabled: hasTextReport ? Boolean(sendExcel) : false,
    };

    savingRef.current = true;
    setSaving(true);
    try {
      const filterRes = await postMonitoringFilterSettings(filterPayload);
      onFilterSaved?.({
        enabled: filterPayload.enabled,
        min_agro_zone_percent: filterPayload.min_agro_zone_percent,
        min_visit_interval_seconds: filterPayload.min_visit_interval_seconds,
        min_speed_kmh: filterPayload.min_speed_kmh,
        max_speed_kmh: filterPayload.max_speed_kmh,
      });
      try {
        const reportRes = await postAutoReportSettings(reportPayload);
        const savedFilter = filterFieldsFrom(filterRes?.data, filterPayload);
        const savedReport = reportFieldsFrom(reportRes?.data, reportPayload);
        enqueueSnackbar("Настройки сохранены", { variant: "success" });
        applyFilterFields(savedFilter);
        applyReportFields(savedReport);
      } catch (reportError) {
        enqueueSnackbar(getApiErrorMessage(reportError, "Не удалось сохранить настройки отчёта"), {
          variant: "error",
        });
      }
    } catch (error) {
      enqueueSnackbar(getApiErrorMessage(error, "Не удалось сохранить настройки"), {
        variant: "error",
      });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const filterFieldsDisabled = !filterEnabled || settingsLoading || saving;
  const filterSwitchDisabled =
    settingsLoading || saving || filterSwitchLoading || periodDownload.busy;
  const reportSwitchDisabled = settingsLoading || saving || reportSwitchLoading;
  const reportMailingsDisabled = settingsLoading || saving || !reportEnabled;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ pb: 1, textAlign: "left" }}>Настройки мониторинга</DialogTitle>
      <DialogContent sx={{ pt: 1, textAlign: "left" }}>
        <Alert severity="info" sx={{ textAlign: "left", mb: 2 }}>
          Автофильтр помогает в работе, но итоговое решение всегда остаётся за вами. Перед использованием
          результатов рекомендуем проверять операции и при необходимости редактировать их вручную.
        </Alert>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
            gap: 2,
            alignItems: "start",
          }}
        >
          <Card variant="outlined">
            <CardContent>
              <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1 }}>
                Автозагрузка данных
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                Загрузка данных из SMSR (ФортМонитор) за предыдущий календарный день.
              </Typography>

              <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600 }}>
                Автоскачивание
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                Каждое утро автоматически скачиваются данные за предыдущий день.
              </Typography>

              {statusLoading ? (
                <Box display="flex" alignItems="center" gap={1}>
                  <CircularProgress size={20} sx={{ color: "#62A65D" }} />
                  <Typography variant="body2" color="text.secondary">
                    Загрузка статуса…
                  </Typography>
                </Box>
              ) : (
                <FormControlLabel
                  sx={{ ml: 0, alignItems: "flex-start" }}
                  control={
                    <Switch
                      checked={autoEnabled}
                      onChange={handleToggleAuto}
                      disabled={toggleLoading || statusLoading}
                      color="success"
                      inputProps={{ "aria-label": "Автоскачивание" }}
                    />
                  }
                  label={
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                      {autoEnabled ? "Включено" : "Выключено"}
                    </Typography>
                  }
                />
              )}

              <Alert severity="info" sx={{ mt: 2, textAlign: "left" }}>
                Для скачивания нужна настроенная интеграция SMSR в разделе «Внешние сервисы».
              </Alert>
            </CardContent>
          </Card>

          <Card variant="outlined">
            <CardContent>
              <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1 }}>
                Автофильтр операций
              </Typography>
              {settingsLoading ? (
                <Box display="flex" alignItems="center" gap={1} sx={{ mb: 1.5 }}>
                  <CircularProgress size={20} sx={{ color: "#62A65D" }} />
                  <Typography variant="body2" color="text.secondary">
                    Загрузка настроек…
                  </Typography>
                </Box>
              ) : null}
              <FormControlLabel
                sx={{ ml: 0, alignItems: "flex-start", mb: 2 }}
                control={
                  <Switch
                    checked={filterEnabled}
                    onChange={handleFilterToggle}
                    disabled={filterSwitchDisabled}
                    color="success"
                    inputProps={{ "aria-label": "Автофильтр операций" }}
                  />
                }
                label={
                  <Typography variant="body2" sx={{ fontWeight: 500 }}>
                    {filterEnabled ? "Включено" : "Выключено"}
                  </Typography>
                }
              />

              <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <TextField
                  size="small"
                  fullWidth
                  type="number"
                  label="Не показывать агрозоны, % обработки которых меньше"
                  value={percentInput}
                  onChange={(event) => {
                    setPercentInput(event.target.value);
                    setFieldErrors((prev) => ({ ...prev, percent: "" }));
                  }}
                  disabled={filterFieldsDisabled}
                  error={Boolean(fieldErrors.percent)}
                  helperText={fieldErrors.percent || " "}
                  InputLabelProps={{ shrink: true }}
                  inputProps={{ min: 0, max: 100, step: 1, "aria-label": "Процент обработки агрозоны" }}
                />

                <TextField
                  size="small"
                  fullWidth
                  label="Минимальная длительность посещения"
                  value={visitIntervalInput}
                  onChange={(event) => {
                    setVisitIntervalInput(event.target.value);
                    setFieldErrors((prev) => ({ ...prev, interval: "" }));
                  }}
                  disabled={filterFieldsDisabled}
                  error={Boolean(fieldErrors.interval)}
                  helperText={fieldErrors.interval || " "}
                  InputLabelProps={{ shrink: true }}
                  placeholder="00:00:10"
                  inputProps={{
                    pattern: "[0-9]{2}:[0-9]{2}:[0-9]{2}",
                    "aria-label": "Минимальная длительность посещения",
                  }}
                />

                <Box>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                    Средняя рабочая скорость техники (км/час)
                  </Typography>
                  <Box
                    sx={{
                      display: "grid",
                      gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                      gap: 2,
                    }}
                  >
                    <TextField
                      size="small"
                      type="number"
                      value={minSpeedInput}
                      onChange={(event) => {
                        setMinSpeedInput(event.target.value);
                        setFieldErrors((prev) => ({ ...prev, speed: "" }));
                      }}
                      disabled={filterFieldsDisabled}
                      error={Boolean(fieldErrors.speed)}
                      InputProps={{
                        startAdornment: <InputAdornment position="start">от</InputAdornment>,
                      }}
                      inputProps={{ min: 0, step: 1, "aria-label": "Минимальная скорость, км/ч" }}
                    />
                    <TextField
                      size="small"
                      type="number"
                      value={maxSpeedInput}
                      onChange={(event) => {
                        setMaxSpeedInput(event.target.value);
                        setFieldErrors((prev) => ({ ...prev, speed: "" }));
                      }}
                      disabled={filterFieldsDisabled}
                      error={Boolean(fieldErrors.speed)}
                      InputProps={{
                        startAdornment: <InputAdornment position="start">до</InputAdornment>,
                      }}
                      inputProps={{ min: 0, step: 1, "aria-label": "Максимальная скорость, км/ч" }}
                    />
                  </Box>
                  {fieldErrors.speed ? (
                    <Typography variant="caption" color="error" sx={{ display: "block", mt: 0.5 }}>
                      {fieldErrors.speed}
                    </Typography>
                  ) : null}
                </Box>
              </Box>
            </CardContent>
          </Card>

          <PeriodDownloadSection
            startInput={periodDownload.startInput}
            stopInput={periodDownload.stopInput}
            onStartChange={periodDownload.setStartInput}
            onStopChange={periodDownload.setStopInput}
            fieldErrors={periodDownload.fieldErrors}
            maxDate={periodDownload.maxDate}
            busy={periodDownload.busy}
            starting={periodDownload.starting}
            status={periodDownload.status}
            statusLabel={periodDownload.statusLabel}
            resultMessage={periodDownload.resultMessage}
            onStartDownload={periodDownload.startDownload}
            autoFilterPromptOpen={periodDownload.autoFilterPromptOpen}
            onConfirmEnableFilter={() => periodDownload.confirmEnableFilter(enableAutoFilterForPeriod)}
            onConfirmAllowUnfiltered={periodDownload.confirmAllowUnfiltered}
            onDismissAutoFilterPrompt={periodDownload.dismissAutoFilterPrompt}
            filterActionLoading={filterSwitchLoading}
          />

          <ReportMailingsSection
            agroZonesEnabled={sendAgroZones}
            equipmentEnabled={sendEquipment}
            excelEnabled={sendExcel}
            onAgroZonesChange={handleAgroZonesChange}
            onEquipmentChange={handleEquipmentChange}
            onExcelChange={handleExcelChange}
            disabled={reportMailingsDisabled}
          />

          <Card variant="outlined">
            <CardContent>
              <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1 }}>
                Автоматизированные уведомления
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                Ежедневный отчёт по операциям, прошедшим проверку автофильтра
              </Typography>
              <FormControlLabel
                sx={{ ml: 0, alignItems: "flex-start", mb: 1 }}
                control={
                  <Switch
                    checked={reportEnabled}
                    onChange={handleReportToggle}
                    disabled={reportSwitchDisabled}
                    color="success"
                    inputProps={{ "aria-label": "Автоматизированные уведомления" }}
                  />
                }
                label={
                  <Typography variant="body2" sx={{ fontWeight: 500 }}>
                    {reportEnabled ? "Включено" : "Выключено"}
                  </Typography>
                }
              />
              <TextField
                size="small"
                fullWidth
                type="time"
                label="Время отправки"
                value={sendTime}
                onChange={(event) => {
                  setSendTime(event.target.value);
                  setFieldErrors((prev) => ({ ...prev, sendTime: "" }));
                }}
                disabled={settingsLoading || saving}
                error={Boolean(fieldErrors.sendTime)}
                helperText={fieldErrors.sendTime || "Можно указать время с 05:00 до 22:00"}
                InputLabelProps={{ shrink: true }}
                inputProps={{ "aria-label": "Время отправки", step: 60 }}
                sx={{ mb: 1.5, maxWidth: 280 }}
              />
              <Typography variant="body2" color="text.secondary">
                Чтобы отчёт уходил в MAX, подключите чат в Общие настройки → Уведомления
              </Typography>
            </CardContent>
          </Card>
        </Box>
      </DialogContent>
      <DialogActions sx={{ p: 2, justifyContent: "flex-end" }}>
        <Button
          onClick={handleSave}
          variant="contained"
          disabled={settingsLoading || saving || loadFailed}
          sx={{
            textTransform: "none",
            backgroundColor: "#62A65D",
            boxShadow: "none",
            "&:hover": { backgroundColor: "#4f8f4b", boxShadow: "none" },
          }}
        >
          {saving ? "Сохранение…" : "Сохранить"}
        </Button>
        <Button onClick={onClose} variant="outlined" sx={{ textTransform: "none" }}>
          Закрыть
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default MonitoringSettingsDialog;
