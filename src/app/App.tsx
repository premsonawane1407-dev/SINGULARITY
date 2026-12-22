import { StrictMode } from 'react';
import { Shell } from '../shell/Shell';
import { ErrorBoundary } from './ErrorBoundary';
import { SimulationProvider } from './providers/SimulationProvider';

export function App() {
  return (
    <StrictMode>
      <ErrorBoundary>
        <SimulationProvider>
          <Shell />
        </SimulationProvider>
      </ErrorBoundary>
    </StrictMode>
  );
}
