
import * as echarts from "echarts/core";

import {
  LineChart,
  PieChart,
  BarChart
} from "echarts/charts";

import {
  GridComponent,
  TooltipComponent,
  LegendComponent,
  TitleComponent,
  DataZoomComponent
} from "echarts/components";

import {
  CanvasRenderer
} from "echarts/renderers";

echarts.use([
  LineChart,
  PieChart,
  BarChart,

  GridComponent,
  TooltipComponent,
  LegendComponent,
  TitleComponent,
  DataZoomComponent,

  CanvasRenderer
]);

export default echarts;
