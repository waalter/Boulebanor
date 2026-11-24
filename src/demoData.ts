import type { Inbox } from './types'

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000)
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000)
const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000)

export const demoInbox: Inbox = {
  source: 'demo',
  conversations: [
    {
      id: 1,
      title: 'Anna',
      identifier: '+46701234567',
      lastMessage: 'Ses imorgon då!',
      lastDate: minutesAgo(12),
      messages: [
        {
          id: 1,
          text: 'Hej! Har du tid att ta en fika imorgon?',
          isFromMe: false,
          date: hoursAgo(5),
          service: 'iMessage',
        },
        {
          id: 2,
          text: 'Absolut, vad sägs om 10:30 vid Sturekatten?',
          isFromMe: true,
          date: hoursAgo(4.8),
          service: 'iMessage',
        },
        {
          id: 3,
          text: 'Perfekt. Jag tar med skisserna också.',
          isFromMe: false,
          date: hoursAgo(4.5),
          service: 'iMessage',
        },
        {
          id: 4,
          text: 'Toppen — då syns vi där.',
          isFromMe: true,
          date: hoursAgo(4.4),
          service: 'iMessage',
        },
        {
          id: 5,
          text: 'Ses imorgon då!',
          isFromMe: false,
          date: minutesAgo(12),
          service: 'iMessage',
        },
      ],
    },
    {
      id: 2,
      title: 'Designteamet',
      identifier: 'chat-design',
      lastMessage: 'Jag pushar den nya layouten ikväll',
      lastDate: hoursAgo(2),
      messages: [
        {
          id: 10,
          text: 'Hur går det med landningssidan?',
          isFromMe: false,
          date: daysAgo(1),
          service: 'iMessage',
        },
        {
          id: 11,
          text: 'Nästan klar. Behöver bara finjustera typografin.',
          isFromMe: true,
          date: daysAgo(1),
          service: 'iMessage',
        },
        {
          id: 12,
          text: 'Nice. Kan du skicka en skärmdump när du är nöjd?',
          isFromMe: false,
          date: hoursAgo(6),
          service: 'iMessage',
        },
        {
          id: 13,
          text: 'Jag pushar den nya layouten ikväll',
          isFromMe: true,
          date: hoursAgo(2),
          service: 'iMessage',
        },
      ],
    },
    {
      id: 3,
      title: 'Mamma',
      identifier: '+46709876543',
      lastMessage: 'Kommer du på söndag?',
      lastDate: daysAgo(2),
      messages: [
        {
          id: 20,
          text: 'Hej älskling! Hur mår du?',
          isFromMe: false,
          date: daysAgo(3),
          service: 'iMessage',
        },
        {
          id: 21,
          text: 'Bra! Lite mycket på jobbet men det är okej.',
          isFromMe: true,
          date: daysAgo(3),
          service: 'iMessage',
        },
        {
          id: 22,
          text: 'Kommer du på söndag?',
          isFromMe: false,
          date: daysAgo(2),
          service: 'iMessage',
        },
      ],
    },
    {
      id: 4,
      title: 'Erik',
      identifier: 'erik@icloud.com',
      lastMessage: 'SMS: Parkeringen är bakom huset',
      lastDate: daysAgo(5),
      messages: [
        {
          id: 30,
          text: 'Är du på väg?',
          isFromMe: true,
          date: daysAgo(5),
          service: 'SMS',
        },
        {
          id: 31,
          text: 'Parkeringen är bakom huset',
          isFromMe: false,
          date: daysAgo(5),
          service: 'SMS',
        },
      ],
    },
  ],
}
