import {
  Chart,
  ArcElement,
  BarElement,
  CategoryScale,
  LinearScale,
  Legend,
  Tooltip,
  type ArcElement as ArcElementType,
  type BarElement as BarElementType,
  type ChartOptions,
  type Plugin,
  type TooltipItem,
} from 'chart.js'
import { formatCurrency } from '@/utils/currency'

const TEXT_MUTED = '#7f8fa3'
const GRID_COLOR = 'rgba(127, 143, 163, 0.16)'
const FONT_FAMILY = "'Inter', system-ui, -apple-system, sans-serif"

Chart.defaults.color = TEXT_MUTED
Chart.defaults.font.family = FONT_FAMILY
Chart.defaults.font.size = 12

export const PRIMARY_COLOR = '#1a9dc0'

const FALLBACK_PALETTE = [
  PRIMARY_COLOR,
  '#16a76a',
  '#d49b08',
  '#d4555a',
  '#7c6ee6',
  '#e0719b',
  '#4ec3a5',
  '#c98a4b',
  '#5b8def',
  '#9aa657',
]

export function paletteColor(index: number): string {
  return FALLBACK_PALETTE[index % FALLBACK_PALETTE.length] ?? PRIMARY_COLOR
}

export { formatCurrency }

const TEXT_COLOR = '#1a2332'
const LABEL_FONT = `600 11px ${FONT_FAMILY}`
/** Room kept around the plot so labels drawn past the bars are not clipped. */
const LABEL_PADDING_TOP = 22
const LABEL_PADDING_RIGHT = 92

const compactNumber = new Intl.NumberFormat('pt-BR', {
  notation: 'compact',
  maximumFractionDigits: 1,
})

/** Short amount for labels drawn on a chart: 15414.28 -> '15,4 mil', 351.77 -> '352'. */
function formatCompact(value: number): string {
  return Math.abs(value) >= 1000 ? compactNumber.format(value) : String(Math.round(value))
}

interface BarBox {
  x: number
  y: number
  base: number
  width: number
  height: number
}

function barBox(element: unknown): BarBox {
  const props = (element as BarElementType).getProps(['x', 'y', 'base', 'width', 'height'], true)
  return {
    x: props.x ?? 0,
    y: props.y ?? 0,
    base: props.base ?? 0,
    width: props.width ?? 0,
    height: props.height ?? 0,
  }
}

