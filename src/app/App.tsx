import { StrictMode } from 'react';
import { ErrorBoundary } from './ErrorBoundary';
import { ObservatoryLayout } from './layout/ObservatoryLayout';
import { SimulationProvider } from './providers/SimulationProvider';

export function App() {
  return (
    <StrictMode>
      <ErrorBoundary>
        <SimulationProvider>
          <ObservatoryLayout />
        </SimulationProvider>
      </ErrorBoundary>
    </StrictMode>
  );
}
