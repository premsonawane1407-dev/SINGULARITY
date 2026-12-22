/** The encyclopedia: entries unlock as they are discovered, and each can be read at three levels. */
import { useState } from 'react';
import { sound } from '../audio/engine';
import { CODEX_GROUPS, ENTRIES, type CodexGroup, type EntryId } from '../progress/catalogue';
import { CODEX_LEVELS, CODEX_TEXT } from '../progress/codexText';
import { useProgress } from '../progress/progressStore';
import { useMenuNav } from './menuNav';
import { OverlayFrame } from './Overlays';
import { shellStore } from './shellStore';

let chosenLevel = 0; // remembered while the page is open

export default function CodexScreen() {
  const discovered = useProgress((s) => s.discovered);
  const asked = shellStore.getState().codexEntry;
  const first = asked ?? discovered[discovered.length - 1] ?? ENTRIES[0].id;
  const [entryId, setEntry] = useState<EntryId>(first);
  const [group, setGroup] = useState<CodexGroup>(ENTRIES.find((e) => e.id === first)!.group);
  const [level, setLevel] = useState(chosenLevel);
  const entry = ENTRIES.find((e) => e.id === entryId)!;
  const known = discovered.includes(entry.id);
  const nav = useMenuNav<HTMLDivElement>();

  const show = (id: EntryId) => {
    if (id !== entryId) sound.play('page');
    setEntry(id);
  };

  return (
    <OverlayFrame eyebrow={`${discovered.length} of ${ENTRIES.length} discovered`} title="Codex" className="codex" testId="codex-screen">
      <div className="overlay-body" ref={nav.ref} onKeyDown={nav.onKeyDown}>
        <div className="tabs-line" role="tablist" aria-label="Subject">
          {CODEX_GROUPS.map((g) => (
            <button
              key={g}
              type="button"
              role="tab"
              data-nav
              aria-selected={group === g}
              onClick={() => {
                setGroup(g);
                show(ENTRIES.find((e) => e.group === g)!.id);
              }}
            >
              {g}
            </button>
          ))}
        </div>
        <div className="codex-columns">
          <ul className="codex-list" aria-label={group}>
            {ENTRIES.filter((e) => e.group === group).map((e) => {
              const open = discovered.includes(e.id);
              return (
                <li key={e.id}>
                  <button type="button" data-nav data-autofocus={e.id === entryId ? true : undefined} data-sound="none" aria-current={e.id === entryId ? 'true' : undefined} className={open ? '' : 'is-locked'} data-testid={`codex-${e.id}`} onClick={() => show(e.id)} onFocus={() => show(e.id)}>
                    {open ? e.title : '— not discovered —'}
                  </button>
                </li>
              );
            })}
          </ul>
          <article className="codex-entry glass" aria-live="polite">
            {known ? (
              <>
                <h3>{entry.title}</h3>
                <div className="levels" role="radiogroup" aria-label="Level of detail">
                  {CODEX_LEVELS.map((name, i) => (
                    <button
                      key={name}
                      type="button"
                      role="radio"
                      data-nav
                      aria-checked={level === i}
                      onClick={() => {
                        chosenLevel = i;
                        setLevel(i);
                      }}
                    >
                      {name}
                    </button>
                  ))}
                </div>
                <p className="codex-text" data-testid="codex-text">
                  {CODEX_TEXT[entry.id][level]}
                </p>
              </>
            ) : (
              <>
                <h3 className="dim">Undiscovered</h3>
                <p className="codex-text dim">{entry.find}</p>
              </>
            )}
          </article>
        </div>
      </div>
    </OverlayFrame>
  );
}