function numberAt(data: unknown[], index: number): number {
  const value = data[index]
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function drawVerticalBarLabels(chart: Chart, stacked: boolean): void {
  const { ctx } = chart
  const visible = chart.data.datasets
    .map((dataset, datasetIndex) => ({ dataset, meta: chart.getDatasetMeta(datasetIndex) }))
    .filter((_, datasetIndex) => chart.isDatasetVisible(datasetIndex))
  const count = chart.data.labels?.length ?? 0

  for (let index = 0; index < count; index++) {
    let total = 0
    let top = Number.POSITIVE_INFINITY
    let x = 0
    let width = 0
    for (const { dataset, meta } of visible) {
      const element = meta.data[index]
      if (!element) continue
      const value = numberAt(dataset.data, index)
      const box = barBox(element)
      total += value
      top = Math.min(top, box.y, box.base)
      x = box.x
      width = box.width

      // Inside a stack, each segment shows its own value when there is room for it.
      if (stacked && value > 0) {
        const text = formatCompact(value)
        const height = Math.abs(box.base - box.y)
        if (height >= 15 && ctx.measureText(text).width + 4 <= box.width) {
          ctx.fillStyle = '#ffffff'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText(text, box.x, (box.y + box.base) / 2)
        }
      }
    }
    if (total <= 0 || !Number.isFinite(top)) continue

    const text = formatCompact(total)
    const textWidth = ctx.measureText(text).width
    const slot = chart.chartArea.width / Math.max(count, 1)
    ctx.fillStyle = TEXT_COLOR
    if (textWidth <= Math.max(width, slot) - 2) {
      ctx.textAlign = 'center'
      ctx.textBaseline = 'bottom'
      ctx.fillText(text, x, top - 4)
    } else {
      // Too many bars for a horizontal label: write it upwards from the top of the bar.
      // When the bar reaches too close to the top edge, the label goes inside it instead.
      const fitsAbove = top - 4 - textWidth >= 2
      ctx.save()
      ctx.fillStyle = fitsAbove ? TEXT_COLOR : '#ffffff'
      ctx.translate(x, fitsAbove ? top - 4 : top + 6 + textWidth)
      ctx.rotate(-Math.PI / 2)
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(text, 0, 0)
      ctx.restore()
    }
  }
}

function drawHorizontalBarLabels(chart: Chart): void {
  const { ctx } = chart
  chart.data.datasets.forEach((dataset, datasetIndex) => {
    if (!chart.isDatasetVisible(datasetIndex)) return
    chart.getDatasetMeta(datasetIndex).data.forEach((element, index) => {
      const value = numberAt(dataset.data, index)
      if (value === 0) return
      const box = barBox(element)
      ctx.fillStyle = TEXT_COLOR
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(formatCurrency(value), Math.max(box.x, box.base) + 6, box.y)
    })
  })
}

function drawDoughnutLabels(chart: Chart): void {
  const { ctx } = chart
  const dataset = chart.data.datasets[0]
  if (!dataset) return
  const elements = chart.getDatasetMeta(0).data
  let total = 0
  elements.forEach((_, index) => {
    if (chart.getDataVisibility(index)) total += Math.max(0, numberAt(dataset.data, index))
  })
  if (total <= 0) return

  elements.forEach((element, index) => {
    if (!chart.getDataVisibility(index)) return
    const share = Math.max(0, numberAt(dataset.data, index)) / total
    if (share < 0.04) return // too thin a slice to carry text
    const { x, y } = (element as ArcElementType).getCenterPoint(true)
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(`${Math.round(share * 100)}%`, x, y)
  })
}

/** Writes the values on the charts themselves, so they can be read without hovering. */
const valueLabelsPlugin: Plugin = {
  id: 'valueLabels',
  afterDatasetsDraw(chart) {
    const type = (chart.config as { type?: string }).type
    const { ctx } = chart
    ctx.save()
    ctx.font = LABEL_FONT
    if (type === 'doughnut') {
      drawDoughnutLabels(chart)
    } else if (type === 'bar') {
      if (chart.options.indexAxis === 'y') {
        drawHorizontalBarLabels(chart)
      } else {
        const scales = chart.options.scales as Record<string, { stacked?: boolean }> | undefined
        drawVerticalBarLabels(chart, scales?.x?.stacked === true)
      }
    }
    ctx.restore()
  },
}

Chart.register(
  ArcElement,
  BarElement,
  CategoryScale,
  LinearScale,
  Legend,
  Tooltip,
  valueLabelsPlugin,
)

export function barChartOptions(
  options: { stacked?: boolean; horizontal?: boolean } = {},
): ChartOptions<'bar'> {
  const { stacked = false, horizontal = false } = options
  const categoryAxis = { stacked, grid: { display: false } }
  const valueAxis = {
    stacked,
    beginAtZero: true,
    grid: { color: GRID_COLOR },
    ticks: {
      callback: (value: string | number) => formatCurrency(Number(value)),
    },
  }

  return {
    responsive: true,
    maintainAspectRatio: false,
    indexAxis: horizontal ? 'y' : 'x',
    layout: {
      padding: horizontal ? { right: LABEL_PADDING_RIGHT } : { top: LABEL_PADDING_TOP },
    },
    plugins: {
      legend: { display: stacked, position: 'bottom' },
      tooltip: {
        callbacks: {
          label(context: TooltipItem<'bar'>) {
            const value = (horizontal ? context.parsed.x : context.parsed.y) ?? 0
            const label = context.dataset.label
            return label ? `${label}: ${formatCurrency(value)}` : formatCurrency(value)
          },
        },
      },
    },
    scales: {
      x: horizontal ? valueAxis : categoryAxis,
      y: horizontal ? categoryAxis : valueAxis,
    },
  }
}

export function doughnutChartOptions(): ChartOptions<'doughnut'> {
  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          // The legend doubles as the list of amounts: 'Mercado: R$ 1.234,56'.
          generateLabels(chart) {
            const values = chart.data.datasets[0]?.data ?? []
            return Chart.overrides.doughnut.plugins.legend.labels
              .generateLabels(chart)
              .map((item) => ({
                ...item,
                text: `${item.text}: ${formatCurrency(numberAt(values, item.index ?? -1))}`,
              }))
          },
        },
      },
      tooltip: {
        callbacks: {
          label(context: TooltipItem<'doughnut'>) {
            return `${context.label}: ${formatCurrency(context.parsed)}`
          },
        },
      },
    },
  }
}
