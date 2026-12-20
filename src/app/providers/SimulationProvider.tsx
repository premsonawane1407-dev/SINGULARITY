import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { SimulationController } from '../../simulation/SimulationController';

interface SimulationContextValue {
  controller: SimulationController | null;
  register: (controller: SimulationController | null) => void;
}

const SimulationContext = createContext<SimulationContextValue>({ controller: null, register: () => undefined });

/** Gives UI components access to the (framework-free) simulation controller once it exists. */
export function SimulationProvider({ children }: { children: ReactNode }) {
  const [controller, setController] = useState<SimulationController | null>(null);
  const register = useCallback((c: SimulationController | null) => setController(c), []);
  const value = useMemo(() => ({ controller, register }), [controller, register]);
  return <SimulationContext.Provider value={value}>{children}</SimulationContext.Provider>;
}

export function useSimulationController(): SimulationController | null {
  return useContext(SimulationContext).controller;
}

export function useRegisterController(): (controller: SimulationController | null) => void {
  return useContext(SimulationContext).register;
}
