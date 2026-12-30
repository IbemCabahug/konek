import { useState } from 'react';
import { cable, type CableEdit, type Scene } from '../../discovery/scenes';

function Computer({tone}: {tone:string}) {
  return <svg viewBox="0 0 84 78" aria-hidden="true" fill="none" stroke="#183750" strokeWidth="3" strokeLinejoin="round">
    <ellipse cx="42" cy="71" rx="37" ry="5" fill="#123e5318" stroke="none"/>
    <path d="M34 51v13l-9 4v3h34v-3l-9-4V51" fill="#fff"/>
    <rect x="5" y="6" width="74" height="53" rx="9" fill={tone}/>
    <rect x="11" y="12" width="62" height="37" rx="5" fill="#fff" strokeWidth="2"/>
    <path d="M30 25v5m24-5v5m-18 4q6 8 12 0" strokeLinecap="round" strokeWidth="4"/>
    <path d="M20 36h6m32 0h6" stroke="#fc9383" strokeLinecap="round" strokeWidth="4"/>
    <path d="M64 54h5" strokeLinecap="round"/>
  </svg>;
}

export function ExplorerBoard({scene,editable,onEdit}: {
  scene:Scene; editable:boolean; onEdit:(edit:CableEdit)=>void;
}) {
  const ids = Object.keys(scene.names);
  const simple = ids.length === 2;
  const [picked,setPicked] = useState<string[]>([]);
  const ends = simple ? ids : picked;
  const [a,b] = ends;
  const linked = Boolean(a && b && cable(scene,a,b));
  const points = simple ? [[21,47],[79,47]] : [[50,24],[20,74],[80,74]];
  const point = (id:string) => points[ids.indexOf(id)];
  const choose = (id:string) => setPicked(prev => prev.includes(id)
    ? prev.filter(x=>x!==id) : [...prev.slice(-1),id]);
  return <>
    <div className={'ex-board' + (simple ? ' pair' : '')} role="group" aria-label="Network">
      <svg className="ex-wires" width="100%" height="100%" aria-hidden="true">
        {simple && !linked && <>
          <path d="M0 0" />
          <line x1="21%" x2="79%" y1="47%" y2="47%" stroke="#98b4c7" strokeWidth="3" strokeDasharray="5 6"/>
          <rect x="50%" y="47%" width="22" height="22" rx="11" fill="#fff2cc" transform="translate(-11,-11)"/>
          <text x="50%" y="47%" textAnchor="middle" dy="5" fill="#754900" fontWeight="800">?</text>
        </>}
        {[...scene.network.links.values()].map(link=>{
          const [x,y] = point(link.a.device.id), [u,v] = point(link.b.device.id);
          return <line key={link.id} x1={x+'%'} x2={u+'%'} y1={y+'%'} y2={v+'%'} stroke="#138479" strokeWidth="5"/>;
        })}
      </svg>
      {ids.map((id,i)=>{
        const [x,y] = point(id);
        const content = <><Computer tone={['#7fdcd0','#ffc470','#b6afff'][i]}/><strong>{scene.names[id]}</strong></>;
        const style = {left:x+'%',top:y+'%'};
        return simple || !editable
          ? <div key={id} className="ex-node" style={style}>{content}</div>
          : <button key={id} style={style} className="ex-node" aria-pressed={picked.includes(id)}
              onClick={()=>choose(id)}>{content}</button>;
      })}
    </div>
    <p className="ex-links">{[...scene.network.links.values()].map(l =>
      scene.names[l.a.device.id]+' ↔ '+scene.names[l.b.device.id]).join(' · ') || 'No cable connected'}</p>
    {editable && <div className="ex-edit">
      {!simple && <p>{ends.length === 0 ? 'Pick two devices.' : ends.map(id=>scene.names[id]).join(' + ')}</p>}
      <button disabled={!b} className={linked ? '' : 'ex-main'} onClick={()=>{
        onEdit({type:linked?'disconnect':'connect',a,b});
        setPicked([]);
      }}>{linked?'Unplug':'Connect'}</button>
    </div>}
  </>;
}
