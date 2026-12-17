import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { marketQuotes } from '@/data/marketData';
import type { MarketQuote } from '@/types';

export function MarketTable({ quotes = marketQuotes }: { quotes?: MarketQuote[] }) {
  return (
    <div className="table-scroll">
      <table className="data-table">
        <thead>
          <tr><th>Instrument</th><th>Bid / last</th><th>24h change</th><th>Spread</th><th>Market</th></tr>
        </thead>
        <tbody>
          {quotes.map((item) => (
            <tr key={item.pair}>
              <td><strong>{item.pair}</strong><small>{item.name}</small></td>
              <td className="number-cell">{item.price.toLocaleString('en-US', { minimumFractionDigits: item.price < 10 ? 5 : 2, maximumFractionDigits: item.price < 10 ? 5 : 2 })}</td>
              <td><span className={item.change >= 0 ? 'positive' : 'negative'}>{item.change >= 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />} {Math.abs(item.change).toFixed(2)}%</span></td>
              <td>{item.spread}</td>
              <td><span className="market-open"><i /> Open</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
