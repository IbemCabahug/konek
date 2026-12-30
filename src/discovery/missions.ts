import type { MissionId } from './scenes';

export interface Mission {
  title: string;
  story: string;
  prediction: string;
  question: string;
  answers: {id:string; text:string; feedback:string}[];
  correct: string;
  clues: [string,string,string];
  bridge: string;
}

const first: Mission = {
  title: 'A first hello',
  story: 'Mia wants to check if Carlo’s computer can answer.',
  prediction: 'Can Carlo answer while the cable is loose?',
  question: 'What did the reply tell us?',
  answers: [
    {id:'website',text:'We opened a website.',feedback:'We only sent a test. We didn’t ask a website for a page.'},
    {id:'reply',text:'The other computer answered.',feedback:'A ping is a test message. A reply tells us the message got there and back.'},
    {id:'same',text:'Both computers have the same address.',feedback:'Each computer has its own address so the reply knows where to go.'},
  ],
  correct:'reply',
  clues:['Look at the line between the computers.', 'Check if both ends of the cable are plugged in.',
    'Connect the two computers named in your task. Then send a test.'],
  bridge:'Konek gave each computer an address. In the first lab you’ll enter the addresses and use Ping to send a test.',
};

export function missionFor(id: MissionId): Mission {
  if (id !== 'D01') throw new Error('Unknown mission');
  return first;
}
