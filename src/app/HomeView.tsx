import { useLayoutEffect, useRef, useState } from 'react';
import {
  ALL_LABS,
  COURSE_MODULES,
  findNextUnfinishedLesson,
  getCustomLabProgress,
  type CourseLesson,
  type CustomLabFile,
  type LabProgressRecord,
} from '../labs';
import {
  copyJsonToClipboard,
  downloadOrShareJson,
  exportCustomLabJson,
  readJsonFile,
  type StoredProject,
} from '../storage';
import { KonekLogo } from './DeviceNode';
import { SubnetDrillModal } from './SubnetDrillModal';
import { CareerGuideModal } from './CareerGuideModal';
import { useDialogFocusTrap } from './useDialogFocusTrap';

const MODULE_BADGE_TITLES: Record<string, string> = {
  'MOD-0': 'First Link',
  'MOD-1': 'Static Router',
  'MOD-2': 'VLAN Architect',
  'MOD-3': 'Core Services',
  'MOD-4': 'Routing & Wi-Fi Pro',
  'MOD-5': 'Firewall Defender',
  'MOD-6': 'Port Sec Specialist',
  'MOD-7': 'Network Architect',
};

function rankForCompleted(count: number, total: number): string {
  if (count >= total && total > 0) return 'Network Architect';
  if (count >= 18) return 'Network Engineer';
  if (count >= 10) return 'Technician';
  if (count >= 4) return 'Apprentice';
  return 'Novice';
}

export type TrackFilter = 'all' | 'learning' | 'troubleshooting';

interface HomeViewProps {
  projects: StoredProject[];
  customLabs: CustomLabFile[];
  progress: Record<string, LabProgressRecord>;
  storageNotice: string | null;
  initialScrollTop: number;
  onScrollChange: (scrollTop: number) => void;
  trackFilter: TrackFilter;
  onTrackFilterChange: (next: TrackFilter) => void;
  onNewBlank: () => void;
  onNewTemplate: (key: 'A' | 'B') => void;
  onOpenLab: (labId: string) => void;
  onStartRandomOutage: () => void;
  onStartSeededTicket: (seed?: number | string) => void;
  onOpenCustomLab: (file: CustomLabFile) => void;
  onDeleteCustomLab: (id: string) => void;
  onOpenProject: (project: StoredProject) => void;
  onDeleteProject: (id: string) => void;
  onImportJsonText: (raw: string) => Promise<string | null>;
}

