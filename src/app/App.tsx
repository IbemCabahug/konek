import { useCallback, useEffect, useRef, useState } from 'react';
import { Network, type SaveFile } from '../engine';
import { buildBaseTopology, buildLabNetwork, type AppMode, type LabProgressRecord } from '../labs';
import {
  deleteProject,
  importProjectJson,
  listLabProgress,
  listProjects,
  putProject,
  saveLabProgress,
  type StoredProject,
} from '../storage';
import { HomeView, type TrackFilter } from './HomeView';
import { WorkspaceView, type WorkspaceSession } from './WorkspaceView';

export function App() {
  const [projects, setProjects] = useState<StoredProject[]>([]);
  const [progress, setProgress] = useState<Record<string, LabProgressRecord>>({});
  const [storageNotice, setStorageNotice] = useState<string | null>(null);
  const [session, setSession] = useState<WorkspaceSession | null>(null);
  const homeScrollTopRef = useRef(0);
  const [homeTrackFilter, setHomeTrackFilter] = useState<TrackFilter>('all');

  const refreshHome = useCallback(async () => {
    try {
      const [projs, prog] = await Promise.all([listProjects(), listLabProgress()]);
      setProjects(projs);
      setProgress(prog);
      setStorageNotice(null);
    } catch (err) {
      setStorageNotice(err instanceof Error ? err.message : 'Offline storage unavailable');
    }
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

  const openStoredProject = (proj: StoredProject) => {
    try {
      const restored = importProjectJson(JSON.stringify(proj.save));
      const lab = proj.labId ? buildLabNetwork(proj.labId).lab : null;
      setSession({
        projectId: proj.id,
        name: proj.name,
        mode: proj.mode,
        lab,
        network: restored.network,
        positions: restored.positions,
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
  ) => {
    await putProject({
      id: projectId,
      name,
      mode,
      labId,
      updatedAt: Date.now(),
      save,
    });
    await refreshHome();
  };

  const handleLabPassed = async (labId: string, passed: number, total: number) => {
    await saveLabProgress({
      labId,
      completed: true,
      completedAt: Date.now(),
      passedChecks: passed,
      totalChecks: total,
    });
    await refreshHome();
  };

  if (session) {
    return (
      <WorkspaceView
        initial={session}
        onBackHome={() => {
          setSession(null);
          void refreshHome();
        }}
        onSaveProject={handleSaveProject}
        onLabPassed={handleLabPassed}
      />
    );
  }

  return (
    <div className="app-shell">
      <HomeView
        projects={projects}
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
        onOpenProject={openStoredProject}
        onDeleteProject={async (id) => {
          await deleteProject(id);
          await refreshHome();
        }}
        onImportJsonText={(raw) => {
          try {
            const imported = importProjectJson(raw);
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
    </div>
  );
}
