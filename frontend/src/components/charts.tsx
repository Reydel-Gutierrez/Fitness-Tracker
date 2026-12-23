import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatDate, formatNumber } from '@/lib/utils'

type ChartProps = {
  data: object[]
  /** Key holding an ISO date. */
  x: string
  y: string
  label: string
  unit?: string
  format?: (value: number) => string
}

const AXIS = { fill: 'var(--color-muted)', fontSize: 11 }
const MARGIN = { top: 8, right: 8, bottom: 0, left: 0 }

function compact(value: number) {
  return new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(value)
}

function ChartTooltip({
  active,
  payload,
  label,
  read,
}: {
  active?: boolean
  payload?: readonly { value?: unknown }[]
  label?: unknown
  read: (value: number) => string
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-control border border-line-strong bg-bg-raised px-3 py-2">
      <div className="tabular text-sm font-semibold text-ink">{read(Number(payload[0].value))}</div>
      <div className="mt-0.5 text-xs text-muted">{formatDate(String(label))}</div>
    </div>
  )
}

/** The same numbers for screen readers. */
function DataTable({ data, x, y, label, read }: ChartProps & { read: (value: number) => string }) {
  return (
    <table className="sr-only">
      <caption>{label}</caption>
      <tbody>
        {(data as Record<string, unknown>[]).map((row, i) => (
          <tr key={i}>
            <th scope="row">{formatDate(String(row[x]))}</th>
            <td>{read(Number(row[y]))}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function reader({ unit, format }: ChartProps) {
  return (value: number) => (format ? format(value) : `${formatNumber(value)}${unit ? ` ${unit}` : ''}`)
}

/** A line, not an area, because the axis does not start at zero. */
export function TrendChart(props: ChartProps) {
  const { data, x, y } = props
  const read = reader(props)
  return (
    <div className="relative">
      <div className="h-48" aria-hidden="true">
        <ResponsiveContainer>
          <LineChart data={data} margin={MARGIN}>
            <CartesianGrid stroke="var(--color-line)" vertical={false} />
            <XAxis dataKey={x} tick={AXIS} tickLine={false} axisLine={false} minTickGap={32} tickMargin={8} tickFormatter={(v) => formatDate(v, 'MMM d')} />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} width={40} domain={['auto', 'auto']} tickCount={4} tickFormatter={compact} />
            <Tooltip cursor={{ stroke: 'var(--color-line-strong)' }} content={(p) => <ChartTooltip {...p} read={read} />} />
            <Line
              type="monotone"
              dataKey={y}
              stroke="var(--color-data)"
              strokeWidth={2}
              dot={data.length === 1 ? { r: 4, fill: 'var(--color-data)' } : false}
              activeDot={{ r: 5, fill: 'var(--color-data)', stroke: 'var(--color-bg-raised)', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <DataTable {...props} read={read} />
    </div>
  )
}

export function BarsChart(props: ChartProps) {
  const { data, x, y } = props
  const read = reader(props)
  return (
    <div className="relative">
      <div className="h-48" aria-hidden="true">
        <ResponsiveContainer>
          <BarChart data={data} margin={MARGIN}>
            <CartesianGrid stroke="var(--color-line)" vertical={false} />
            <XAxis dataKey={x} tick={AXIS} tickLine={false} axisLine={false} minTickGap={24} tickMargin={8} tickFormatter={(v) => formatDate(v, 'MMM d')} />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} width={40} tickCount={4} allowDecimals={false} tickFormatter={compact} />
            <Tooltip cursor={{ fill: 'var(--color-bg-overlay)' }} content={(p) => <ChartTooltip {...p} read={read} />} />
            <Bar dataKey={y} fill="var(--color-data)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <DataTable {...props} read={read} />
    </div>
  )
}
