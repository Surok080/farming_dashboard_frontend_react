import React from "react";
import {
  Card,
  CardContent,
  Checkbox,
  FormControlLabel,
  FormGroup,
  Tooltip,
  Typography,
} from "@mui/material";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";

const ReportMailingsSection = ({
  agroZonesEnabled,
  equipmentEnabled,
  excelEnabled,
  onAgroZonesChange,
  onEquipmentChange,
  onExcelChange,
  disabled = false,
}) => {
  const excelDisabled = disabled || !(agroZonesEnabled || equipmentEnabled);

  return (
    <Card variant="outlined">
      <CardContent>
        <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1 }}>
          Рассылки отчетов
        </Typography>
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ mb: 1.5, display: "flex", alignItems: "center", gap: 0.5 }}
        >
          Настройки автоматической рассылки отчетов
          <Tooltip title="Отчёты отправляются в мессенджер MAX">
            <InfoOutlinedIcon fontSize="small" sx={{ color: "text.secondary" }} />
          </Tooltip>
        </Typography>

        <FormGroup>
          <FormControlLabel
            control={
              <Checkbox
                checked={Boolean(agroZonesEnabled)}
                onChange={(event) => onAgroZonesChange(event.target.checked)}
                disabled={disabled}
                color="success"
                inputProps={{ "aria-label": "Ежедневный отчёт по агрозонам" }}
              />
            }
            label="Ежедневный отчёт по агрозонам за предыдущий день"
          />
          <FormControlLabel
            control={
              <Checkbox
                checked={Boolean(equipmentEnabled)}
                onChange={(event) => onEquipmentChange(event.target.checked)}
                disabled={disabled}
                color="success"
                inputProps={{ "aria-label": "Ежедневный отчёт по технике" }}
              />
            }
            label="Ежедневный отчёт по технике за предыдущий день"
          />
          <FormControlLabel
            control={
              <Checkbox
                checked={Boolean(excelEnabled)}
                onChange={(event) => onExcelChange(event.target.checked)}
                disabled={excelDisabled}
                color="success"
                inputProps={{ "aria-label": "Отправка отчёта в Excel" }}
              />
            }
            label="Отправка отчёта в документе Excel"
          />
        </FormGroup>
      </CardContent>
    </Card>
  );
};

export default ReportMailingsSection;
