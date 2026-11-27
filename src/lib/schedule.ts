import type { Idea } from '../types'

export const itemsOn = (ideas: Idea[], day: string) =>
  ideas.filter((i) => i.scheduledDay === day).sort((a, b) => a.order - b.order || a.createdAt - b.createdAt)

export const nextOrder = (ideas: Idea[], day: string) =>
  itemsOn(ideas, day).reduce((max, i) => Math.max(max, i.order + 1), 0)
