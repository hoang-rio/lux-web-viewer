import { memo, useMemo } from "react";
import ReactECharts from "../echarts";
import type { EChartsOption } from "echarts";
import { useTranslation } from "react-i18next";

export interface BarChartSeries {
  name: string;
  data: { x: number | string; y: number }[];
}

interface BarChartProps {
  series: BarChartSeries[];
  isDark: boolean;
  xAxisMin?: number;
  xAxisMax?: number;
  xAxisLabelFormat?: "day" | "category";
}

function BarChart({ series, isDark, xAxisMin, xAxisMax, xAxisLabelFormat }: BarChartProps) {
  const { t } = useTranslation();

  const option = useMemo<EChartsOption>(() => {
    const isCategory = xAxisLabelFormat === "category" || (xAxisMin == null && xAxisMax == null);
    return {
      backgroundColor: "transparent",
      color: [
        "rgb(112, 173, 70)",
        "rgb(90, 155, 213)",
        "rgb(64, 38, 198)",
        "rgb(246, 104, 103)",
        "rgb(153, 107, 31)",
        "rgb(255, 164, 97)",
      ],
      legend: {
        show: true,
        top: 0,
        left: 0,
        textStyle: { color: isDark ? "#ddd" : "#333" },
      },
      grid: { left: 60, right: 20, top: 50, bottom: 35, containLabel: false },
      tooltip: {
        trigger: "axis",
        formatter: (params: unknown) => {
          const items = (Array.isArray(params) ? params : [params]) as Array<{
            seriesName: string;
            value: [number | string, number] | number;
            marker: string;
            axisValueLabel?: string;
            name?: string;
          }>;
          if (!items.length) return "";
          const first = items[0].value;
          const rawX = Array.isArray(first) ? first[0] : (items[0].name ?? "");
          const header = typeof rawX === "number"
            ? new Date(rawX).toLocaleDateString()
            : String(rawX);
          const lines = items.map((it) => {
            const v = Array.isArray(it.value) ? it.value[1] : it.value;
            return `${it.marker}${it.seriesName}: ${v ?? 0} kWh`;
          });
          return `<div>${header}</div>${lines.join("<br/>")}`;
        },
      },
      xAxis: isCategory
        ? {
            type: "category",
            data: (series[0]?.data ?? []).map((d) => d.x as string),
            axisLabel: { color: isDark ? "#ccc" : "#666" },
            axisLine: { lineStyle: { color: isDark ? "#555" : "#ccc" } },
          }
        : {
            type: "time",
            min: xAxisMin,
            max: xAxisMax,
            axisLabel: {
              color: isDark ? "#ccc" : "#666",
              formatter: xAxisLabelFormat === "day"
                ? (value: number) => String(new Date(value).getDate())
                : undefined,
            },
            axisLine: { lineStyle: { color: isDark ? "#555" : "#ccc" } },
            splitLine: { show: false },
          },
      yAxis: {
        type: "value",
        name: t("chart.energy"),
        nameLocation: "middle",
        nameGap: 45,
        nameTextStyle: { color: isDark ? "#ccc" : "#666" },
        axisLabel: { color: isDark ? "#ccc" : "#666" },
        splitLine: { lineStyle: { color: isDark ? "#333" : "#eee" } },
      },
      series: series.map((s) => ({
        name: s.name,
        type: "bar" as const,
        data: isCategory ? s.data.map((d) => d.y) : s.data.map((d) => [d.x, d.y]),
        emphasis: { focus: "series" as const },
        large: true,
      })),
    };
  }, [series, isDark, xAxisMin, xAxisMax, xAxisLabelFormat, t]);

  return <ReactECharts option={option} style={{ height: 400 }} notMerge lazyUpdate theme={isDark ? "dark" : undefined} />;
}

export default memo(BarChart);
