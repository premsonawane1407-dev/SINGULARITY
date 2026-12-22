import { OBJECTIVES } from '../../progress/catalogue';
import { useProgress } from '../../progress/progressStore';

/** The next thing to try at this destination, in one quiet line under the physics badge. */
export function ObjectiveLine() {
  const completed = useProgress((s) => s.completed);
  const next = OBJECTIVES.find((o) => o.zone === 'blackhole' && !completed.includes(o.id));
  if (!next) return null;
  return (
    <p className="objective-line" data-testid="objective-line">
      <span className="objective-title">{next.title}</span>
      <span className="objective-how">{next.how}</span>
    </p>
  );
}
