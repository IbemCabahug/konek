import { useState } from 'react';
import { MVP_LABS, type LabProgressRecord } from '../labs';
import type { StoredProject } from '../storage';

interface HomeViewProps {
  projects: StoredProject[];
  progress: Record<string, LabProgressRecord>;
  storageNotice: string | null;
  onNewBlank: () => void;
  onNewTemplate: (key: 'A' | 'B') => void;
  onOpenLab: (labId: string) => void;
  onOpenProject: (project: StoredProject) => void;
  onDeleteProject: (id: string) => void;
  onImportJsonText: (raw: string) => string | null;
}

export function HomeView({
  projects,
  progress,
  storageNotice,
  onNewBlank,
  onNewTemplate,
  onOpenLab,
  onOpenProject,
  onDeleteProject,
  onImportJsonText,
}: HomeViewProps) {
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importErr, setImportErr] = useState<string | null>(null);
  const [noticesOpen, setNoticesOpen] = useState(false);

  const learningLabs = MVP_LABS.filter((l) => l.mode === 'learning');
  const troubleLabs = MVP_LABS.filter((l) => l.mode === 'troubleshooting');

  return (
    <div className="home-scroll">
      <div className="home-wrap">
        <header className="home-header">
          <div className="home-brand">
            <h1>KONEK</h1>
            <p>Build. Connect. Simulate. Learn.</p>
          </div>
          <div className="row">
            <button onClick={() => setImportOpen(true)}>Import JSON</button>
            <button onClick={() => setNoticesOpen(true)}>Notices</button>
          </div>
        </header>

        {storageNotice && <div className="status-banner error">{storageNotice}</div>}

        <section className="home-section">
          <h2>Sandbox</h2>
          <div className="home-grid">
            <div className="mode-card">
              <div className="mode-card-head">
                <span className="mode-card-title">Blank whiteboard</span>
                <span className="pill">Free edit</span>
              </div>
              <p className="mode-card-desc">
                Add PCs, switches, and routers, link ports, and inspect real packet traces.
              </p>
              <button className="primary" onClick={onNewBlank}>
                New blank project
              </button>
            </div>
            <div className="mode-card">
              <div className="mode-card-head">
                <span className="mode-card-title">Starter topologies</span>
                <span className="pill">Offline</span>
              </div>
              <p className="mode-card-desc">
                Open a pre-wired single-LAN (A) or two-LAN routed (B) sandbox.
              </p>
              <div className="row">
                <button onClick={() => onNewTemplate('A')}>Open Topo A</button>
                <button onClick={() => onNewTemplate('B')}>Open Topo B</button>
              </div>
            </div>
          </div>
        </section>

        <section className="home-section">
          <h2>Learning labs</h2>
          <div className="home-grid">
            {learningLabs.map((lab) => {
              const p = progress[lab.id];
              return (
                <div key={lab.id} className="mode-card">
                  <div className="mode-card-head">
                    <span className="mode-card-title">
                      {lab.id}: {lab.title}
                    </span>
                    {p?.completed && <span className="pill ok">Done</span>}
                  </div>
                  <p className="mode-card-desc">{lab.objectives[0]}</p>
                  <button className="primary" onClick={() => onOpenLab(lab.id)}>
                    Start lab
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        <section className="home-section">
          <h2>Troubleshooting labs</h2>
          <div className="home-grid">
            {troubleLabs.map((lab) => {
              const p = progress[lab.id];
              return (
                <div key={lab.id} className="mode-card">
                  <div className="mode-card-head">
                    <span className="mode-card-title">
                      {lab.id}: {lab.title}
                    </span>
                    {p?.completed && <span className="pill ok">Solved</span>}
                  </div>
                  <p className="mode-card-desc">{lab.objectives[0]}</p>
                  <button className="primary" onClick={() => onOpenLab(lab.id)}>
                    Investigate
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        <section className="home-section">
          <h2>Saved projects ({projects.length})</h2>
          {projects.length === 0 ? (
            <p className="muted">No saved projects yet. Save inside any workspace to store it offline.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {projects.map((proj) => (
                <div key={proj.id} className="saved-row">
                  <div className="saved-info">
                    <div className="saved-title">{proj.name}</div>
                    <div className="muted">
                      {proj.mode}
                      {proj.labId ? ` · ${proj.labId}` : ''} ·{' '}
                      {new Date(proj.updatedAt).toLocaleString()}
                    </div>
                  </div>
                  <div className="saved-actions">
                    <button className="primary" onClick={() => onOpenProject(proj)}>
                      Open
                    </button>
                    <button
                      className="danger"
                      onClick={() => {
                        if (window.confirm(`Delete saved project "${proj.name}"?`)) {
                          onDeleteProject(proj.id);
                        }
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {importOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Import project JSON">
          <div className="modal-box">
            <strong>Import KONEK project JSON</strong>
            <textarea
              value={importText}
              onChange={(e) => {
                setImportText(e.target.value);
                setImportErr(null);
              }}
              placeholder="Paste exported KONEK JSON here..."
              spellCheck={false}
            />
            {importErr && <div className="status-banner error">{importErr}</div>}
            <div className="row">
              <button
                className="primary"
                onClick={() => {
                  const err = onImportJsonText(importText);
                  if (err) setImportErr(err);
                  else {
                    setImportOpen(false);
                    setImportText('');
                  }
                }}
              >
                Import
              </button>
              <button
                onClick={() => {
                  setImportOpen(false);
                  setImportErr(null);
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {noticesOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Third-party notices">
          <div className="modal-box">
            <strong>License &amp; Third-Party Notices</strong>
            <p className="muted" style={{ margin: 0 }}>
              KONEK is MIT-licensed offline educational software. Simulation engine core adapted
              from NetSim (MIT License, Copyright (c) 2026 Michael Borck, pinned commit
              c3075e7fe65b7e17515d802eaef625bab751af58).
            </p>
            <button onClick={() => setNoticesOpen(false)}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
