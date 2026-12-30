import { useCallback, useEffect, useRef, useState } from 'react';
import { Network, type SaveFile } from '../engine';
import {
  buildBaseTopology,
  buildLabNetwork,
  generateRandomOutage,
  generatePracticeTicket,
  labProgressKey,
  type AppMode,
  type CustomLabFile,
  type LabDefinition,
  type LabProgressRecord,
} from '../labs';
import {
  deleteCustomLab,
  deleteProject,
  listCustomLabs,
  listLabProgress,
  listProjects,
  parseCustomLabJson,
  parseImportedJsonText,
  putCustomLab,
  putProject,
  resolveStoredProject,
  saveLabProgress,
  type ResolvedStoredProject,
  type StoredProject,
} from '../storage';
import { HomeView, type TrackFilter } from './HomeView';
import { ExplorerView } from './explorer/ExplorerView';
import { WorkspaceView, type WorkspaceSession } from './WorkspaceView';
import { useDialogFocusTrap } from './useDialogFocusTrap';

export function App() {
  const [exploring, setExploring] = useState(false);
  const [projects, setProjects] = useState<StoredProject[]>([]);
  const [customLabs, setCustomLabs] = useState<CustomLabFile[]>([]);
  const [progress, setProgress] = useState<Record<string, LabProgressRecord>>({});
  const [storageNotice, setStorageNotice] = useState<string | null>(null);
  const [session, setSession] = useState<WorkspaceSession | null>(null);
  const [missingExercise, setMissingExercise] = useState<
    Extract<ResolvedStoredProject, { status: 'missing-exercise' }> | null
  >(null);
  const homeScrollTopRef = useRef(0);
  const appShellRef = useRef<HTMLDivElement>(null);
  const [homeTrackFilter, setHomeTrackFilter] = useState<TrackFilter>('all');

  useDialogFocusTrap(
    appShellRef,
    missingExercise ? 'missing-exercise' : null,
    () => setMissingExercise(null),
  );

  const refreshHome = useCallback(async () => {
    const [projs, prog, custom] = await Promise.allSettled([listProjects(), listLabProgress(), listCustomLabs()]);
    if (projs.status === 'fulfilled') setProjects(projs.value);
    if (prog.status === 'fulfilled') setProgress(prog.value);
    if (custom.status === 'fulfilled') setCustomLabs(custom.value);
    const failed = [
      projs.status === 'rejected' ? 'saved projects' : '',
      prog.status === 'rejected' ? 'lesson progress' : '',
      custom.status === 'rejected' ? 'custom labs' : '',
    ].filter(Boolean);
    setStorageNotice(failed.length ? `Could not load ${failed.join(', ')} from offline storage.` : null);
  }, []);

  useEffect(() => {
    void refreshHome();
  }, [refreshHome]);

  const openBlank = () => {
    setSession({
      projectId: `proj-${Date.now()}`,
      name: 'Untitled Sandbox',
      mode: 'sandbox',
      lab: null,
      network: new Network(),
      positions: {},
    });
  };

  const openTemplate = (key: 'A' | 'B') => {
    const built = buildBaseTopology(key);
    setSession({
      projectId: `proj-${Date.now()}`,
      name: key === 'A' ? 'Sandbox Topo A' : 'Sandbox Topo B',
      mode: 'sandbox',
      lab: null,
      network: built.network,
      positions: built.positions,
    });
  };

  const openLab = (labId: string) => {
    const built = buildLabNetwork(labId);
    setSession({
      projectId: `lab-${labId}-${Date.now()}`,
      name: `${built.lab.id}: ${built.lab.title}`,
      mode: built.lab.mode,
      lab: built.lab,
      network: built.network,
      positions: built.positions,
    });
  };

  const openRandomOutage = () => {
    const gen = generateRandomOutage();
    setSession({
      projectId: `outage-${Date.now()}`,
      name: gen.lab.title,
      mode: 'troubleshooting',
      lab: gen.lab,
      network: gen.network,
      positions: gen.positions,
    });
  };

  const openSeededTicket = (seed?: number | string) => {
    const gen = generatePracticeTicket(seed);
    setSession({
      projectId: `ticket-${gen.seed}-${Date.now()}`,
      name: gen.lab.title,
      mode: 'troubleshooting',
      lab: gen.lab,
      network: gen.network,
      positions: gen.positions,
    });
  };

  const openCustomLab = (file: CustomLabFile) => {
    try {
      const parsed = parseCustomLabJson(JSON.stringify(file));
      setSession({
        projectId: `custom-${file.id}-${Date.now()}`,
        name: `${file.id}: ${file.title}`,
        mode: file.mode,
        lab: parsed.lab,
        network: parsed.network,
        positions: parsed.positions,
      });
    } catch (err) {
      setStorageNotice(err instanceof Error ? err.message : 'Custom lab could not be opened');
    }
  };

  const openStoredProject = (proj: StoredProject) => {
    try {
      const resolved = resolveStoredProject(proj, customLabs);
      if (resolved.status === 'missing-exercise') {
        setMissingExercise(resolved);
        return;
      }
      setSession({
        projectId: proj.id,
        isStored: true,
        name: proj.name,
        mode: resolved.lab?.mode ?? 'sandbox',
        lab: resolved.lab,
        network: resolved.network,
        positions: resolved.positions,
      });
    } catch (err) {
      setStorageNotice(err instanceof Error ? err.message : 'Saved project could not be restored');
    }
  };

  const handleSaveProject = async (
    projectId: string,
    name: string,
    mode: AppMode,
    labId: string | undefined,
    save: SaveFile,
    exercise?: LabDefinition,
  ) => {
    const project: StoredProject = {
      id: projectId,
      name,
      mode,
      labId,
      ...(exercise ? { exercise } : {}),
      updatedAt: Date.now(),
      save,
    };
    await putProject(project);
    setProjects((list) => [project, ...list.filter((p) => p.id !== project.id)]);
  };

  const handleLabPassed = async (
    lab: Pick<LabDefinition, 'id' | 'isCustom'>,
    passed: number,
    total: number,
  ) => {
    const progressKey = labProgressKey(lab);
    if (!progressKey) return;
    await saveLabProgress({
      labId: progressKey,
      completed: true,
      completedAt: Date.now(),
      passedChecks: passed,
      totalChecks: total,
    });
    await refreshHome();
  };

  if (exploring) return <ExplorerView onHome={() => {
    setExploring(false);
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('.ex-entry')?.focus());
  }} onStartB01={() => {
    setExploring(false);
    openLab('B01');
  }}/>;

  if (session) {
    return (
      <WorkspaceView
        initial={session}
        onBackHome={() => {
          setSession(null);
          void refreshHome();
        }}
        onSaveProject={handleSaveProject}
        onSaveCustomLab={async (file) => {
          await putCustomLab(file);
          await refreshHome();
        }}
        onLabPassed={handleLabPassed}
      />
    );
  }

  return (
    <div ref={appShellRef} className="app-shell">
      <HomeView
        onExplore={import.meta.env.VITE_EXPLORER === '1' ? () => setExploring(true) : undefined}
        projects={projects}
        customLabs={customLabs}
        progress={progress}
        storageNotice={storageNotice}
        initialScrollTop={homeScrollTopRef.current}
        onScrollChange={(top) => {
          homeScrollTopRef.current = top;
        }}
        trackFilter={homeTrackFilter}
        onTrackFilterChange={setHomeTrackFilter}
        onNewBlank={openBlank}
        onNewTemplate={openTemplate}
        onOpenLab={openLab}
        onStartRandomOutage={openRandomOutage}
        onStartSeededTicket={openSeededTicket}
        onOpenCustomLab={openCustomLab}
        onDeleteCustomLab={async (id) => {
          try {
            await deleteCustomLab(id);
            await refreshHome();
          } catch (error) {
            setStorageNotice(error instanceof Error ? error.message : 'Could not delete the custom lab.');
          }
        }}
        onOpenProject={openStoredProject}
        onDeleteProject={async (id) => {
          try {
            await deleteProject(id);
            await refreshHome();
          } catch (error) {
            setStorageNotice(error instanceof Error ? error.message : 'Could not delete the project.');
          }
        }}
        onImportJsonText={async (raw) => {
          try {
            const imported = parseImportedJsonText(raw);
            if (imported.kind === 'custom-lab') {
              await putCustomLab(imported.file);
              await refreshHome();
              setSession({
                projectId: `custom-${imported.file.id}-${Date.now()}`,
                name: `${imported.file.id}: ${imported.file.title}`,
                mode: imported.file.mode,
                lab: imported.lab,
                network: imported.network,
                positions: imported.positions,
              });
              return null;
            }
            setSession({
              projectId: `import-${Date.now()}`,
              name: 'Imported Project',
              mode: 'sandbox',
              lab: null,
              network: imported.network,
              positions: imported.positions,
            });
            return null;
          } catch (err) {
            return err instanceof Error ? err.message : 'Invalid JSON';
          }
        }}
      />
      {missingExercise && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Missing saved exercise"
        >
          <div className="modal-box">
            <strong>Exercise definition missing for “{missingExercise.project.name}”</strong>
            <p className="muted" style={{ margin: 0 }}>
              {missingExercise.reason}
            </p>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button onClick={() => setMissingExercise(null)}>Cancel</button>
              <button
                className="primary"
                onClick={() => {
                  const m = missingExercise;
                  setMissingExercise(null);
                  setSession({
                    projectId: `recovered-${Date.now()}`,
                    name: `${m.project.name} (sandbox copy)`,
                    mode: 'sandbox',
                    lab: null,
                    network: m.network,
                    positions: m.positions,
                  });
                }}
              >
                Open sandbox copy
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
