export type MagnetSize = 'S' | 'M' | 'L' | 'XL'
export type Pole = 'N' | 'S'

export interface Vec2 {
  x: number
  y: number
}

export interface Magnet {
  id: string
  x: number
  y: number
  angle: number
  vx: number
  vy: number
  angularVelocity: number
  size: MagnetSize
  dragging: boolean
}

export interface Connection {
  key: string
  a: string
  b: string
  poleA: Pole
  poleB: Pole
}

export interface Spark {
  x: number
  y: number
  vx: number
  vy: number
  age: number
  life: number
  color: string
}

export interface PhysicsSettings {
  power: number
  gravity: boolean
}

export interface BoardSize {
  width: number
  height: number
}

export interface MagnetSnapshot {
  x: number
  y: number
  angle: number
  size: MagnetSize
}

export const SIZE_CONFIG: Record<MagnetSize, {
  length: number
  width: number
  strength: number
  mass: number
  label: string
}> = {
  S: { length: 58, width: 27, strength: 1, mass: 1, label: 'Small' },
  M: { length: 86, width: 34, strength: 2.1, mass: 2.2, label: 'Medium' },
  L: { length: 120, width: 43, strength: 4.2, mass: 4.5, label: 'Large' },
  XL: { length: 158, width: 52, strength: 7.2, mass: 8, label: 'Extra large' },
}

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value))

const normalizeAngle = (angle: number) =>
  Math.atan2(Math.sin(angle), Math.cos(angle))

