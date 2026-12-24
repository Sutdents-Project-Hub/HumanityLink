import { expect, test } from 'vitest'
import { cutJigsaw, rowsFor } from './jigsaw'
import { arrangeSlots } from './PuzzlePicture'

test('every slot gets one piece and the cells cover the picture', () => {
  for (let slots = 1; slots <= 24; slots++) {
    const puzzle = cutJigsaw(slots)
    expect(puzzle.pieces).toHaveLength(slots)
    expect(rowsFor(slots + 1).reduce((sum, count) => sum + count, 0)).toBe(slots + 1)
    const area = [puzzle.people, ...puzzle.pieces].reduce((sum, { cell }) => sum + cell.width * cell.height, 0)
    expect(area).toBe(puzzle.width * puzzle.height)
    expect(cutJigsaw(slots)).toEqual(puzzle)
  }
})

test('known slots keep their place when new ones appear', () => {
  const first = arrangeSlots([{ id: 'room', capability: 'room' }, { id: 'devices', capability: 'laptop' }])
  expect(first.map(slot => slot.id)).toEqual(['devices', 'room'])
  const next = arrangeSlots([...first, { id: 'hidden:power', capability: 'power' as const }], first.map(slot => slot.id))
  expect(next.map(slot => slot.id)).toEqual(['devices', 'room', 'hidden:power'])
})