export function HomeView({
  projects,
  customLabs,
  progress,
  storageNotice,
  initialScrollTop,
  onScrollChange,
  trackFilter,
  onTrackFilterChange,
  onNewBlank,
  onNewTemplate,
  onOpenLab,
  onStartRandomOutage,
  onStartSeededTicket,
  onOpenCustomLab,
  onDeleteCustomLab,
  onOpenProject,
  onDeleteProject,
  onImportJsonText,
}: HomeViewProps) {
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importErr, setImportErr] = useState<string | null>(null);
  const importPending = useRef(false);
  const [importing, setImporting] = useState(false);
  const [customExportModal, setCustomExportModal] = useState<{
    id: string;
    title: string;
    json: string;
    note?: string;
  } | null>(null);
  const [noticesOpen, setNoticesOpen] = useState(false);
  const [ticketModalOpen, setTicketModalOpen] = useState(false);
  const [ticketSeedInput, setTicketSeedInput] = useState('');
  const [subnetModalOpen, setSubnetModalOpen] = useState(false);
  const [careerGuideOpen, setCareerGuideOpen] = useState(false);
  const [activeLesson, setActiveLesson] = useState<CourseLesson | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const openDialog = activeLesson
    ? 'lesson'
    : importOpen
      ? 'import'
      : customExportModal
        ? 'export'
        : noticesOpen
          ? 'notices'
          : ticketModalOpen
            ? 'ticket'
            : subnetModalOpen
              ? 'subnet'
              : careerGuideOpen
                ? 'career'
                : null;

  useLayoutEffect(() => {
    if (scrollRef.current && initialScrollTop > 0) {
      scrollRef.current.scrollTop = initialScrollTop;
    }
  }, [initialScrollTop]);

  useDialogFocusTrap(scrollRef, openDialog, () => {
    switch (openDialog) {
      case 'lesson': setActiveLesson(null); break;
      case 'import':
        if (!importPending.current) {
          setImportOpen(false);
          setImportErr(null);
        }
        break;
      case 'export': setCustomExportModal(null); break;
      case 'notices': setNoticesOpen(false); break;
      case 'ticket': setTicketModalOpen(false); break;
      case 'subnet': setSubnetModalOpen(false); break;
      case 'career': setCareerGuideOpen(false); break;
    }
  });

  const completedCount = ALL_LABS.filter((l) => progress[l.id]?.completed).length;
  const totalLabs = ALL_LABS.length;
  const learningTotal = ALL_LABS.filter((l) => l.mode === 'learning').length;
  const troubleTotal = ALL_LABS.filter((l) => l.mode === 'troubleshooting').length;
  const pct = totalLabs > 0 ? Math.round((completedCount / totalLabs) * 100) : 0;
  const rank = rankForCompleted(completedCount, totalLabs);
  const earnedBadges = COURSE_MODULES.filter(
    (m) => m.lessons.length > 0 && m.lessons.every((l) => l.labId && progress[l.labId]?.completed),
  ).map((m) => MODULE_BADGE_TITLES[m.id] ?? m.id);
  const nextLesson = findNextUnfinishedLesson(COURSE_MODULES, progress, trackFilter);
  const isFreshStarter = nextLesson?.labId === 'B01' && !progress['B01']?.completed;

  return (
    <div
      ref={scrollRef}
      className="home-scroll"
      onScroll={(e) => onScrollChange(e.currentTarget.scrollTop)}
    >
      <div className="home-wrap">
        <header className="home-header">
          <div className="home-brand-row">
            <KonekLogo size={38} />
            <div className="home-brand">
              <h1>KONEK</h1>
              <p>Build. Connect. Simulate. Learn.</p>
            </div>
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
            <div className="mode-card">
              <div className="mode-card-head">
                <span className="mode-card-title">Practice &amp; drills</span>
                <span className="pill">Challenge</span>
              </div>
              <p className="mode-card-desc">
                Fix randomized real-world faults or sharpen IPv4 CIDR &amp; subnet mask speed.
              </p>
              <div className="row">
                <button className="primary" onClick={onStartRandomOutage}>
                  Random Outage
                </button>
                <button onClick={() => setTicketModalOpen(true)}>Seeded Ticket</button>
                <button onClick={() => setSubnetModalOpen(true)}>Subnet Drill</button>
                <button onClick={() => setCareerGuideOpen(true)}>Career Guide</button>
              </div>
            </div>
          </div>
        </section>

        <section className="home-section">
          <div className="course-head">
            <div>
              <h2 style={{ marginBottom: 2 }}>Networking course</h2>
              <div className="muted">
                Progressive concept lessons, guided labs, and troubleshooting challenges
              </div>
            </div>
            <div className="row" style={{ gap: 6, flexShrink: 0 }}>
              <span className="pill" aria-label={`Rank ${rank}`}>
                Rank: {rank}
              </span>
              <span className={`pill ${completedCount === totalLabs ? 'ok' : ''}`}>
                {completedCount}/{totalLabs} completed
              </span>
            </div>
          </div>

          {earnedBadges.length > 0 && (
            <div className="row" style={{ marginBottom: 8 }}>
              <span className="muted">Badges:</span>
              {earnedBadges.map((b) => (
                <span key={b} className="pill ok">
                  ★ {b}
                </span>
              ))}
            </div>
          )}

          <div className="course-progress" aria-label={`Course progress ${completedCount} of ${totalLabs}`}>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${pct}%` }} />
            </div>
          </div>

          {nextLesson ? (
            <div className="quickstart-card">
              <div className="quickstart-info">
                <strong>
                  {isFreshStarter
                    ? 'New to networking? Start here'
                    : `Continue: Lesson ${nextLesson.code}${nextLesson.labId ? ` · ${nextLesson.labId}` : ''} — ${nextLesson.title}`}
                </strong>
                <div className="muted">
                  {isFreshStarter
                    ? 'Connect two computers, give each an address, and send a ping to see if they can reach each other.'
                    : nextLesson.summary}
                </div>
              </div>
              <div className="row" style={{ flexShrink: 0 }}>
                <button onClick={() => setActiveLesson(nextLesson)}>
                  Read Lesson {nextLesson.code}
                </button>
                {nextLesson.labId && (
                  <button className="primary" onClick={() => onOpenLab(nextLesson.labId!)}>
                    {isFreshStarter
                      ? `Start First Lab (${nextLesson.labId})`
                      : `Start lab (${nextLesson.labId})`}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="quickstart-card">
              <div className="quickstart-info">
                <strong>
                  {trackFilter === 'all'
                    ? 'All course labs completed!'
                    : `All ${trackFilter} labs completed!`}
                </strong>
                <div className="muted">
                  You finished every lab in this track. Test yourself with a Random Outage or revisit any module below.
                </div>
              </div>
              <div className="row" style={{ flexShrink: 0 }}>
                <button className="primary" onClick={onStartRandomOutage}>
                  Try Random Outage
                </button>
              </div>
            </div>
          )}

          <div className="row" style={{ marginBottom: 10 }}>
            <button
              className={trackFilter === 'all' ? 'active' : ''}
              onClick={() => onTrackFilterChange('all')}
            >
              All ({totalLabs})
            </button>
            <button
              className={trackFilter === 'learning' ? 'active' : ''}
              onClick={() => onTrackFilterChange('learning')}
            >
              Learning ({learningTotal})
            </button>
            <button
              className={trackFilter === 'troubleshooting' ? 'active' : ''}
              onClick={() => onTrackFilterChange('troubleshooting')}
            >
              Troubleshooting ({troubleTotal})
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {COURSE_MODULES.map((mod) => {
              const isAvailable = mod.status === 'available';
              const lessons =
                isAvailable && trackFilter !== 'all'
                  ? mod.lessons.filter((l) => l.mode === trackFilter)
                  : mod.lessons;

              if (lessons.length === 0) return null;

              return (
                <div
                  key={mod.id}
                  className={`module-card${isAvailable ? '' : ' upcoming'}`}
                >
                  <div className="mode-card-head">
                    <span className="mode-card-title">{mod.title}</span>
                    <span className={`pill ${isAvailable ? '' : 'muted-pill'}`}>
                      {mod.badge}
                    </span>
                  </div>
                  <p className="mode-card-desc">{mod.subtitle}</p>

                  <div className="lesson-list">
                    {lessons.map((lesson) => {
                      const p = lesson.labId ? progress[lesson.labId] : undefined;
                      const done = Boolean(p?.completed);
                      const isTrouble = lesson.mode === 'troubleshooting';

                      return (
                        <div key={lesson.id} className="lesson-row">
                          <div className="lesson-info">
                            <div className="lesson-title-row">
                              <span className="lesson-code">
                                {lesson.code}
                                {lesson.labId ? ` · ${lesson.labId}` : ''}
                              </span>
                              <span className="lesson-title">{lesson.title}</span>
                              {lesson.mode ? (
                                <span className="pill">
                                  {isTrouble ? 'Troubleshoot' : 'Learning'}
                                </span>
                              ) : (
                                <span className="pill">Planned · M3</span>
                              )}
                              {done && (
                                <span className="pill ok">{isTrouble ? 'Solved' : 'Done'}</span>
                              )}
                            </div>
                            <div className="muted">
                              {lesson.summary} · ~{lesson.durationMin} min
                            </div>
                          </div>

                          {isAvailable && lesson.labId && (
                            <div className="lesson-actions">
                              <button onClick={() => setActiveLesson(lesson)}>{done ? 'Review lesson' : 'Lesson'}</button>
                              <button
                                className="primary"
                                onClick={() => onOpenLab(lesson.labId!)}
                              >
                                {done ? 'Retry lab' : isTrouble ? 'Investigate' : 'Start lab'}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="home-section">
          <div className="course-head">
            <div>
              <h2 style={{ marginBottom: 2 }}>Custom / Teacher labs ({customLabs.length})</h2>
              <div className="muted">
                Import Teacher Lab JSON (<code>konek-lab</code> v1) or export any workspace as a custom lab.
              </div>
            </div>
            <button onClick={() => setImportOpen(true)}>Import Teacher Lab</button>
          </div>
          {customLabs.length === 0 ? (
            <p className="muted">
              No custom labs imported yet. Tap Import Teacher Lab (or Export as Teacher Lab from any workspace).
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {customLabs.map((cl) => {
                const p = getCustomLabProgress(progress, cl.id);
                return (
                  <div key={cl.id} className="saved-row">
                    <div className="saved-info">
                      <div className="row" style={{ gap: 6 }}>
                        <span className="lesson-code">{cl.id}</span>
                        <span className="saved-title">{cl.title}</span>
                        <span className="pill">
                          {cl.mode === 'troubleshooting' ? 'Troubleshoot' : 'Learning'}
                        </span>
                        {p?.completed && (
                          <span className="pill ok">
                            {cl.mode === 'troubleshooting' ? 'Solved' : 'Done'}
                          </span>
                        )}
                      </div>
                      <div className="muted">{cl.checks.length} graded check(s)</div>
                    </div>
                    <div className="saved-actions">
                      <button className="primary" onClick={() => onOpenCustomLab(cl)}>
                        {p?.completed ? 'Retry lab' : 'Start lab'}
                      </button>
                      <button
                        onClick={() =>
                          setCustomExportModal({
                            id: cl.id,
                            title: cl.title,
                            json: exportCustomLabJson(cl),
                          })
                        }
                      >
                        Export JSON
                      </button>
                      <button
                        className="danger"
                        onClick={() => {
                          if (window.confirm(`Delete custom lab "${cl.title}"?`)) {
                            onDeleteCustomLab(cl.id);
                          }
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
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

      {activeLesson && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Lesson ${activeLesson.code}: ${activeLesson.title}`}
        >
          <div className="modal-box">
            <div className="mode-card-head">
              <strong>
                Lesson {activeLesson.code}
                {activeLesson.labId ? ` · ${activeLesson.labId}` : ''}: {activeLesson.title}
              </strong>
              <div className="row" style={{ gap: 6, flexShrink: 0 }}>
                {activeLesson.level && <span className="pill">{activeLesson.level}</span>}
                <span className="pill">~{activeLesson.durationMin} min</span>
              </div>
            </div>
            <p className="muted" style={{ margin: 0 }}>
              {activeLesson.summary}
            </p>

            {activeLesson.analogy && (
              <div className="lesson-analogy">
                <strong style={{ fontSize: 12 }}>Real-world analogy</strong>
                <div>{activeLesson.analogy}</div>
              </div>
            )}

            <div>
              <strong style={{ fontSize: 13 }}>Key concepts</strong>
              <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                {activeLesson.keyPoints.map((pt, idx) => (
                  <li key={idx} style={{ marginBottom: 4, fontSize: 13 }}>
                    {pt}
                  </li>
                ))}
              </ul>
            </div>

            {activeLesson.tryItSteps && activeLesson.tryItSteps.length > 0 && (
              <div>
                <strong style={{ fontSize: 13 }}>Step-by-step lab guide</strong>
                {activeLesson.observe && <p style={{ margin: '4px 0 0' }}>{activeLesson.observe}</p>}
                <ol style={{ margin: '6px 0 0', paddingLeft: 20 }}>
                  {activeLesson.tryItSteps.map((step, idx) => (
                    <li key={idx} style={{ marginBottom: 4, fontSize: 13 }}>
                      {step}
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {activeLesson.checkpoint && (
              <p style={{ margin: 0 }}><strong>Explain your result</strong><br />{activeLesson.checkpoint}</p>
            )}

            {activeLesson.commands.length > 0 && (
              <div>
                <strong style={{ fontSize: 13 }}>KONEK CLI quick reference</strong>
                <div className="cmd-table">
                  {activeLesson.commands.map((c, idx) => (
                    <div key={idx} className="cmd-row">
                      <code className="mono">{c.cmd}</code>
                      <span className="muted">{c.note}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 4 }}>
              <button onClick={() => setActiveLesson(null)}>Close</button>
              {activeLesson.labId && (
                <button
                  className="primary"
                  onClick={() => {
                    const id = activeLesson.labId!;
                    setActiveLesson(null);
                    onOpenLab(id);
                  }}
                >
                  {progress[activeLesson.labId]?.completed ? 'Retry lab'
                    : activeLesson.mode === 'troubleshooting' ? 'Open lab to investigate' : 'Launch lab'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {importOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-busy={importing}
          aria-label="Import Project or Teacher Lab JSON"
        >
          <div className="modal-box">
            <strong>Import Project or Teacher Lab JSON</strong>
            <div className="format-guide">
              <strong>Supported import formats</strong>
              <ul>
                <li>
                  <strong>Project JSON</strong> (<code>schema: &quot;konek&quot;</code>,{' '}
                  <code>schemaVersion: 1</code>): exported from any workspace (
                  <em>More → Export / Import JSON</em>); opens directly in Sandbox.
                </li>
                <li>
                  <strong>Teacher Lab JSON</strong> (<code>schema: &quot;konek-lab&quot;</code>,{' '}
                  <code>schemaVersion: 1</code>): includes <code>id</code>, <code>mode</code> (
                  <code>learning</code> or <code>troubleshooting</code>), <code>title</code>,{' '}
                  <code>objectives</code>, <code>hints</code>, <code>explanation</code>, typed{' '}
                  <code>checks</code> (<code>interfaceIPv4</code>, <code>ping</code>,{' '}
                  <code>routePresent</code>, <code>switchPortVlan</code>,{' '}
                  <code>wifiAssociated</code>, <code>aclRulePresent</code>,{' '}
                  <code>natEnabled</code>, <code>ping6</code>), and a nested <code>project</code>{' '}
                  save. <em>Tip:</em> build a topology in Sandbox →{' '}
                  <em>More → Export / Import JSON</em> → <strong>Export as Teacher Lab</strong> to
                  generate a ready-to-edit file.
                </li>
                <li>
                  <strong>Limits:</strong> Valid JSON text only, up to <code>1 MB</code>.
                </li>
              </ul>
              <details>
                <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
                  View minimal Teacher Lab JSON format
                </summary>
                <pre className="format-example">{`{
  "schema": "konek-lab",
  "schemaVersion": 1,
  "id": "LAB-CUSTOM-01",
  "mode": "learning",
  "title": "Sample Ping Lab",
  "objectives": ["Verify H1 can ping H2."],
  "hints": ["Both hosts share 192.168.10.0/24."],
  "explanation": "Same-subnet hosts reach each other via ARP and ICMP.",
  "checks": [
    { "check": "ping", "source": "H1", "destination": "H2", "success": true }
  ],
  "project": { "schema": "konek", "schemaVersion": 1, "devices": [], "links": [], "positions": {} }
}`}</pre>
              </details>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              style={{ display: 'none' }}
              aria-label="Pick JSON file"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                try {
                  const text = await readJsonFile(file);
                  setImportText(text);
                  setImportErr(null);
                } catch (err) {
                  setImportErr(err instanceof Error ? err.message : 'Failed to read JSON file');
                }
              }}
            />
            <textarea
              aria-label="Project or Teacher Lab JSON"
              value={importText}
              readOnly={importing}
              onChange={(e) => {
                setImportText(e.target.value);
                setImportErr(null);
              }}
              placeholder="Paste exported KONEK Project or Teacher Lab JSON here..."
              spellCheck={false}
            />
            {importErr && <div className="status-banner error" role="alert">{importErr}</div>}
            <div className="row">
              <button disabled={importing} onClick={() => fileInputRef.current?.click()}>Pick .json file</button>
              <button
                className="primary"
                disabled={importing || !importText.trim()}
                onClick={async () => {
                  if (importPending.current) return;
                  importPending.current = true;
                  setImporting(true);
                  setImportErr(null);
                  try {
                    const err = await onImportJsonText(importText);
                    if (err) setImportErr(err);
                    else {
                      setImportOpen(false);
                      setImportText('');
                    }
                  } finally {
                    importPending.current = false;
                    setImporting(false);
                  }
                }}
              >
                {importing ? 'Importing…' : 'Import'}
              </button>
              <button
                disabled={importing}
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

      {customExportModal && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Export Teacher Lab JSON"
        >
          <div className="modal-box">
            <strong>Export Teacher Lab: {customExportModal.title}</strong>
            <div className="muted">
              Note: exported JSON may include Wi-Fi passphrases or hostnames configured in this lab.
            </div>
            {customExportModal.note && <div className="status-banner ok">{customExportModal.note}</div>}
            <textarea aria-label="Exported Teacher Lab JSON" value={customExportModal.json} readOnly spellCheck={false} />
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button
                onClick={async () => {
                  try {
                    const res = await downloadOrShareJson(
                      `${customExportModal.id}.konek-lab.json`,
                      customExportModal.json,
                    );
                    setCustomExportModal((m) =>
                      m
                        ? {
                            ...m,
                            note: res === 'shared' ? 'Shared .json file' : 'Downloaded .json file',
                          }
                        : null,
                    );
                  } catch {
                    // ignore cancel
                  }
                }}
              >
                Save / Share .json
              </button>
              <button
                onClick={async () => {
                  const ok = await copyJsonToClipboard(customExportModal.json);
                  setCustomExportModal((m) =>
                    m
                      ? {
                          ...m,
                          note: ok ? 'Copied JSON to clipboard' : 'Clipboard unavailable — use Save / Share',
                        }
                      : null,
                  );
                }}
              >
                Copy JSON
              </button>
              <button onClick={() => setCustomExportModal(null)}>Close</button>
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

      {ticketModalOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Seeded troubleshooting ticket">
          <div className="modal-box">
            <strong>Seeded Troubleshooting Ticket (L23)</strong>
            <p className="muted" style={{ margin: 0 }}>
              Launch a repeatable L23-based ticket. Share the same seed offline so learners or teachers reproduce the exact same broken PC and gateway.
            </p>
            <label htmlFor="ticket-seed-input">
              <span className="muted">Seed (optional number or code)</span>
              <input
                id="ticket-seed-input"
                name="ticketSeed"
                type="text"
                style={{ width: '100%' }}
                value={ticketSeedInput}
                onChange={(e) => setTicketSeedInput(e.target.value)}
                placeholder="Leave blank for random, or enter e.g. 42"
                aria-label="Ticket seed"
              />
            </label>
            <div className="row">
              <button
                className="primary"
                onClick={() => {
                  const raw = ticketSeedInput.trim();
                  setTicketModalOpen(false);
                  setTicketSeedInput('');
                  onStartSeededTicket(raw || undefined);
                }}
              >
                {ticketSeedInput.trim() ? 'Open Seeded Ticket' : 'Start Random Ticket'}
              </button>
              <button onClick={() => setTicketModalOpen(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {subnetModalOpen && <SubnetDrillModal onClose={() => setSubnetModalOpen(false)} />}
      {careerGuideOpen && <CareerGuideModal onClose={() => setCareerGuideOpen(false)} />}
    </div>
  );
}
