import { useRef, useState } from 'react';
import { advance, begin, canEdit, type LessonAction } from '../../discovery/lesson';
import { explainTrip } from '../../discovery/feedback';
import { missionFor } from '../../discovery/missions';
import { probe } from '../../discovery/probe';
import { buildScene, editScene, type CableEdit } from '../../discovery/scenes';
import { ExplorerBoard } from './ExplorerBoard';
import { TripPlayer } from './TripPlayer';
import './explorer.css';

export interface ExplorerProps { onHome:()=>void; onStartB01:()=>void }

export function ExplorerView({onHome,onStartB01}:ExplorerProps) {
  const [s,setState] = useState(()=>begin('D01','guided'));
  const [scene,setScene] = useState(()=>buildScene(s.id,s.variant));
  const [notice,setNotice] = useState('');
  const mission = missionFor(s.id);
  const [from,to] = scene.goals[0];
  const guided = s.variant === 'guided';
  const heading = useRef<HTMLHeadingElement>(null);
  const feedback = s.trip && explainTrip(scene,s.trip);
  const answer = mission.answers.find(a=>a.id===s.answer);
  const predicting = s.stage==='predict';
  const testing = s.stage==='experiment'||s.stage==='observe';
  const send = (action:LessonAction)=>{
    const next = advance(s,action);
    if (next.attempt !== s.attempt) setScene(buildScene(next.id,next.variant));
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
      <section className="ex-card">
        <small>{guided?'First mission':'Your turn'} · {s.id}</small>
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
          {guided ? <button className="ex-main" onClick={()=>send({type:'apply'})}>Try it on your own</button> :
            <><p>{mission.bridge}</p><button className="ex-main" onClick={onStartB01}>Try B01</button></>}
        </>}
      </section>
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
