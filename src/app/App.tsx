import { StrictMode } from 'react';
import { ObservatoryLayout } from './layout/ObservatoryLayout';
import { SimulationProvider } from './providers/SimulationProvider';

export function App() {
  return (
    <StrictMode>
      <SimulationProvider>
        <ObservatoryLayout />
      </SimulationProvider>
    </StrictMode>
  );
}
