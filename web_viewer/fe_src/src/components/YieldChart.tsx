import { memo, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import ReactECharts from "./echarts";
import type { EChartsOption } from "echarts";
import "./YieldChart.css";

import { fixedIfNeed, roundTo } from "./utils";

interface IProps {
  label: "today" | "total";
  totalYield: number;
  charge: number;
  gridExport: number;
}
function YieldChart({ totalYield, charge, gridExport, label }: IProps) {
  const { t } = useTranslation();
  const [isDark, setIsDark] = useState(window.matchMedia("(prefers-color-scheme: dark)").matches);
  let load, loadPercent, chargePercent, exportPercent;
  if (!totalYield) {
    load = 0;
    loadPercent = 0;
    chargePercent = 0;
    exportPercent = 0;
  } else {
    load = totalYield - charge - gridExport;
    loadPercent = fixedIfNeed((load / totalYield) * 100);
    chargePercent = fixedIfNeed((charge / totalYield) * 100);
    exportPercent = fixedIfNeed((gridExport / totalYield) * 100);
  }
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    // This callback will fire if the preferred color scheme changes without a reload
    const handler = (evt: MediaQueryListEvent) => setIsDark(evt.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  const option = useMemo<EChartsOption>(() => {
    const labels = [
      t("chart.consumption", { context: label }),
      t("chart.batteryCharged", { context: label }),
      t("chart.exportToGrid", { context: label }),
    ];
    const values = [roundTo(load), roundTo(charge), roundTo(gridExport)];
    return {
      backgroundColor: "transparent",
      color: ["#FF718F", "#5CC9A0", "#F2A474"],
      series: [
        {
          type: "pie",
          radius: ["0%", "90%"],
          center: ["50%", "50%"],
          avoidLabelOverlap: false,
          label: { show: false },
          labelLine: { show: false },
          data: labels.map((name, i) => ({ name, value: values[i] })),
        },
      ],
      tooltip: { trigger: "item", formatter: "{b}: {c} kWh ({d}%)" },
      legend: { show: false },
    };
  }, [t, label, load, charge, gridExport]);

  return (
    <div className="yield-chart row flex-1">
      <div className="texts col flex-1 align-start justify-space-between">
        <div className="yield-chart-load">
          {t("chart.consumption", { context: label })} {loadPercent}%
        </div>
        <div className="yield-chart-charge">
          {t("chart.batteryCharged", { context: label })} {chargePercent}%
        </div>
        <div className="yield-chart-export">
          {t("chart.exportToGrid", { context: label })} {exportPercent}%
        </div>
        <div className="yield-chart-total">
          <strong>
            {t("chart.total", { context: label })} {roundTo(totalYield)} kWh
          </strong>
        </div>
      </div>
      <div className="chart row align-center">
        <ReactECharts option={option} style={{ height: 110, width: 110 }} notMerge lazyUpdate theme={isDark ? "dark" : undefined} />
      </div>
    </div>
  );
}

export default memo(YieldChart);
