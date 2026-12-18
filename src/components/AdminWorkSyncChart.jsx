import ReactEChartsCore from "echarts-for-react/lib/core";
import { HeatmapChart } from "echarts/charts";
import { LegendComponent, VisualMapComponent } from "echarts/components";
import echarts from "./echartsRuntime.js";

echarts.use([HeatmapChart, LegendComponent, VisualMapComponent]);

export default function AdminWorkSyncChart(props) {
  return <ReactEChartsCore echarts={echarts} {...props} />;
}
