import { useRef, useState } from 'react';
import { advance, begin, canEdit, type Attempt, type LessonAction } from '../../discovery/lesson';
import { nextCase, recordAttempt, type SkillRecord } from '../../discovery/progress';
import {readSkills, writeSkill} from '../../storage/discovery';
import {SkillMap, milestone} from './SkillMap';
import { explainTrip } from '../../discovery/feedback';
import { missionFor } from '../../discovery/missions';
import { probe } from '../../discovery/probe';
import { buildScene, editScene, type CableEdit, type MissionId, type CaseId } from '../../discovery/scenes';
import { ExplorerBoard } from './ExplorerBoard';
import { TripPlayer } from './TripPlayer';
import './explorer.css';

export interface ExplorerProps { onHome:()=>void; onStartB01:()=>void }

export function ExplorerView({onHome,onStartB01}:ExplorerProps) {
  const [mode,setMode]=useState<'guest'|'device'|'temporary'|'loading'>();
  const [records,setRecords]=useState<SkillRecord[]>([]);
  const [current,setCurrent]=useState<Attempt>();
  const [busy,setBusy]=useState(false);
  const saving=useRef(false);
  const enter=async()=>{
    setMode('loading');
    try { setRecords(await readSkills());setMode('device'); }
    catch {setMode('temporary');}
  };
  const start=(id:MissionId,variant:CaseId)=>{
    const r=records.find(item=>item.missionId===id);
    setCurrent(begin(id,variant,r?.variation));
  };
  const save=async (s:Attempt)=>{
    if (saving.current) return;
    const record=recordAttempt(records.find(r=>r.missionId===s.id),s,Date.now());
    setRecords(prev=>[...prev.filter(r=>r.missionId!==s.id),record]);
    if (mode!=='device') return;
    saving.current=true;
    setBusy(true);
    try {await writeSkill(record);}
    catch {setMode('temporary');}
    finally {saving.current=false;setBusy(false);}
  };
  const banner=mode==='temporary'?<p role="alert">Progress is temporary. Offline storage is unavailable.</p>:null;
  if (current) return <MissionView key={current.id+current.variant+current.variation}
    initial={current} onHome={onHome} onStartB01={onStartB01} onMap={()=>setCurrent(undefined)}
    onRecord={save} guest={mode==='guest'} busy={busy} record={records.find(r=>r.missionId===current.id)}
    onPractice={()=>start(current.id,nextCase(records.find(r=>r.missionId===current.id)!,Date.now()))}
    banner={banner}/>;
  return <main className="explorer"><div className="ex-wrap">
    <header><button onClick={onHome}>‹ Home</button><strong>Explorer</strong></header>
    <section className="ex-card">
      <small>Network discovery</small><h1>Start with a cable</h1>
      {!mode ? <>
        <p>Help two computers talk. Make a guess, try it and see what happens.</p>
        <button className="ex-main" onClick={enter}>On this device</button>
        <p className="ex-note">Save progress here. Anyone using this device can see it.</p>
        <button style={{width:'100%'}} onClick={()=>setMode('guest')}>Guest practice</button>
        <p className="ex-note">Sharing a phone? Leave no progress when you go Home.</p>
      </> : mode==='loading'?<p role="status">Opening missions…</p>: <>
        {banner}
        <p>{mode==='guest'?'Guest practice · progress clears on Home':'Practice at your own pace.'}</p>
        <SkillMap records={records} start={start}/>
      </>}
    </section>
  </div></main>;
}

