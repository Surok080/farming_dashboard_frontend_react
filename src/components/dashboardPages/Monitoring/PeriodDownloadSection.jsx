import React from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  IconButton,
  LinearProgress,
  TextField,
  Typography,
} from "@mui/material";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import { PERIOD_STATUS } from "./periodDownloadUtils";

const PeriodDownloadSection = ({
  startInput,
  stopInput,
  onStartChange,
  onStopChange,
  fieldErrors,
  maxDate,
  busy,
  status,
  progressPercent,
  statusLabel,
  resultMessage,
  onStartDownload,
  autoFilterPromptOpen,
  onConfirmEnableFilter,
  onConfirmAllowUnfiltered,
  onDismissAutoFilterPrompt,
  filterActionLoading = false,
}) => {
  const showProgress = status === PERIOD_STATUS.QUEUED || status === PERIOD_STATUS.RUNNING;
  const showResult =
    status === PERIOD_STATUS.SUCCESS || status === PERIOD_STATUS.FAILED || Boolean(resultMessage);

  return (
    <Box>
      <Card variant="outlined">
        <CardContent>
          <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1 }}>
            Извлечь данные по мониторингу за выбранный период времени
          </Typography>

          <Box
            sx={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "flex-start",
              gap: 1.5,
              mb: 1,
            }}
          >
            <TextField
              size="small"
              type="date"
              label="Дата начала"
              value={startInput}
              onChange={(event) => onStartChange(event.target.value)}
              disabled={busy}
              error={Boolean(fieldErrors?.start)}
              helperText={fieldErrors?.start || " "}
              InputLabelProps={{ shrink: true }}
              inputProps={{
                max: maxDate,
                "aria-label": "Дата начала периода загрузки",
              }}
              sx={{ minWidth: 160, flex: "1 1 140px" }}
            />
            <TextField
              size="small"
              type="date"
              label="Дата окончания"
              value={stopInput}
              onChange={(event) => onStopChange(event.target.value)}
              disabled={busy}
              error={Boolean(fieldErrors?.stop)}
              helperText={fieldErrors?.stop || " "}
              InputLabelProps={{ shrink: true }}
              inputProps={{
                max: maxDate,
                "aria-label": "Дата окончания периода загрузки",
              }}
              sx={{ minWidth: 160, flex: "1 1 140px" }}
            />
            <IconButton
              onClick={onStartDownload}
              disabled={busy}
              aria-label="Запустить загрузку за период"
              sx={{
                mt: 0.5,
                color: "#fff",
                backgroundColor: "#62A65D",
                "&:hover": { backgroundColor: "#4f8f4b" },
                "&.Mui-disabled": { backgroundColor: "rgba(98, 166, 93, 0.4)", color: "#fff" },
              }}
            >
              <PlayArrowIcon />
            </IconButton>
          </Box>

          <Typography variant="body2" color="text.secondary" sx={{ mb: showProgress || showResult ? 1.5 : 0 }}>
            Выгрузить данные за период до 1 месяца
          </Typography>

          {showProgress ? (
            <Box sx={{ mt: 0.5 }}>
              <Box sx={{ display: "flex", justifyContent: "space-between", mb: 0.5 }}>
                <Typography variant="body2">{statusLabel || "Скачивается"}</Typography>
                <Typography variant="body2">{`${progressPercent}%`}</Typography>
              </Box>
              <LinearProgress
                variant="determinate"
                value={progressPercent}
                sx={{
                  height: 8,
                  borderRadius: 1,
                  backgroundColor: "rgba(98, 166, 93, 0.2)",
                  "& .MuiLinearProgress-bar": { backgroundColor: "#62A65D" },
                }}
              />
            </Box>
          ) : null}

          {showResult && !showProgress ? (
            <Alert
              severity={status === PERIOD_STATUS.FAILED ? "error" : "success"}
              sx={{ mt: 1, textAlign: "left" }}
            >
              {statusLabel}
              {resultMessage ? ` — ${resultMessage}` : ""}
            </Alert>
          ) : null}
        </CardContent>
      </Card>

      <Dialog open={autoFilterPromptOpen} onClose={onDismissAutoFilterPrompt}>
        <DialogTitle>Автофильтр выключен</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Автофильтр выключен. Можно включить фильтр и запустить загрузку или подтвердить загрузку
            без фильтрации — строки не пройдут автоматическую проверку.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2, flexWrap: "wrap", gap: 1 }}>
          <Button onClick={onDismissAutoFilterPrompt} disabled={filterActionLoading || busy}>
            Отмена
          </Button>
          <Button
            onClick={onConfirmAllowUnfiltered}
            disabled={filterActionLoading || busy}
            sx={{ textTransform: "none" }}
          >
            Скачать без фильтрации
          </Button>
          <Button
            onClick={onConfirmEnableFilter}
            variant="contained"
            disabled={filterActionLoading || busy}
            sx={{
              textTransform: "none",
              backgroundColor: "#62A65D",
              boxShadow: "none",
              "&:hover": { backgroundColor: "#4f8f4b", boxShadow: "none" },
            }}
          >
            Включить фильтр
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default PeriodDownloadSection;
