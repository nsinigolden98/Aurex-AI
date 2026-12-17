import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Strategy, TradingSignal } from '@/types';
import { workspaceService } from '@/services/workspace.service';

interface TradingContextValue {
  signals: TradingSignal[];
  setSignals: (value: TradingSignal[] | ((current: TradingSignal[]) => TradingSignal[])) => void;
  strategies: Strategy[];
  setStrategies: (value: Strategy[] | ((current: Strategy[]) => Strategy[])) => void;
  refreshSignals: () => Promise<void>;
  refreshStrategies: () => Promise<void>;
}

const TradingContext = createContext<TradingContextValue | undefined>(undefined);

export function TradingProvider({ children }: { children: ReactNode }) {
  const [signals, setSignals] = useState<TradingSignal[]>([]);
  const [strategies, setStrategies] = useState<Strategy[]>([]);

  const refreshSignals = useCallback(async () => {
    try {
      setSignals(await workspaceService.listSignals());
    } catch {
      setSignals([]);
    }
  }, []);

  const refreshStrategies = useCallback(async () => {
    try {
      setStrategies(await workspaceService.listStrategies());
    } catch {
      setStrategies([]);
    }
  }, []);

  useEffect(() => {
    void refreshSignals();
    void refreshStrategies();
  }, [refreshSignals, refreshStrategies]);

  const value = useMemo(
    () => ({ signals, setSignals, strategies, setStrategies, refreshSignals, refreshStrategies }),
    [signals, strategies, refreshSignals, refreshStrategies],
  );

  return <TradingContext.Provider value={value}>{children}</TradingContext.Provider>;
}

export function useTrading() {
  const context = useContext(TradingContext);
  if (!context) throw new Error('useTrading must be used inside TradingProvider');
  return context;
}
