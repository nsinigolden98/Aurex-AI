import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { chartData } from '@/data/marketData';
import type { CandlePoint } from '@/types';
import { formatPrice } from '@/services/workspace.service';

export function MarketLineChart({ data = chartData }: { data?: CandlePoint[] }) {
  return (
    <div className="chart-wrap">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 12, right: 8, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id="priceFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#43d6ad" stopOpacity={0.22} />
              <stop offset="95%" stopColor="#43d6ad" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#202b3d" strokeDasharray="3 5" vertical={false} />
          <XAxis dataKey="time" tick={{ fill: '#718096', fontSize: 10 }} axisLine={false} tickLine={false} interval={5} />
          <YAxis domain={['dataMin - 0.001', 'dataMax + 0.001']} tick={{ fill: '#718096', fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(value: number) => formatPrice(value)} />
          <Tooltip contentStyle={{ background: '#111a29', border: '1px solid #27354a', borderRadius: 10, color: '#fff' }} labelStyle={{ color: '#9eacbf' }} />
          <Area type="monotone" dataKey="price" stroke="#43d6ad" strokeWidth={2} fill="url(#priceFill)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
