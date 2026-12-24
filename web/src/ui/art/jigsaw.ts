/** Cuts a picture into interlocking pieces. Same input, same cut, so a piece never moves between renders. */

export interface Cell { x: number; y: number; width: number; height: number }
export interface PieceShape { index: number; row: number; cell: Cell; path: string }
export interface Jigsaw { width: number; height: number; people: PieceShape; pieces: PieceShape[] }

const UNIT = { width: 300, height: 280 }
const KNOB = 26

/** How many pieces go in each row. The people who asked always take one piece. */
export function rowsFor(total: number): number[] {
  if (total <= 2) return [total]
  if (total === 3) return [1, 2]
  const rows = total <= 6 ? 2 : total <= 15 ? 3 : Math.ceil(total / 5)
  const base = Math.floor(total / rows)
  const extra = total - base * rows
  // Spare pieces go to the outer rows first, which leaves the widest cells around the people in the middle.
  const order = Array.from({ length: rows }, (_, row) => row).sort((a, b) =>
    Math.abs(b - (rows - 1) / 2) - Math.abs(a - (rows - 1) / 2) || b - a)
  const result = Array.from({ length: rows }, () => base)
  for (const row of order.slice(0, extra)) result[row] += 1
  return result
}

/** A symmetric knob, so both neighbours trace exactly the same curve in opposite directions. */
function knob(along: number, side: number, step: 1 | -1, bulge: 1 | -1, vertical: boolean) {
  const point = (forward: number, out: number) => {
    const a = along + forward * step
    const b = side + out * bulge
    return vertical ? `${b} ${a}` : `${a} ${b}`
  }
  const k = KNOB
  return `L${point(-k * 0.55, 0)}C${point(-k * 0.2, 0)} ${point(-k * 0.35, k * 0.35)} ${point(-k * 0.6, k * 0.55)}` +
    `C${point(-k * 1.25, k * 1.1)} ${point(-k * 0.7, k * 1.65)} ${point(0, k * 1.65)}` +
    `C${point(k * 0.7, k * 1.65)} ${point(k * 1.25, k * 1.1)} ${point(k * 0.6, k * 0.55)}` +
    `C${point(k * 0.35, k * 0.35)} ${point(k * 0.2, 0)} ${point(k * 0.55, 0)}`
}

export function cutJigsaw(slots: number): Jigsaw {
  const counts = rowsFor(slots + 1)
  const width = Math.max(2, ...counts) * UNIT.width
  const height = counts.length * UNIT.height
  const peopleRow = counts.length === 2 ? 0 : Math.floor(counts.length / 2)
  const peopleColumn = Math.floor((counts[peopleRow] - 1) / 2)

  const grid = counts.map((count, row) => {
    const weights = Array.from({ length: count }, (_, column) => row === peopleRow && column === peopleColumn ? 1.45 : 1)
    const sum = weights.reduce((total, weight) => total + weight, 0)
    let x = 0
    return weights.map(weight => {
      const cell = { x: Math.round(x), y: row * UNIT.height, width: 0, height: UNIT.height }
      x += weight / sum * width
      cell.width = Math.round(x) - cell.x
      return cell
    })
  })

  const bulge = (a: number, b: number): 1 | -1 => (a * 7 + b * 5) % 2 === 0 ? 1 : -1
  /** Knobs shared by a cell and its neighbours in the row above (`upper` = row - 1) or below. */
  const joints = (cell: Cell, upper: number) => {
    const row = cell.y / UNIT.height
    return (grid[upper === row ? row + 1 : upper] ?? []).flatMap(other => {
      const from = Math.max(cell.x, other.x)
      const to = Math.min(cell.x + cell.width, other.x + other.width)
      return to - from >= 110 ? [{ at: (from + to) / 2, out: bulge(upper + 1, Math.round((from + to) / 100)) }] : []
    })
  }

  const shapes = grid.flatMap((cells, row) => cells.map((cell, column) => {
    const { x, y, width: w, height: h } = cell
    const middle = y + h / 2
    let path = `M${x} ${y}`
    if (row > 0) for (const joint of joints(cell, row - 1)) path += knob(joint.at, y, 1, joint.out, false)
    path += `L${x + w} ${y}`
    if (column < cells.length - 1) path += knob(middle, x + w, 1, bulge(row, column), true)
    path += `L${x + w} ${y + h}`
    if (row < grid.length - 1) for (const joint of joints(cell, row).reverse()) path += knob(joint.at, y + h, -1, joint.out, false)
    path += `L${x} ${y + h}`
    if (column > 0) path += knob(middle, x, -1, bulge(row, column - 1), true)
    return { row, cell, path: path + 'Z', isPeople: row === peopleRow && column === peopleColumn }
  }))
  const toPiece = ({ row, cell, path }: (typeof shapes)[number], index: number): PieceShape => ({ index, row, cell, path })
  return {
    width, height,
    people: toPiece(shapes.find(shape => shape.isPeople)!, -1),
    pieces: shapes.filter(shape => !shape.isPeople).map(toPiece),
  }
}
