import { schoolMissions } from './school';
import { addressMissions } from './addressWorld';
import { journeyMissions } from './journeyWorld';
import { hospital, hospitalMissions } from './hospitalWorld';
import { smartSchool, smartMissions } from './smartSchoolWorld';
import { routedClubs, routedMissions } from './routedClubs';
import { communities, communityMissions } from './communities';
import { detours, detourMissions } from './detours';
import { guardians, guardianMissions } from './guardians';
import { edge, edgeMissions } from './edge';
import { city, cityMissions } from './city';
import { ring, ringMissions } from './ring';
import { finalBuild, finalMissions } from './finalBuild';
import { buildSchools, schoolBuildMissions } from './buildSchools';
import { builder, builderMissions } from './builder';
import type { CaseId, MissionId } from './scenes';
import type { Investigation } from './investigation';

export interface Mission {
  investigate?: (variant: CaseId, variation: number) => Investigation;
  lab: string;
  title: string;
  story: string;
  prediction: string;
  question: string;
  answers: { id: string; text: string; feedback: string }[];
  correct: string;
  clues: [string, string, string];
  bridge: string;
}

const first: Mission = {
  lab: 'B01',
  title: 'A first hello',
  story: 'Mia wants to check if Carlo’s computer can answer.',
  prediction: 'Can Carlo answer while the cable is loose?',
  question: 'What did the reply tell us?',
  answers: [
    {
      id: 'website',
      text: 'We opened a website.',
      feedback: 'We only sent a test. We didn’t ask a website for a page.',
    },
    {
      id: 'reply',
      text: 'The other computer answered.',
      feedback: 'A ping is a test message. A reply tells us the message got there and back.',
    },
    {
      id: 'same',
      text: 'Both computers have the same address.',
      feedback: 'Each computer has its own address so the reply knows where to go.',
    },
  ],
  correct: 'reply',
  clues: [
    'Look at the line between the computers.',
    'Check if both ends of the cable are plugged in.',
    'Connect the two computers named in your task. Then send a test.',
  ],
  bridge:
    'Konek gave each computer an address. In the first lab you’ll enter the addresses and use Ping to send a test.',
};

function activities<T extends MissionId>(
  metadata: Record<T, Mission>,
  build: (id: T, variant: CaseId, variation: number) => Investigation,
) {
  const entries = { ...metadata };
  for (const id in entries) {
    entries[id] = { ...metadata[id], investigate: (variant, variation) => build(id, variant, variation) };
  }
  return entries;
}

const missions: Record<MissionId, Mission> = {
  ...schoolMissions,
  ...addressMissions,
  ...journeyMissions,
  ...activities(hospitalMissions, hospital),
  ...activities(smartMissions, smartSchool),
  ...activities(routedMissions, routedClubs),
  ...activities(communityMissions, communities),
  ...activities(detourMissions, detours),
  ...activities(guardianMissions, guardians),
  ...activities(edgeMissions, edge),
  ...activities(cityMissions, city),
  ...activities(ringMissions, ring),
  ...activities(finalMissions, finalBuild),
  ...activities(schoolBuildMissions, buildSchools),
  ...activities(builderMissions, builder),
  D01: first,
  D02: {
    lab: 'L02',
    title: 'The right address',
    story: 'Mia wants a reply from Carlo. Each computer has a number called an address.',
    prediction: 'If Ben answers, have we heard from Carlo?',
    question: 'Why check the address before sending?',
    answers: [
      {
        id: 'speed',
        text: 'It makes the reply faster.',
        feedback: 'An address tells us where to send the test.',
      },
      {
        id: 'cable',
        text: 'It connects a loose cable.',
        feedback: 'The cable still needs to be plugged in.',
      },
      {
        id: 'target',
        text: 'It tells us which computer to ask.',
        feedback: 'An IP address identifies the destination. Getting any reply is only part of the task.',
      },
    ],
    correct: 'target',
    clues: [
      'Read the name you need.',
      'Find the number under that name.',
      'Choose the whole address printed under the person you want to reach.',
    ],
    bridge: 'Both cables work. Can you fix the computer with the wrong address?',
  },
  D03: {
    lab: 'L05',
    title: 'The missing cable',
    story: 'Can one computer lose its connection while the others keep talking?',
    prediction: 'If we unplug Carlo, can Mia still reach Ben?',
    question: 'One test failed and another worked. What helped us find the break?',
    answers: [
      {
        id: 'compare',
        text: 'Comparing the two trips.',
        feedback: 'A working trip helps narrow down the break. Check both trips after a repair.',
      },
      { id: 'all', text: 'Assuming every cable was broken.', feedback: 'One pair could still talk.' },
      { id: 'name', text: 'Changing the computer names.', feedback: 'A new name won’t fix a loose cable.' },
    ],
    correct: 'compare',
    clues: [
      'Which pair still works?',
      'Look for the computer without a line.',
      'Pick the loose computer and the switch. Connect them and test both trips again.',
    ],
    bridge: 'Find the broken part of a network that used to work.',
  },
  D04: {
    lab: 'L01',
    title: 'One classroom',
    story: 'Four friends want to talk. Each computer has one cable socket.',
    prediction: 'Can one switch join all four computers?',
    question: 'What did the switch let us do?',
    answers: [
      { id: 'web', text: 'Open any website.', feedback: 'These tests stayed in the classroom.' },
      {
        id: 'join',
        text: 'Connect several computers in one room.',
        feedback:
          'A switch learns where devices are connected. It can ask several ports before sending a message to one.',
      },
      {
        id: 'same',
        text: 'Give everyone one shared address.',
        feedback: 'Each computer still has its own address.',
      },
    ],
    correct: 'join',
    clues: [
      'Each friend needs a path.',
      'Which device has space for several cables?',
      'Pick a computer and the switch. Connect them. Repeat for each missing line.',
    ],
    bridge: 'Build your own small network with a switch.',
  },
  D05: {
    lab: 'L03',
    title: 'Two classrooms',
    story: 'Room A and Room B each have a switch. A router joins their networks.',
    prediction: 'If we unplug the router, can a message still cross to the other room?',
    question: 'What helped the message reach the other network?',
    answers: [
      {
        id: 'name',
        text: 'Renaming the classroom.',
        feedback: 'A label alone can’t move messages between rooms.',
      },
      {
        id: 'switch',
        text: 'A classroom switch on its own.',
        feedback: 'The switches kept nearby computers connected while the rooms were separated.',
      },
      {
        id: 'router',
        text: 'A router linked to both rooms.',
        feedback:
          'A router moves packets between networks. Nearby computers could still talk without crossing the router.',
      },
    ],
    correct: 'router',
    clues: [
      'Compare a nearby trip with one across rooms.',
      'Which device sits between both rooms?',
      'Connect the room with the missing line to the router. Test both trips.',
    ],
    bridge: 'Connect two local networks by setting up a router.',
  },
};

export function missionFor(id: MissionId): Mission {
  return missions[id];
}