export function MissionView({initial,onHome,onStartB01,onPractice,onRecord,guest,busy,record,onMap,banner}:ExplorerProps & {
  initial:Attempt; onPractice:()=>void; onRecord:(s:Attempt)=>Promise<void>; guest:boolean; busy:boolean;
  record?:SkillRecord; onMap:()=>void; banner:React.ReactNode;
}) {
  const [s,setState] = useState(initial);
  const [scene,setScene] = useState(()=>buildScene(s.id,s.variant,s.variation));
  const [notice,setNotice] = useState('');
  const mission = missionFor(s.id);
  const [from,to] = scene.goals[0];
  const guided = s.variant === 'guided';
  const heading = useRef<HTMLHeadingElement>(null);
  const feedback = s.trip && explainTrip(scene,s.trip);
  const answer = mission.answers.find(a=>a.id===s.answer);
  const predicting = s.stage==='predict';
  const testing = s.stage==='experiment'||s.stage==='observe';
  const send = async (action:LessonAction)=>{
    if (busy) return;
    const next = advance(s,action);
    if (next.attempt !== s.attempt) setScene(buildScene(next.id,next.variant,next.variation));
    if (next!==s && (next.hints>s.hints || next.stage==='explain' || next.stage==='complete')) await onRecord(next);
    setNotice('');
    setState(next);
    if (next.stage!==s.stage && !testing) heading.current?.focus();
  };
  const edit = (action:CableEdit)=>{
    if (!editScene(scene,action)) {
      setNotice('That connection is unavailable. Unplug a cable first.');
      return;
    }
    send({type:'edit',revision:scene.revision});
  };
  const test = ()=>{
    const trip = probe(scene,from,to);
    if (trip.interrupted) return setNotice('The test stopped. Try again.');
    send({type:'observe',trip,attempt:s.attempt,seq:s.seq+1});
  };
  const reduced = typeof window!=='undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return <main className="explorer">
    <div className="ex-wrap">
      <header><button onClick={onHome}>‹ Home</button><strong>Explorer</strong>
        <button onClick={()=>send({type:'retry'})}>Retry</button></header>
      {banner}
      <fieldset disabled={busy} className="ex-card">
        <small>{guided?'Discover':s.variant==='review'?'Review':'Your turn'} · {s.id}</small>
        <h1 tabIndex={-1} ref={heading}>{mission.title}</h1>
        <p>{guided ? mission.story : 'Help '+scene.names[from]+' get a reply from '+scene.names[to]+'.'}</p>
        <ExplorerBoard key={s.attempt} scene={scene} editable={testing && canEdit(s)} onEdit={edit}/>
        <div role="status">
          {notice && <p>{notice}</p>}
          {feedback && <p className="ex-feedback"><strong>{feedback.observation}</strong> {feedback.next}</p>}
          {answer && <p className="ex-feedback">{answer.feedback}</p>}
        </div>
        {predicting && <>
          <h2>{mission.prediction}</h2>
          <div className="ex-row">{(['yes','no','unsure'] as const).map((choice,i)=>
            <button key={choice} onClick={()=>send({type:'predict',choice})}>{['Yes','No','I’m not sure'][i]}</button>)}</div>
          <p className="ex-note">Make a guess. You can’t lose points.</p>
        </>}
        {testing && <>
          {guided && !s.compared && <p>Let’s find out. Try sending a message first.</p>}
          <button className="ex-main" onClick={test}>Send a test</button>
        </>}
        {s.trip && s.stage!=='complete' &&
          <TripPlayer key={s.seq} names={scene.names} trip={s.trip} reducedMotion={reduced}/>}
        {s.stage==='explain' && <>
          <h2>{mission.question}</h2>
          <div className="ex-answers">{mission.answers.map(a=>
            <button key={a.id} onClick={()=>send({type:'explain',choice:a.id})}>{a.text}</button>)}</div>
        </>}
        {s.stage==='complete' && <>
          <h2>{guided?'You figured it out!':'You made a working connection!'}</h2>
          <p>{milestone(record)} · {guided?'Try a different setup.':s.hints || !s.firstCorrect ? 'Try a fresh challenge without clues.':'You solved a new case.'}</p>
          {guided ? <button className="ex-main" onClick={onPractice}>Try it on your own</button> :
            <><p>{mission.bridge}</p>
              {guest && <p>Leaving Guest practice opens a regular lab that saves on this device.</p>}
              <button className="ex-main" onClick={onStartB01}>Try B01</button></>}
        </>}
      </fieldset>
      <button className="ex-map-back" disabled={busy} onClick={onMap}>All missions</button>
      {testing && <aside>
        {s.hints>0 && <p role="status">{s.hints===3?'Show me · ':''}{mission.clues[s.hints-1]}</p>}
        {s.hints<3 && <div className="ex-row">
          {s.hints<2 && <button onClick={()=>send({type:'hint'})}>{s.hints?'Another hint':'Hint'}</button>}
          <button onClick={()=>send({type:'reveal'})}>Show me</button>
        </div>}
      </aside>}
    </div>
  </main>;
}