const id = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`

export function getPole(magnet: Magnet, pole: Pole): Vec2 {
  const direction = pole === 'N' ? 1 : -1
  const halfLength = SIZE_CONFIG[magnet.size].length / 2
  return {
    x: magnet.x + Math.cos(magnet.angle) * halfLength * direction,
    y: magnet.y + Math.sin(magnet.angle) * halfLength * direction,
  }
}

function cross(a: Vec2, b: Vec2) {
  return a.x * b.y - a.y * b.x
}

function connectionKey(a: string, poleA: Pole, b: string, poleB: Pole) {
  return a < b
    ? `${a}:${poleA}|${b}:${poleB}`
    : `${b}:${poleB}|${a}:${poleA}`
}

export class MagnetWorld {
  magnets: Magnet[] = []
  connections: Connection[] = []
  sparks: Spark[] = []
  onSnap?: (strength: number) => void
  onCollide?: (impact: number, mass: number) => void
  onRepel?: (strength: number) => void
  private collideCooldown = 0
  private repelCooldown = 0

  add(size: MagnetSize, x: number, y: number, angle = Math.random() * 0.5 - 0.25) {
    const magnet: Magnet = {
      id: id(),
      x,
      y,
      angle,
      vx: 0,
      vy: 0,
      angularVelocity: 0,
      size,
      dragging: false,
    }
    this.magnets.push(magnet)
    return magnet
  }

  remove(magnetId: string) {
    this.magnets = this.magnets.filter((magnet) => magnet.id !== magnetId)
    this.connections = this.connections.filter(
      (connection) => connection.a !== magnetId && connection.b !== magnetId,
    )
  }

  clear() {
    this.magnets = []
    this.connections = []
    this.sparks = []
  }

  load(snapshots: MagnetSnapshot[], board: BoardSize) {
    this.clear()
    for (const snapshot of snapshots.slice(0, 60)) {
      const magnet = this.add(
        snapshot.size,
        clamp(snapshot.x * board.width, 30, board.width - 30),
        clamp(snapshot.y * board.height, 30, board.height - 30),
        snapshot.angle,
      )
      magnet.vx = 0
      magnet.vy = 0
    }
  }

  snapshot(board: BoardSize): MagnetSnapshot[] {
    return this.magnets.map((magnet) => ({
      x: magnet.x / Math.max(1, board.width),
      y: magnet.y / Math.max(1, board.height),
      angle: magnet.angle,
      size: magnet.size,
    }))
  }

  breakConnections(magnetId: string) {
    this.connections = this.connections.filter(
      (connection) => connection.a !== magnetId && connection.b !== magnetId,
    )
  }

  step(dt: number, board: BoardSize, settings: PhysicsSettings) {
    this.collideCooldown = Math.max(0, this.collideCooldown - dt)
    this.repelCooldown = Math.max(0, this.repelCooldown - dt)
    const forces = new Map<string, Vec2>()
    const torques = new Map<string, number>()
    for (const magnet of this.magnets) {
      forces.set(magnet.id, { x: 0, y: settings.gravity ? 620 * SIZE_CONFIG[magnet.size].mass : 0 })
      torques.set(magnet.id, 0)
    }

    for (let i = 0; i < this.magnets.length; i += 1) {
      for (let j = i + 1; j < this.magnets.length; j += 1) {
        this.applyMagneticPair(this.magnets[i], this.magnets[j], settings.power, forces, torques)
      }
    }

    for (const connection of [...this.connections]) {
      const a = this.magnets.find((magnet) => magnet.id === connection.a)
      const b = this.magnets.find((magnet) => magnet.id === connection.b)
      if (!a || !b) continue
      const pointA = getPole(a, connection.poleA)
      const pointB = getPole(b, connection.poleB)
      const dx = pointB.x - pointA.x
      const dy = pointB.y - pointA.y
      const distance = Math.hypot(dx, dy)
      if (distance > 62) {
        this.connections = this.connections.filter((item) => item.key !== connection.key)
        continue
      }
      const safeDistance = Math.max(0.001, distance)
      const nx = dx / safeDistance
      const ny = dy / safeDistance
      const relativeSpeed = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny
      const spring = clamp(distance * 72 + relativeSpeed * 9, -1900, 1900)
      this.applyAtPoint(a, { x: nx * spring, y: ny * spring }, pointA, forces, torques)
      this.applyAtPoint(b, { x: -nx * spring, y: -ny * spring }, pointB, forces, torques)
    }

    for (const magnet of this.magnets) {
      if (magnet.dragging) continue
      const config = SIZE_CONFIG[magnet.size]
      const force = forces.get(magnet.id)!
      magnet.vx += (force.x / config.mass) * dt
      magnet.vy += (force.y / config.mass) * dt
      magnet.angularVelocity += (torques.get(magnet.id)! / (config.mass * config.length * 38)) * dt
      const speed = Math.hypot(magnet.vx, magnet.vy)
      if (speed > 920) {
        magnet.vx *= 920 / speed
        magnet.vy *= 920 / speed
      }
      magnet.angularVelocity = clamp(magnet.angularVelocity, -8, 8)
      const damping = Math.pow(settings.gravity ? 0.965 : 0.982, dt * 60)
      magnet.vx *= damping
      magnet.vy *= damping
      magnet.angularVelocity *= Math.pow(0.955, dt * 60)
      magnet.x += magnet.vx * dt
      magnet.y += magnet.vy * dt
      magnet.angle = normalizeAngle(magnet.angle + magnet.angularVelocity * dt)
      this.constrainToBoard(magnet, board)
    }

    for (let iteration = 0; iteration < 2; iteration += 1) {
      for (let i = 0; i < this.magnets.length; i += 1) {
        for (let j = i + 1; j < this.magnets.length; j += 1) {
          this.resolveCollision(this.magnets[i], this.magnets[j])
        }
      }
    }

    this.sparks = this.sparks
      .map((spark) => ({
        ...spark,
        x: spark.x + spark.vx * dt,
        y: spark.y + spark.vy * dt,
        vy: spark.vy + 45 * dt,
        age: spark.age + dt,
      }))
      .filter((spark) => spark.age < spark.life)
  }

  private applyMagneticPair(
    a: Magnet,
    b: Magnet,
    power: number,
    forces: Map<string, Vec2>,
    torques: Map<string, number>,
  ) {
    const configA = SIZE_CONFIG[a.size]
    const configB = SIZE_CONFIG[b.size]
    const centerDistance = Math.hypot(b.x - a.x, b.y - a.y)
    const range = 245 + 12 * (configA.strength + configB.strength)
    if (centerDistance > range) return

    for (const poleA of ['N', 'S'] as Pole[]) {
      for (const poleB of ['N', 'S'] as Pole[]) {
        const pointA = getPole(a, poleA)
        const pointB = getPole(b, poleB)
        const dx = pointB.x - pointA.x
        const dy = pointB.y - pointA.y
        const distanceSquared = dx * dx + dy * dy + 250
        const distance = Math.sqrt(distanceSquared)
        const same = poleA === poleB
        const direction = same ? -1 : 1
        const magnitude = clamp(
          (180000 * configA.strength * configB.strength * power) / distanceSquared,
          0,
          3200,
        )
        const force = {
          x: (dx / distance) * magnitude * direction,
          y: (dy / distance) * magnitude * direction,
        }
        this.applyAtPoint(a, force, pointA, forces, torques)
        this.applyAtPoint(b, { x: -force.x, y: -force.y }, pointB, forces, torques)

        if (same && distance < 52 && this.repelCooldown === 0) {
          const nx = dx / distance
          const ny = dy / distance
          const closingSpeed = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny
          if (closingSpeed < -30) {
            this.repelCooldown = 0.4
            this.onRepel?.(Math.max(configA.strength, configB.strength))
          }
        }

        if (!same && distance < 16 && centerDistance > (configA.length + configB.length) * 0.38) {
          const key = connectionKey(a.id, poleA, b.id, poleB)
          if (!this.connections.some((connection) => connection.key === key)) {
            this.connections.push({ key, a: a.id, b: b.id, poleA, poleB })
            this.emitSparks((pointA.x + pointB.x) / 2, (pointA.y + pointB.y) / 2)
            this.onSnap?.(Math.max(configA.strength, configB.strength))
          }
        }
      }
    }
  }

  private applyAtPoint(
    magnet: Magnet,
    force: Vec2,
    point: Vec2,
    forces: Map<string, Vec2>,
    torques: Map<string, number>,
  ) {
    if (magnet.dragging) return
    const total = forces.get(magnet.id)!
    total.x += force.x
    total.y += force.y
    const arm = { x: point.x - magnet.x, y: point.y - magnet.y }
    torques.set(magnet.id, torques.get(magnet.id)! + cross(arm, force))
  }

  private resolveCollision(a: Magnet, b: Magnet) {
    const connection = this.connections.some(
      (item) => (item.a === a.id && item.b === b.id) || (item.a === b.id && item.b === a.id),
    )
    const configA = SIZE_CONFIG[a.size]
    const configB = SIZE_CONFIG[b.size]
    const axes = [
      { x: Math.cos(a.angle), y: Math.sin(a.angle) },
      { x: -Math.sin(a.angle), y: Math.cos(a.angle) },
      { x: Math.cos(b.angle), y: Math.sin(b.angle) },
      { x: -Math.sin(b.angle), y: Math.cos(b.angle) },
    ]
    const center = { x: b.x - a.x, y: b.y - a.y }
    let smallestOverlap = Infinity
    let smallestAxis = axes[0]

    for (const axis of axes) {
      const projectionA =
        Math.abs(axis.x * Math.cos(a.angle) + axis.y * Math.sin(a.angle)) * configA.length / 2 +
        Math.abs(axis.x * -Math.sin(a.angle) + axis.y * Math.cos(a.angle)) * configA.width / 2
      const projectionB =
        Math.abs(axis.x * Math.cos(b.angle) + axis.y * Math.sin(b.angle)) * configB.length / 2 +
        Math.abs(axis.x * -Math.sin(b.angle) + axis.y * Math.cos(b.angle)) * configB.width / 2
      const distance = Math.abs(center.x * axis.x + center.y * axis.y)
      const overlap = projectionA + projectionB - distance
      if (overlap <= 0) return
      if (overlap < smallestOverlap) {
        smallestOverlap = overlap
        smallestAxis = axis
      }
    }

    const sign = center.x * smallestAxis.x + center.y * smallestAxis.y < 0 ? -1 : 1
    const nx = smallestAxis.x * sign
    const ny = smallestAxis.y * sign
    const correction = Math.min(smallestOverlap, 8) * (connection ? 0.28 : 0.58)
    const invA = a.dragging ? 0 : 1 / configA.mass
    const invB = b.dragging ? 0 : 1 / configB.mass
    const totalInv = invA + invB
    if (totalInv === 0) return
    a.x -= nx * correction * (invA / totalInv)
    a.y -= ny * correction * (invA / totalInv)
    b.x += nx * correction * (invB / totalInv)
    b.y += ny * correction * (invB / totalInv)
    const relativeVelocity = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny
    if (relativeVelocity < 0) {
      const impulse = -(1.12 * relativeVelocity) / totalInv
      a.vx -= nx * impulse * invA
      a.vy -= ny * impulse * invA
      b.vx += nx * impulse * invB
      b.vy += ny * impulse * invB

      const impact = -relativeVelocity
      if (impact > 42 && this.collideCooldown === 0) {
        this.collideCooldown = 0.05
        this.onCollide?.(impact, Math.max(configA.mass, configB.mass))
      }
    }
  }

  private constrainToBoard(magnet: Magnet, board: BoardSize) {
    const config = SIZE_CONFIG[magnet.size]
    const radius = Math.hypot(config.length / 2, config.width / 2)
    if (magnet.x < radius) {
      magnet.x = radius
      magnet.vx = Math.abs(magnet.vx) * 0.38
    } else if (magnet.x > board.width - radius) {
      magnet.x = board.width - radius
      magnet.vx = -Math.abs(magnet.vx) * 0.38
    }
    if (magnet.y < radius) {
      magnet.y = radius
      magnet.vy = Math.abs(magnet.vy) * 0.38
    } else if (magnet.y > board.height - radius) {
      magnet.y = board.height - radius
      magnet.vy = -Math.abs(magnet.vy) * 0.28
    }
  }

  private emitSparks(x: number, y: number) {
    const colors = ['#f8c84c', '#fff3ad', '#ffffff', '#ff8b64']
    for (let i = 0; i < 14; i += 1) {
      const angle = (Math.PI * 2 * i) / 14 + Math.random() * 0.35
      const speed = 45 + Math.random() * 100
      this.sparks.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        age: 0,
        life: 0.35 + Math.random() * 0.25,
        color: colors[i % colors.length],
      })
    }
  }
}

export function pointInMagnet(point: Vec2, magnet: Magnet, padding = 9) {
  const config = SIZE_CONFIG[magnet.size]
  const dx = point.x - magnet.x
  const dy = point.y - magnet.y
  const localX = dx * Math.cos(magnet.angle) + dy * Math.sin(magnet.angle)
  const localY = -dx * Math.sin(magnet.angle) + dy * Math.cos(magnet.angle)
  return (
    Math.abs(localX) <= config.length / 2 + padding &&
    Math.abs(localY) <= config.width / 2 + padding
  )
}

export function magneticFieldAt(point: Vec2, magnets: Magnet[], power: number) {
  const field = { x: 0, y: 0 }
  for (const magnet of magnets) {
    for (const pole of ['N', 'S'] as Pole[]) {
      const source = getPole(magnet, pole)
      const dx = point.x - source.x
      const dy = point.y - source.y
      const distanceSquared = dx * dx + dy * dy + 380
      const distance = Math.sqrt(distanceSquared)
      const sign = pole === 'N' ? 1 : -1
      const magnitude = SIZE_CONFIG[magnet.size].strength * power * sign / distanceSquared
      field.x += (dx / distance) * magnitude
      field.y += (dy / distance) * magnitude
    }
  }
  return field
}
