import {createContext} from 'react'
import type {CampaignClock} from './api'

// Mesmo sinal que atualiza os celulares, inclusive para um mestre sem linha.
export const PhoneRevision=createContext(0)

export function storyTime(clock:CampaignClock,elapsedMs:number){
  return Date.parse(clock.time)+(clock.paused?0:Math.max(0,elapsedMs))
}
