import { useState } from 'react';
import { IpDevice, ipToString } from '../../engine';
import { cable, type CableEdit, type Scene } from '../../discovery/scenes';

function Computer({ tone }: { tone: string }) {
  return (
    <svg
      viewBox="0 0 84 78"
      aria-hidden="true"
      fill="none"
      stroke="#183750"
      strokeWidth="3"
      strokeLinejoin="round"
    >
      <ellipse cx="42" cy="71" rx="37" ry="5" fill="#123e5318" stroke="none" />
      <path d="M34 51v13l-9 4v3h34v-3l-9-4V51" fill="#fff" />
      <rect x="5" y="6" width="74" height="53" rx="9" fill={tone} />
      <rect x="11" y="12" width="62" height="37" rx="5" fill="#fff" strokeWidth="2" />
      <path d="M30 25v5m24-5v5m-18 4q6 8 12 0" strokeLinecap="round" strokeWidth="4" />
      <path d="M20 36h6m32 0h6" stroke="#fc9383" strokeLinecap="round" strokeWidth="4" />
      <path d="M64 54h5" strokeLinecap="round" />
    </svg>
  );
}

export function address(scene: Scene, id: string) {
  const pc = scene.network.devices.get(id);
  const ip = pc instanceof IpDevice && pc.getInterface('eth0')?.ip;
  return ip ? ipToString(ip.addr) : '';
}

function Box({ router }: { router: boolean }) {
  return (
    <svg viewBox="0 0 84 78" aria-hidden="true" stroke="#183750" strokeWidth="3" strokeLinejoin="round">
      <path d="M5 31L18 14H66L79 31V57H5Z" fill={router ? '#ffa59c' : '#83c9fa'} />
      <rect x="5" y="31" width="74" height="29" rx="5" fill="#fff" />
      {router ? (
        <path d="M16 45h52m-42-9-10 9 10 9m32-18 10 9-10 9" fill="none" />
      ) : (
        [13, 29, 45, 61].map((x) => <rect key={x} x={x} y="41" width="10" height="9" fill="#183750" />)
      )}
    </svg>
  );
}

export function ExplorerBoard({
  scene,
  editable,
  onEdit,
  highlight = [],
}: {
  scene: Scene;
  editable: boolean;
  highlight?: string[];
  onEdit: (edit: CableEdit) => void;
}) {
  const ids = Object.keys(scene.names);
  const simple = ids.length === 2;
  const [picked, setPicked] = useState<string[]>([]);
  const ends = simple ? ids : picked;
  const [a, b] = ends;
  const linked = Boolean(a && b && cable(scene, a, b));
  const layouts: Record<string, number[]> =
    scene.id === 'D05'
      ? { H1: [18, 12], H3: [82, 12], S1: [50, 28], R1: [50, 50], S2: [50, 72], H2: [18, 88], H4: [82, 88] }
      : scene.id === 'D01'
        ? { PC1: [21, 65], PC2: [79, 65], PC3: [50, 22] }
        : { H1: [20, 20], H2: [80, 20], S1: [50, 50], H3: [20, 80], H4: [80, 80] };
  if (scene.layout === 'columns')
    Object.assign(layouts, { H1: [80, 20], H2: [80, 80], H3: [20, 20], H4: [20, 80] });
  if (scene.layout === 'corners')
    Object.assign(layouts, { H1: [80, 80], H2: [20, 20], H3: [80, 20], H4: [20, 80] });
  const point = (id: string) => (simple ? [ids.indexOf(id) ? 79 : 21, 47] : layouts[id]);
  const choose = (id: string) =>
    setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev.slice(-1), id]));
  return (
    <>
      <div className={'ex-board ' + scene.id + (simple ? ' pair' : '')} role="group" aria-label="Network">
        <svg className="ex-wires" width="100%" height="100%" aria-hidden="true">
          {simple && !linked && (
            <>
              <line
                x1="21%"
                x2="79%"
                y1="47%"
                y2="47%"
                stroke="#98b4c7"
                strokeWidth="3"
                strokeDasharray="5 6"
              />
              <rect
                x="50%"
                y="47%"
                width="22"
                height="22"
                rx="11"
                fill="#fff2cc"
                transform="translate(-11,-11)"
              />
              <text x="50%" y="47%" textAnchor="middle" dy="5" fill="#754900" fontWeight="800">
                ?
              </text>
            </>
          )}
          {[...scene.network.links.values()].map((link) => {
            const [x, y] = point(link.a.device.id),
              [u, v] = point(link.b.device.id);
            return (
              <line
                key={link.id}
                x1={x + '%'}
                x2={u + '%'}
                y1={y + '%'}
                y2={v + '%'}
                stroke="#138479"
                strokeWidth="5"
              />
            );
          })}
        </svg>
        {ids.map((id, i) => {
          const [x, y] = point(id);
          const content = (
            <>
              {/^[SR]/.test(id) ? (
                <Box router={id === 'R1'} />
              ) : (
                <Computer tone={['#7fdcd0', '#ffc470', '#b6afff', '#ffa59c'][i % 4]} />
              )}
              <strong>{scene.names[id]}</strong>
            </>
          );
          const style = { left: x + '%', top: y + '%' };
          return simple || !editable ? (
            <div key={id} className="ex-node" style={style}>
              {content}
            </div>
          ) : (
            <button
              key={id}
              style={style}
              className={'ex-node' + (highlight.includes(id) ? ' ex-focus-node' : '')}
              aria-pressed={picked.includes(id)}
              onClick={() => choose(id)}
            >
              {content}
            </button>
          );
        })}
      </div>
      {editable && !simple && (
        <details className="ex-list">
          <summary>Device list</summary>
          <div className="ex-row">
            {ids.map((id) => (
              <button key={id} aria-pressed={picked.includes(id)} onClick={() => choose(id)}>
                Choose {scene.names[id]}
              </button>
            ))}
          </div>
        </details>
      )}
      {scene.id === 'D02' && (
        <div>
          {ids
            .filter((id) => id.startsWith('H'))
            .map((id) => (
              <p key={id}>
                {scene.names[id]} · <b>{address(scene, id)}</b>
              </p>
            ))}
        </div>
      )}
      <p className="ex-links">
        {[...scene.network.links.values()]
          .map((l) => scene.names[l.a.device.id] + ' ↔ ' + scene.names[l.b.device.id])
          .join(' · ') || 'No cable connected'}
      </p>
      {editable && (
        <div className="ex-edit">
          {!simple && (
            <p>{ends.length === 0 ? 'Pick two devices.' : ends.map((id) => scene.names[id]).join(' + ')}</p>
          )}
          <button
            disabled={!b}
            className={(linked ? '' : 'ex-main') + (simple && highlight.length ? ' ex-focus-node' : '')}
            onClick={() => {
              onEdit({ type: linked ? 'disconnect' : 'connect', a, b });
              setPicked([]);
            }}
          >
            {linked ? 'Unplug' : 'Connect'}
          </button>
        </div>
      )}
    </>
  );
}
