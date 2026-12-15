import ReactEChartsCore from "echarts-for-react/lib/core";
import type { EChartsReactProps } from "echarts-for-react/lib/types";
import * as echarts from "echarts/core";
import { BarChart, LineChart, PieChart } from "echarts/charts";
import {
  GridComponent,
  TooltipComponent,
  LegendComponent,
  MarkPointComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";

echarts.use([
  BarChart,
  LineChart,
  PieChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  MarkPointComponent,
  CanvasRenderer,
]);

type Props = Omit<EChartsReactProps, "echarts">;

export default function ReactECharts(props: Props) {
  return <ReactEChartsCore echarts={echarts} {...props} notMerge={props.notMerge ?? true} lazyUpdate={props.lazyUpdate ?? true} />;
}
