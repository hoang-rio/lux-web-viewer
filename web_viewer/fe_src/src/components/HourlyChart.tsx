import {
  ForwardedRef,
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import "./HourlyChart.css";
import ReactECharts from "./echarts";
import type { EChartsOption } from "echarts";
import { IClassNameProps, INotificationData, IUpdateChart, SeriesItem } from "../Intefaces";
import Loading from "./Loading";
import { useTranslation } from "react-i18next";
import { apiGetJsonOrThrow } from "../utils/fetchUtil";
import { buildNotificationMarkPoints, parseServerTimestamp } from "./utils";

interface HourlyChartProps extends IClassNameProps {
  selectedInverterId?: string;
  authToken?: string;
}

const HourlyChart = forwardRef(
  ({ className, selectedInverterId, authToken }: HourlyChartProps, ref: ForwardedRef<IUpdateChart>) => {
    const { t, i18n } = useTranslation();
    const SOLAR_PV_SERIE_NAME = t("chart.solarPV");
    const BATTERY_SERIE_NAME = t("chart.battery");
    const GRID_SERIE_NAME = t("chart.grid");

    const [chartData, setChartData] = useState<never[][]>([]);
    const [notifications, setNotifications] = useState<INotificationData[]>([]);
    const [isDark, setIsDark] = useState(
      window.matchMedia("(prefers-color-scheme: dark)").matches
    );
    const isFetchingRef = useRef<boolean>(false);
    const isFetchingNotificationsRef = useRef<boolean>(false);
    const [isAutoUpdate, setIsAutoUpdate] = useState(true);
    const [selectedDayStart, setSelectedDayStart] = useState(() => {
      const now = new Date();
      now.setHours(0, 0, 0, 0);
      return now;
    });
    // Helper to format date as YYYY-MM-DD in local time
    function formatLocalDate(date: Date) {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    }
    // Use string for selectedDate to avoid timezone issues
    const [selectedDate, setSelectedDate] = useState(() => {
      const now = new Date();
      return formatLocalDate(now);
    });
    const [isLoading, setIsLoading] = useState(false);

    // Track if today is selected
    const isTodaySelectedRef = useRef(true);
    const selectedDateRef = useRef(selectedDate);

    // Track last updated day for min/max date
    const lastDateStrRef = useRef(formatLocalDate(new Date()));

    const seriesData = useMemo(() => {
      const pvSeries: SeriesItem[] = [];
      const batterySeries: SeriesItem[] = [];
      const gridSeries: SeriesItem[] = [];
      const consumptionSeries: SeriesItem[] = [];
      const socSeries: SeriesItem[] = [];

      chartData.forEach((item) => {
        // hourly_chart.datetime is server-local "YYYY-MM-DD HH:mm:ss"; parse it via
        // the shared helper because Date parsing of the space form is not spec-guaranteed.
        const time = parseServerTimestamp(item[1]);
        pvSeries.push({ x: time, y: item[2] });
        batterySeries.push({ x: time, y: item[3] });
        gridSeries.push({ x: time, y: item[4] });
        consumptionSeries.push({ x: time, y: item[5] });
        socSeries.push({ x: time, y: item[6] });
      });
      return { pvSeries, batterySeries, gridSeries, consumptionSeries, socSeries };
    }, [chartData]);

    const fetchChart = useCallback(async (dateStr?: string) => {
      if (isFetchingRef.current) {
        return;
      }
      isFetchingRef.current = true;
      setIsLoading(true);
      const dStr = dateStr || selectedDateRef.current;
      const params = new URLSearchParams();
      params.set("date", dStr);
      if (selectedInverterId) {
        params.set("inverter_id", selectedInverterId);
      }
      const path = `/hourly-chart?${params.toString()}`;
      const json = await apiGetJsonOrThrow<never[][]>(path, { withAuth: Boolean(authToken) });
      setChartData(json);
      setIsLoading(false);
      isFetchingRef.current = false;
    }, [authToken, selectedInverterId]);

    const notificationMarkPoints = useMemo(
      () =>
        buildNotificationMarkPoints(
          notifications,
          i18n.t("hourlyChart.notifiedAt")
        ),
      [i18n, notifications]
    );

    const fetchNotifications = useCallback(
      async (dateStr?: string) => {
        if (isFetchingNotificationsRef.current) {
          return;
        }
        isFetchingNotificationsRef.current = true;
        try {
          const dStr = dateStr || selectedDateRef.current;
          const params = new URLSearchParams();
          params.set("date", dStr);
          if (selectedInverterId) {
            params.set("inverter_id", selectedInverterId);
          }
          const path = `/notification-history?${params.toString()}`;
          const json = await apiGetJsonOrThrow<{
            notifications: INotificationData[];
          }>(path, { withAuth: Boolean(authToken) });
          setNotifications(json.notifications ?? []);
        } catch (e) {
          console.error("Failed to fetch notification history", e);
        } finally {
          isFetchingNotificationsRef.current = false;
        }
      },
      [authToken, selectedInverterId]
    );

    useImperativeHandle(
      ref,
      (): IUpdateChart => ({
        refreshNotifications() {
          // A new notification can only appear within today's visible range,
          // so a past date needs no refresh.
          if (formatLocalDate(new Date()) !== selectedDateRef.current) {
            return;
          }
          fetchNotifications();
        },
        updateItem(hourlyItem) {
          if (!isAutoUpdate) {
            return;
          }
          // Only update if selectedDate is today
          const todayStr = formatLocalDate(new Date());
          if (selectedDate !== todayStr) {
            return;
          }
          const lastItem = chartData[chartData.length - 1];
          if (
            !lastItem ||
            JSON.stringify(lastItem) === JSON.stringify(hourlyItem)
          ) {
            return;
          }
          const newChartData = [...chartData];
          if (lastItem[0] === hourlyItem[0]) {
            newChartData.splice(chartData.length - 1, 1, hourlyItem);
          } else {
            newChartData.push(hourlyItem);
          }
          setChartData(newChartData);
        },
      })
    );

    // Memoize min and max date for the date input
    const [minDateStr, setMinDateStr] = useState(() => {
      const minDate = new Date();
      minDate.setDate(minDate.getDate() - 29);
      return formatLocalDate(minDate);
    });
    const [maxDateStr, setMaxDateStr] = useState(() => {
      const maxDate = new Date();
      return formatLocalDate(maxDate);
    });

    // Helper to update min/max date strings
    const updateMinMaxDateStr = useCallback(() => {
      const minDate = new Date();
      minDate.setDate(minDate.getDate() - 29);
      setMinDateStr(formatLocalDate(minDate));
      const maxDate = new Date();
      setMaxDateStr(formatLocalDate(maxDate));
    }, []);

    const onVisibilityChange = useCallback(() => {
      if (!document.hidden) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const todayStr = formatLocalDate(today);
        // Only update min/max date if today has changed
        if (lastDateStrRef.current !== todayStr) {
          updateMinMaxDateStr();
          lastDateStrRef.current = todayStr;
        }
        // Only run logic if today is selected
        if (isTodaySelectedRef.current === true) {
          const shouldFetch = selectedDate !== todayStr || isAutoUpdate;
          if (selectedDate !== todayStr) {
            setSelectedDate(todayStr);
            setSelectedDayStart(today);
          }
          if (shouldFetch) {
            fetchChart(todayStr);
            fetchNotifications(todayStr);
          }
        }
      }
    }, [
      isAutoUpdate,
      fetchChart,
      fetchNotifications,
      selectedDate,
      updateMinMaxDateStr,
    ]);

    useEffect(() => {
      document.addEventListener("visibilitychange", onVisibilityChange);
      return () => {
        document.removeEventListener("visibilitychange", onVisibilityChange);
      };
    }, [onVisibilityChange]);

    useEffect(() => {
      const doInitialAction = async () => {
        await fetchChart();
        await fetchNotifications();
        updateMinMaxDateStr(); // Also update min/max date on mount
      }
      // Fetch initial chart data when component mounts
      doInitialAction();
      lastDateStrRef.current = formatLocalDate(new Date());
    }, [fetchChart, fetchNotifications, updateMinMaxDateStr]);

    useEffect(() => {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      const handler = (evt: MediaQueryListEvent) => setIsDark(evt.matches);
      mq.addEventListener("change", handler);
      return () => mq.removeEventListener("change", handler);
    }, []);

    const toggleAutoUpdate = useCallback(() => {
      if (!isAutoUpdate) {
        fetchChart();
        fetchNotifications();
      }
      setIsAutoUpdate(!isAutoUpdate);
    }, [isAutoUpdate, fetchChart, fetchNotifications]);

    const option = useMemo<EChartsOption>(() => {
      const toData = (s: SeriesItem[]) => s.map((p) => [p.x, p.y]);
      const names = {
        solar: SOLAR_PV_SERIE_NAME,
        battery: BATTERY_SERIE_NAME,
        grid: GRID_SERIE_NAME,
        consumption: i18n.t("chart.consumption"),
        soc: i18n.t("chart.soc"),
      };
      return {
        backgroundColor: "transparent",
        color: [
          "rgb(112, 173, 70)",
          "rgb(90, 155, 213)",
          "rgb(246, 104, 103)",
          "rgb(255, 164, 97)",
          "rgb(128, 0, 128)",
        ],
        legend: { top: 0, right: 10, textStyle: { color: isDark ? "#ddd" : "#333" } },
        grid: { left: 60, right: 60, top: 55, bottom: 35, containLabel: false },
        tooltip: {
          trigger: "axis",
          formatter: (params: unknown) => {
            const items = (Array.isArray(params) ? params : [params]) as Array<{
              seriesName: string;
              value: [number, number];
              marker: string;
              dataIndex: number;
              axisValue: number;
            }>;
            if (!items.length) return "";
            const axisVal = items[0].axisValue ?? (items[0].value?.[0]);
            const header = new Date(axisVal).toLocaleString();
            const byName = new Map(items.map((it) => [it.seriesName, it.value?.[1]]));
            const lines = items.map((it) => {
              const val = it.value?.[1] ?? 0;
              if (it.seriesName === names.soc) {
                return `${it.marker}${it.seriesName}: ${val}%`;
              }
              if (it.seriesName === names.battery) {
                const b = byName.get(names.battery) ?? 0;
                let label = `${it.seriesName}:`;
                if (b < 0) label = i18n.t("chart.batteryCharging", { seriesName: it.seriesName });
                else if (b > 0) label = i18n.t("chart.batteryDischarging", { seriesName: it.seriesName });
                return `${it.marker}${label} ${Math.abs(b as number)} W`;
              }
              if (it.seriesName === names.grid) {
                const g = byName.get(names.grid) ?? 0;
                let label = `${it.seriesName}:`;
                if (g < 0) label = `${i18n.t("chart.importGridPower")}:`;
                else if (g > 0) label = `${i18n.t("chart.exportGridPower")}:`;
                return `${it.marker}${label} ${Math.abs(g as number)} W`;
              }
              return `${it.marker}${it.seriesName}: ${Math.abs(val as number)} W`;
            });
            return `<div>${header}</div>${lines.join("<br/>")}`;
          },
        },
        xAxis: {
          type: "time",
          min: selectedDayStart.getTime(),
          axisLabel: {
            color: isDark ? "#ccc" : "#666",
            formatter: (value: number) => {
              const d = new Date(value);
              return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
            },
          },
          axisLine: { lineStyle: { color: isDark ? "#555" : "#ccc" } },
          splitLine: { show: false },
        },
        yAxis: [
          {
            type: "value",
            name: t("chart.power"),
            nameLocation: "middle",
            nameGap: 45,
            nameTextStyle: { color: isDark ? "#ccc" : "#666" },
            axisLabel: { color: isDark ? "#ccc" : "#666" },
            splitLine: { lineStyle: { color: isDark ? "#333" : "#eee" } },
          },
          {
            type: "value",
            name: "SOC (%)",
            nameLocation: "middle",
            nameGap: 40,
            min: 0,
            max: 100,
            interval: 10,
            nameTextStyle: { color: isDark ? "#ccc" : "#666" },
            axisLabel: { color: isDark ? "#ccc" : "#666", formatter: "{value}" },
            splitLine: { show: false },
          },
        ],
        series: [
          { name: names.solar, type: "line", showSymbol: false, smooth: false, lineStyle: { width: 3 }, data: toData(seriesData.pvSeries), yAxisIndex: 0 },
          { name: names.battery, type: "line", showSymbol: false, smooth: false, lineStyle: { width: 3 }, data: toData(seriesData.batterySeries), yAxisIndex: 0 },
          { name: names.grid, type: "line", showSymbol: false, smooth: false, lineStyle: { width: 3 }, data: toData(seriesData.gridSeries), yAxisIndex: 0 },
          { name: names.consumption, type: "line", showSymbol: false, smooth: false, lineStyle: { width: 3 }, data: toData(seriesData.consumptionSeries), yAxisIndex: 0 },
          {
            name: names.soc,
            type: "line",
            showSymbol: false,
            smooth: false,
            lineStyle: { width: 3 },
            data: toData(seriesData.socSeries),
            yAxisIndex: 1,
            markPoint: {
              symbol: "circle",
              symbolSize: 16,
              itemStyle: { color: "#f59e0b" },
              label: { show: false },
              tooltip: {
                formatter: (p: unknown) => {
                  const d = (p as { data?: { tooltipHtml?: string } })?.data;
                  return d?.tooltipHtml ?? "";
                },
              },
              data: notificationMarkPoints.map((pt) => ({
                coord: [pt.x, 100],
                tooltipHtml: pt.tooltipHtml,
                name: pt.timeLabel,
              })),
            },
          },
        ],
      };
    }, [seriesData, isDark, selectedDayStart, notificationMarkPoints, SOLAR_PV_SERIE_NAME, BATTERY_SERIE_NAME, GRID_SERIE_NAME, i18n, t]);

    return (
      <div className={`card hourly-chart col ${className || ""}`}>
        <div className="row justify-space-between">
          <div className="hourly-chart-title">{t("hourlyChart.title")}</div>
          <div className="row hourly-chart-buttons">
            <input
              type="date"
              value={selectedDate}
              min={minDateStr}
              max={maxDateStr}
              onChange={(e) => {
                setSelectedDate(e.target.value);
                selectedDateRef.current = e.target.value;
                setSelectedDayStart(new Date(e.target.value + "T00:00:00"));
                // Set isTodaySelectedRef to true if today is selected, false otherwise
                const todayStr = formatLocalDate(new Date());
                isTodaySelectedRef.current = e.target.value === todayStr;
                fetchChart(e.target.value);
                fetchNotifications(e.target.value);
              }}
              style={{ marginRight: 10 }}
            />
            <button onClick={toggleAutoUpdate}>
              {!isAutoUpdate ? t("allowAutoUpdate") : t("pauseAutoUpdate")}
            </button>
            <button
              disabled={!isAutoUpdate}
              onClick={() => {
                fetchChart(selectedDate);
                fetchNotifications(selectedDate);
              }}
            >
              {t("updateChart")}
            </button>
          </div>
        </div>
        <div className="hourly-chart-content col flex-1">
          {isLoading ? (
            <Loading />
          ) : chartData.length ? (
            <ReactECharts option={option} style={{ height: 400 }} notMerge lazyUpdate theme={isDark ? "dark" : undefined} />
          ) : (
            <div className="col flex-1 justify-center align-center">
              {t("hourlyChart.noData")}
            </div>
          )}
        </div>
      </div>
    );
  }
);

HourlyChart.displayName = "HourlyChart";

export default memo(HourlyChart);
