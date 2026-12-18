import ReactEChartsCore from "echarts-for-react/lib/core";
import echarts from "./echartsRuntime.js";

export default function WorkSyncChart(props) {
  return <ReactEChartsCore echarts={echarts} {...props} />;
}
