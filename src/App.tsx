import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Camera,
  ChevronDown,
  CircleHelp,
  Eye,
  EyeOff,
  FlipHorizontal2,
  Grid3X3,
  Magnet as MagnetIcon,
  RotateCcw,
  Share2,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  Weight,
  X,
} from 'lucide-react'
import {
  MagnetWorld,
  SIZE_CONFIG,
  getPole,
  magneticFieldAt,
  pointInMagnet,
  type BoardSize,
  type Magnet,
  type MagnetSize,
  type PhysicsSettings,
  type Pole,
  type Vec2,
} from './physics'
import { SoundKit } from './sound'

type Theme = 'fridge' | 'chalkboard' | 'space' | 'neon'

interface Settings extends PhysicsSettings {
  field: boolean
  filings: boolean
  sound: boolean
  theme: Theme
}

interface DragState {
  magnet: Magnet
  offsetX: number
  offsetY: number
  lastX: number
  lastY: number
  lastTime: number
}

interface TrayGhost {
  size: MagnetSize
  x: number
  y: number
  active: boolean
}

const STORAGE_KEY = 'magnet-playground-v1'
const DEFAULT_SETTINGS: Settings = {
  power: 0.72,
  gravity: false,
  field: false,
  filings: false,
  sound: true,
  theme: 'fridge',
}
const SIZES: MagnetSize[] = ['S', 'M', 'L', 'XL']
const themes: { id: Theme; label: string; emoji: string }[] = [
  { id: 'fridge', label: 'Fridge', emoji: '☁️' },
  { id: 'chalkboard', label: 'Chalkboard', emoji: '✏️' },
  { id: 'space', label: 'Space', emoji: '🚀' },
  { id: 'neon', label: 'Neon', emoji: '⚡' },
]

const themeColors: Record<Theme, { grid: string; filing: string; hint: string }> = {
  fridge: { grid: 'rgba(66,91,110,.075)', filing: 'rgba(45,64,78,.48)', hint: '#496275' },
  chalkboard: { grid: 'rgba(255,255,255,.055)', filing: 'rgba(239,238,206,.53)', hint: '#edf1da' },
  space: { grid: 'rgba(120,168,255,.06)', filing: 'rgba(163,195,255,.58)', hint: '#dbe7ff' },
  neon: { grid: 'rgba(94,255,228,.06)', filing: 'rgba(117,255,233,.62)', hint: '#c6fff5' },
}

function roundedRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  context.beginPath()
  context.roundRect(x, y, width, height, radius)
}

function getCanvasPoint(event: React.PointerEvent, canvas: HTMLCanvasElement): Vec2 {
  const bounds = canvas.getBoundingClientRect()
  return { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
}

function isInside(element: DOMRect | undefined, x: number, y: number) {
  if (!element) return false
  return x >= element.left && x <= element.right && y >= element.top && y <= element.bottom
}

function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const worldRef = useRef(new MagnetWorld())
  const boardRef = useRef<BoardSize>({ width: 1, height: 1 })
  const dragRef = useRef<DragState | null>(null)
  const soundRef = useRef(new SoundKit())
  const settingsRef = useRef<Settings>({ ...DEFAULT_SETTINGS })
  const selectedIdRef = useRef<string | null>(null)
  const ghostRef = useRef<TrayGhost | null>(null)
  const loadedRef = useRef(false)
  const toastTimerRef = useRef(0)

  const [settings, setSettingsState] = useState<Settings>({ ...DEFAULT_SETTINGS })
  const [selectedId, setSelectedIdState] = useState<string | null>(null)
  const [connectionCount, setConnectionCount] = useState(0)
  const [showSettings, setShowSettings] = useState(false)
  const [showHelp, setShowHelp] = useState(false)
  const [trayGhost, setTrayGhost] = useState<TrayGhost | null>(null)
  const [trashHot, setTrashHot] = useState(false)
  const [toast, setToast] = useState('')

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    settingsRef.current = { ...settingsRef.current, ...patch }
    soundRef.current.enabled = settingsRef.current.sound
    setSettingsState(settingsRef.current)
  }, [])

  /** Selection is deliberately single-magnet: the ref keeps the render loop in sync. */
  const select = useCallback((id: string | null) => {
    selectedIdRef.current = id
    setSelectedIdState(id)
  }, [])

  const notify = useCallback((message: string) => {
    setToast(message)
    window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToast(''), 1800)
  }, [])

  const showGhost = useCallback((ghost: TrayGhost | null) => {
    ghostRef.current = ghost
    setTrayGhost(ghost)
  }, [])

  useEffect(() => {
    const world = worldRef.current
    const kit = soundRef.current
    world.onSnap = (strength) => {
      kit.snap(strength)
      if (settingsRef.current.sound) navigator.vibrate?.(20)
    }
    world.onCollide = (impact, mass) => {
      kit.clack(impact, mass)
      if (settingsRef.current.sound && impact > 220) navigator.vibrate?.(12)
    }
    world.onRepel = (strength) => kit.repel(strength)
  }, [])

  const render = useCallback((context: CanvasRenderingContext2D) => {
    const world = worldRef.current
    const board = boardRef.current
    const current = settingsRef.current
    const palette = themeColors[current.theme]
    context.clearRect(0, 0, board.width, board.height)

    if (current.theme === 'space') {
      context.fillStyle = 'rgba(255,255,255,.5)'
      for (let y = 22; y < board.height; y += 71) {
        for (let x = 31 + (y % 3) * 13; x < board.width; x += 109) {
          context.fillRect(x, y, 1.5, 1.5)
        }
      }
    }

    context.strokeStyle = palette.grid
    context.lineWidth = 1
    context.beginPath()
    for (let x = 24; x < board.width; x += 32) {
      context.moveTo(x, 0)
      context.lineTo(x, board.height)
    }
    for (let y = 24; y < board.height; y += 32) {
      context.moveTo(0, y)
      context.lineTo(board.width, y)
    }
    context.stroke()

    if (current.field && world.magnets.length) {
      drawField(context, world.magnets, board, current.power, palette.filing, false)
    }
    if (current.filings && world.magnets.length) {
      drawField(context, world.magnets, board, current.power, palette.filing, true)
    }
    drawInteractionHints(context, world.magnets)

    for (const magnet of world.magnets) {
      drawMagnet(context, magnet, magnet.id === selectedIdRef.current)
    }
    for (const spark of world.sparks) {
      const progress = spark.age / spark.life
      context.globalAlpha = 1 - progress
      context.fillStyle = spark.color
      context.beginPath()
      context.arc(spark.x, spark.y, 3.6 * (1 - progress) + 0.7, 0, Math.PI * 2)
      context.fill()
    }
    context.globalAlpha = 1

    if (!world.magnets.length && !ghostRef.current) {
      context.fillStyle = palette.hint
      context.textAlign = 'center'
      context.font = '700 18px Nunito, system-ui'
      context.fillText('Tap a magnet below to start playing!', board.width / 2, board.height / 2 - 8)
      context.globalAlpha = 0.65
      context.font = '500 14px Nunito, system-ui'
      context.fillText('Or drag one straight onto the board', board.width / 2, board.height / 2 + 20)
      context.globalAlpha = 1
    }
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const context = canvas.getContext('2d')
    if (!context) return
    let animationFrame = 0
    let previous = performance.now()
    let accumulator = 0
    let uiTimer = 0
    let saveTimer = 0

    const resize = () => {
      const bounds = canvas.getBoundingClientRect()
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      boardRef.current = { width: bounds.width, height: bounds.height }
      canvas.width = Math.round(bounds.width * ratio)
      canvas.height = Math.round(bounds.height * ratio)
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)

    if (!loadedRef.current) {
      loadedRef.current = true
      try {
        const shared = new URLSearchParams(window.location.search).get('layout')
        const local = localStorage.getItem(STORAGE_KEY)
        const raw = shared ? decodeURIComponent(escape(atob(shared))) : local
        const payload = raw ? JSON.parse(raw) : null
        if (payload?.settings) updateSettings(payload.settings)
        if (payload?.magnets) worldRef.current.load(payload.magnets, boardRef.current)
      } catch {
        localStorage.removeItem(STORAGE_KEY)
      }
    }

    const tick = (now: number) => {
      const elapsed = Math.min((now - previous) / 1000, 0.05)
      previous = now
      accumulator += elapsed
      let steps = 0
      while (accumulator >= 1 / 60 && steps < 4) {
        worldRef.current.step(1 / 60, boardRef.current, settingsRef.current)
        accumulator -= 1 / 60
        steps += 1
      }
      render(context)

      uiTimer += elapsed
      if (uiTimer > 0.25) {
        setConnectionCount(worldRef.current.connections.length)
        uiTimer = 0
      }
      saveTimer += elapsed
      if (saveTimer > 2) {
        try {
          localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify({
              magnets: worldRef.current.snapshot(boardRef.current),
              settings: settingsRef.current,
            }),
          )
        } catch {
          // Storage can be unavailable in private browsing modes.
        }
        saveTimer = 0
      }
      animationFrame = requestAnimationFrame(tick)
    }
    animationFrame = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(animationFrame)
      observer.disconnect()
    }
  }, [render, updateSettings])

  useEffect(() => {
    const unlock = () => soundRef.current.unlock()
    window.addEventListener('pointerdown', unlock, { once: true })
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') select(null)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', onKey)
    }
  }, [select])

  const spawn = (size: MagnetSize, x: number, y: number) => {
    const magnet = worldRef.current.add(size, x, y)
    select(magnet.id)
    soundRef.current.clack(120, SIZE_CONFIG[size].mass)
    return magnet
  }

  const spawnAtCenter = (size: MagnetSize) => {
    const board = boardRef.current
    const index = worldRef.current.magnets.length
    const offsetX = ((index % 5) - 2) * 46
    const offsetY = (Math.floor(index / 5) % 3) * 40 - 40
    spawn(
      size,
      Math.max(60, Math.min(board.width - 60, board.width / 2 + offsetX)),
      Math.max(60, Math.min(board.height - 60, board.height / 2 + offsetY)),
    )
  }

  const beginTraySpawn = (event: React.PointerEvent<HTMLButtonElement>, size: MagnetSize) => {
    event.preventDefault()
    soundRef.current.unlock()
    const startX = event.clientX
    const startY = event.clientY
    let moved = false
    showGhost({ size, x: startX, y: startY, active: false })

    const move = (moveEvent: PointerEvent) => {
      if (!moved && Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) > 7) {
        moved = true
      }
      showGhost({ size, x: moveEvent.clientX, y: moveEvent.clientY, active: moved })
    }

    const finish = (upEvent: PointerEvent) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', cancel)
      showGhost(null)
      const canvas = canvasRef.current
      const bounds = canvas?.getBoundingClientRect()
      if (!moved) {
        spawnAtCenter(size)
      } else if (bounds && isInside(bounds, upEvent.clientX, upEvent.clientY)) {
        spawn(size, upEvent.clientX - bounds.left, upEvent.clientY - bounds.top)
      }
    }

    const cancel = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', cancel)
      showGhost(null)
    }

    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', cancel)
  }

  const beginMagnetDrag = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const point = getCanvasPoint(event, canvas)
    const magnet = [...worldRef.current.magnets]
      .reverse()
      .find((candidate) => pointInMagnet(point, candidate))
    if (!magnet) {
      select(null)
      return
    }
    canvas.setPointerCapture(event.pointerId)
    worldRef.current.breakConnections(magnet.id)
    magnet.dragging = true
    magnet.vx = 0
    magnet.vy = 0
    dragRef.current = {
      magnet,
      offsetX: point.x - magnet.x,
      offsetY: point.y - magnet.y,
      lastX: point.x,
      lastY: point.y,
      lastTime: performance.now(),
    }
    select(magnet.id)
  }

  const moveMagnet = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current
    const canvas = canvasRef.current
    if (!drag || !canvas) return
    const point = getCanvasPoint(event, canvas)
    const now = performance.now()
    const elapsed = Math.max(8, now - drag.lastTime) / 1000
    drag.magnet.vx = (point.x - drag.lastX) / elapsed
    drag.magnet.vy = (point.y - drag.lastY) / elapsed
    drag.magnet.x = point.x - drag.offsetX
    drag.magnet.y = point.y - drag.offsetY
    drag.lastX = point.x
    drag.lastY = point.y
    drag.lastTime = now
    const trash = document.getElementById('trash-zone')?.getBoundingClientRect()
    setTrashHot(isInside(trash, event.clientX, event.clientY))
  }

  const endMagnetDrag = () => {
    const drag = dragRef.current
    if (!drag) return
    drag.magnet.dragging = false
    if (trashHot) {
      worldRef.current.remove(drag.magnet.id)
      select(null)
      notify('Magnet recycled')
    }
    dragRef.current = null
    setTrashHot(false)
  }

  const withSelected = (change: (magnet: Magnet) => void) => {
    const magnet = worldRef.current.magnets.find((item) => item.id === selectedIdRef.current)
    if (!magnet) return
    worldRef.current.breakConnections(magnet.id)
    magnet.angularVelocity = 0
    change(magnet)
  }

  const flipSelected = () => withSelected((magnet) => {
    magnet.angle += Math.PI
  })

  const rotateSelected = () => withSelected((magnet) => {
    magnet.angle += Math.PI / 4
  })

  const deleteSelected = () => {
    if (!selectedIdRef.current) return
    worldRef.current.remove(selectedIdRef.current)
    select(null)
  }

  const flipUnderPointer = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const point = getCanvasPoint(event, canvas)
    const magnet = [...worldRef.current.magnets]
      .reverse()
      .find((candidate) => pointInMagnet(point, candidate))
    if (!magnet) return
    worldRef.current.breakConnections(magnet.id)
    magnet.angle += Math.PI
    magnet.angularVelocity = 0
    soundRef.current.clack(150, SIZE_CONFIG[magnet.size].mass)
  }

  const clearBoard = () => {
    worldRef.current.clear()
    select(null)
    localStorage.removeItem(STORAGE_KEY)
    notify('Fresh board!')
  }

  const exportImage = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const link = document.createElement('a')
    link.download = 'my-magnet-playground.png'
    link.href = canvas.toDataURL('image/png')
    link.click()
    notify('Picture saved')
  }

  const share = async () => {
    const payload = JSON.stringify({
      magnets: worldRef.current.snapshot(boardRef.current),
      settings: settingsRef.current,
    })
    const url = new URL(window.location.href)
    url.search = ''
    url.searchParams.set('layout', btoa(unescape(encodeURIComponent(payload))))
    try {
      if (navigator.share) {
        await navigator.share({ title: 'My Magnet Playground', url: url.toString() })
      } else {
        await navigator.clipboard.writeText(url.toString())
        notify('Share link copied')
      }
    } catch {
      // The user can dismiss the native share sheet.
    }
  }

  return (
    <main className={`app theme-${settings.theme}`}>
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark"><MagnetIcon size={22} strokeWidth={3} /></span>
          <div><strong>Magnet</strong><span>Playground</span></div>
        </div>
        <div className="top-actions">
          <span className="counter"><Sparkles size={16} /> <b>{connectionCount}</b><span>snaps</span></span>
          <button className="icon-button" onClick={share} aria-label="Share board"><Share2 /></button>
          <button className="icon-button" onClick={exportImage} aria-label="Save picture"><Camera /></button>
          <button className="reset-button" onClick={clearBoard}><RotateCcw size={18} /> <span>Reset</span></button>
          <button className="icon-button" onClick={() => setShowHelp(true)} aria-label="How to play"><CircleHelp /></button>
        </div>
      </header>

      <section className="play-area" aria-label="Magnetic playground">
        <canvas
          ref={canvasRef}
          onPointerDown={beginMagnetDrag}
          onPointerMove={moveMagnet}
          onPointerUp={endMagnetDrag}
          onPointerCancel={endMagnetDrag}
          onDoubleClick={flipSelected}
          onAuxClick={flipUnderPointer}
        />
        {selectedId && (
          <div className="selection-tools" aria-label="Selected magnet tools">
            <button onClick={flipSelected}><FlipHorizontal2 size={18} /> Flip</button>
            <button onClick={rotateSelected}><RotateCcw size={18} /> Turn</button>
            <button className="delete" onClick={deleteSelected}><Trash2 size={18} /> Delete</button>
          </div>
        )}
      </section>

      <footer className="dock">
        <div className="magnet-palette">
          <span className="dock-label">MAGNETS</span>
          {SIZES.map((size) => (
            <button
              className={`magnet-choice size-${size.toLowerCase()} ${trayGhost?.size === size ? 'dragging' : ''}`}
              key={size}
              onPointerDown={(event) => beginTraySpawn(event, size)}
              aria-label={`Add ${SIZE_CONFIG[size].label} magnet`}
              title={`Tap to drop a ${SIZE_CONFIG[size].label.toLowerCase()} magnet, or drag it onto the board`}
            >
              <i><span>S</span><span>N</span></i>
              <b>{size}</b>
            </button>
          ))}
        </div>
        <div className="dock-divider" />
        <div className="tool-palette">
          <button className={settings.field ? 'active' : ''} onClick={() => updateSettings({ field: !settings.field })}>
            {settings.field ? <Eye size={21} /> : <EyeOff size={21} />}<span>Field</span>
          </button>
          <button className={settings.filings ? 'active' : ''} onClick={() => updateSettings({ filings: !settings.filings })}>
            <Grid3X3 size={21} /><span>Filings</span>
          </button>
          <button className={showSettings ? 'active' : ''} onClick={() => setShowSettings(!showSettings)}>
            <Weight size={21} /><span>Power</span>
          </button>
          <button
            id="trash-zone"
            className={`trash ${trashHot ? 'hot' : ''}`}
            onClick={deleteSelected}
            aria-label="Delete selected magnet"
          >
            <Trash2 size={22} /><span>Trash</span>
          </button>
        </div>
      </footer>

      {trayGhost && (
        <div
          className={`tray-ghost size-${trayGhost.size.toLowerCase()} ${trayGhost.active ? 'lifted' : ''}`}
          style={{ left: trayGhost.x, top: trayGhost.y }}
        >
          <span>S</span><span>N</span>
        </div>
      )}

      {showSettings && (
        <aside className="settings-card">
          <div className="panel-heading">
            <div><small>MAGNET LAB</small><h2>Play settings</h2></div>
            <button onClick={() => setShowSettings(false)} aria-label="Close settings"><X /></button>
          </div>
          <label className="range-row">
            <span><MagnetIcon size={18} /> Magnet power <b>{Math.round(settings.power * 100)}%</b></span>
            <input
              type="range"
              min="0.2"
              max="1.2"
              step="0.05"
              value={settings.power}
              onChange={(event) => updateSettings({ power: Number(event.target.value) })}
            />
          </label>
          <button className={`setting-toggle ${settings.gravity ? 'on' : ''}`} onClick={() => updateSettings({ gravity: !settings.gravity })}>
            <span><Weight size={19} /> Gravity</span><i />
          </button>
          <button className={`setting-toggle ${settings.sound ? 'on' : ''}`} onClick={() => updateSettings({ sound: !settings.sound })}>
            <span>{settings.sound ? <Volume2 size={19} /> : <VolumeX size={19} />} Sounds & haptics</span><i />
          </button>
          <div className="theme-picker">
            <span>Board theme</span>
            <div>{themes.map((theme) => (
              <button key={theme.id} className={settings.theme === theme.id ? 'selected' : ''} onClick={() => updateSettings({ theme: theme.id })}>
                <i>{theme.emoji}</i><span>{theme.label}</span>
              </button>
            ))}</div>
          </div>
        </aside>
      )}

      {showHelp && (
        <div className="modal-backdrop" onClick={() => setShowHelp(false)}>
          <section className="help-card" onClick={(event) => event.stopPropagation()}>
            <button className="modal-close" onClick={() => setShowHelp(false)} aria-label="Close"><X /></button>
            <span className="help-magnet"><MagnetIcon size={34} /></span>
            <h1>Make magnetic magic!</h1>
            <p>Tap a magnet in the tray to drop it on the board. Opposite colours snap together with a clack; matching colours push away.</p>
            <div className="help-steps">
              <div><b>1</b><span>Tap a size</span></div><ChevronDown />
              <div><b>2</b><span>Drag &amp; fling</span></div><ChevronDown />
              <div><b>3</b><span>Double-click to flip</span></div>
            </div>
            <button className="primary-button" onClick={() => setShowHelp(false)}>Let’s play!</button>
          </section>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </main>
  )
}

function paintHalf(
  context: CanvasRenderingContext2D,
  x: number,
  width: number,
  height: number,
  top: string,
  mid: string,
  deep: string,
) {
  const gradient = context.createLinearGradient(0, -height / 2, 0, height / 2)
  gradient.addColorStop(0, top)
  gradient.addColorStop(0.34, mid)
  gradient.addColorStop(0.72, mid)
  gradient.addColorStop(1, deep)
  context.fillStyle = gradient
  context.fillRect(x, -height / 2, width, height)
}

function drawMagnet(context: CanvasRenderingContext2D, magnet: Magnet, selected: boolean) {
  const config = SIZE_CONFIG[magnet.size]
  const length = config.length
  const width = config.width
  const half = length / 2
  const radius = width * 0.13
  const cap = Math.max(4, length * 0.065)

  context.save()
  context.translate(magnet.x, magnet.y)
  context.rotate(magnet.angle)

  const aura = Math.min(0.13, 0.04 + config.strength * 0.011)
  for (const [tip, tint] of [[-half, '38,116,196'], [half, '208,50,58']] as const) {
    const glow = context.createRadialGradient(tip, 0, width * 0.1, tip, 0, width * 1.25)
    glow.addColorStop(0, `rgba(${tint},${aura})`)
    glow.addColorStop(1, `rgba(${tint},0)`)
    context.fillStyle = glow
    context.fillRect(tip - width * 1.6, -width * 1.6, width * 3.2, width * 3.2)
  }

  const lift = magnet.dragging ? 13 : 5
  context.save()
  context.shadowColor = 'rgba(9,25,40,.38)'
  context.shadowBlur = lift * 2.4
  context.shadowOffsetY = lift
  context.fillStyle = '#243040'
  roundedRect(context, -half, -width / 2, length, width, radius)
  context.fill()
  context.restore()

  context.save()
  roundedRect(context, -half, -width / 2, length, width, radius)
  context.clip()

  paintHalf(context, -half, half, width, '#7cb8f2', '#1f6fc4', '#0c3a68')
  paintHalf(context, 0, half, width, '#ff9a8f', '#d8353c', '#7c1418')

  const steel = context.createLinearGradient(0, -width / 2, 0, width / 2)
  steel.addColorStop(0, '#fbfdff')
  steel.addColorStop(0.22, '#d3dae2')
  steel.addColorStop(0.5, '#9aa6b4')
  steel.addColorStop(0.78, '#6f7b89')
  steel.addColorStop(1, '#aab4c0')
  context.fillStyle = steel
  context.fillRect(-half, -width / 2, cap, width)
  context.fillRect(half - cap, -width / 2, cap, width)

  context.strokeStyle = 'rgba(255,255,255,.3)'
  context.lineWidth = 0.6
  for (let y = -width / 2 + 2; y < width / 2; y += 3.5) {
    context.beginPath()
    context.moveTo(-half, y)
    context.lineTo(-half + cap, y + 1)
    context.moveTo(half - cap, y)
    context.lineTo(half, y + 1)
    context.stroke()
  }

  context.fillStyle = 'rgba(9,18,28,.45)'
  context.fillRect(-half + cap - 0.8, -width / 2, 0.8, width)
  context.fillRect(half - cap, -width / 2, 0.8, width)

  const gloss = context.createLinearGradient(0, -width / 2, 0, width * 0.12)
  gloss.addColorStop(0, 'rgba(255,255,255,.42)')
  gloss.addColorStop(0.55, 'rgba(255,255,255,.1)')
  gloss.addColorStop(1, 'rgba(255,255,255,0)')
  context.fillStyle = gloss
  context.fillRect(-half, -width / 2, length, width * 0.62)

  context.fillStyle = 'rgba(255,255,255,.5)'
  context.fillRect(-half + cap, -width * 0.34, length - cap * 2, width * 0.055)

  const floor = context.createLinearGradient(0, width * 0.05, 0, width / 2)
  floor.addColorStop(0, 'rgba(5,14,24,0)')
  floor.addColorStop(1, 'rgba(5,14,24,.38)')
  context.fillStyle = floor
  context.fillRect(-half, 0, length, width / 2)

  const ends = context.createLinearGradient(-half, 0, half, 0)
  ends.addColorStop(0, 'rgba(5,14,24,.3)')
  ends.addColorStop(0.12, 'rgba(5,14,24,0)')
  ends.addColorStop(0.88, 'rgba(5,14,24,0)')
  ends.addColorStop(1, 'rgba(5,14,24,.3)')
  context.fillStyle = ends
  context.fillRect(-half, -width / 2, length, width)

  context.fillStyle = 'rgba(10,20,30,.45)'
  context.fillRect(-1.1, -width / 2, 2.2, width)
  context.fillStyle = 'rgba(255,255,255,.22)'
  context.fillRect(1.1, -width / 2, 1, width)

  context.fillStyle = 'rgba(255,255,255,.94)'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.font = `900 ${Math.max(12, width * 0.46)}px Nunito, system-ui`
  context.shadowColor = 'rgba(0,0,0,.42)'
  context.shadowBlur = 3
  context.shadowOffsetY = 1
  const flipped = Math.cos(magnet.angle) < 0
  context.save()
  if (flipped) context.rotate(Math.PI)
  context.fillText('S', flipped ? half / 2 : -half / 2, 0)
  context.fillText('N', flipped ? -half / 2 : half / 2, 0)
  context.restore()
  context.restore()

  context.strokeStyle = 'rgba(255,255,255,.4)'
  context.lineWidth = 1.3
  roundedRect(context, -half + 0.7, -width / 2 + 0.7, length - 1.4, width - 1.4, radius)
  context.stroke()
  context.strokeStyle = 'rgba(10,22,34,.5)'
  context.lineWidth = 1
  roundedRect(context, -half, -width / 2, length, width, radius)
  context.stroke()

  if (selected) {
    context.strokeStyle = '#ffc73d'
    context.lineWidth = 2.5
    context.setLineDash([6, 5])
    roundedRect(context, -half - 6, -width / 2 - 6, length + 12, width + 12, radius + 5)
    context.stroke()
    context.setLineDash([])
  }
  context.restore()
}

function drawInteractionHints(context: CanvasRenderingContext2D, magnets: Magnet[]) {
  let shown = 0
  for (let i = 0; i < magnets.length && shown < 5; i += 1) {
    for (let j = i + 1; j < magnets.length && shown < 5; j += 1) {
      let closest: { a: Vec2; b: Vec2; same: boolean; distance: number } | null = null
      for (const poleA of ['N', 'S'] as Pole[]) {
        for (const poleB of ['N', 'S'] as Pole[]) {
          const a = getPole(magnets[i], poleA)
          const b = getPole(magnets[j], poleB)
          const distance = Math.hypot(b.x - a.x, b.y - a.y)
          if (!closest || distance < closest.distance) closest = { a, b, same: poleA === poleB, distance }
        }
      }
      if (closest && closest.distance < 90) {
        context.save()
        context.strokeStyle = closest.same ? 'rgba(255,86,92,.42)' : 'rgba(38,190,132,.48)'
        context.lineWidth = 2
        context.setLineDash(closest.same ? [3, 7] : [8, 5])
        context.beginPath()
        context.moveTo(closest.a.x, closest.a.y)
        context.lineTo(closest.b.x, closest.b.y)
        context.stroke()
        context.restore()
        shown += 1
      }
    }
  }
}

function drawField(
  context: CanvasRenderingContext2D,
  magnets: Magnet[],
  board: BoardSize,
  power: number,
  color: string,
  dense: boolean,
) {
  const spacing = dense ? 22 : 48
  context.save()
  context.strokeStyle = color
  context.lineWidth = dense ? 1.2 : 1.4
  for (let y = spacing / 2; y < board.height; y += spacing) {
    for (let x = spacing / 2; x < board.width; x += spacing) {
      if (magnets.some((magnet) => pointInMagnet({ x, y }, magnet, 2))) continue
      const field = magneticFieldAt({ x, y }, magnets, power)
      const magnitude = Math.hypot(field.x, field.y)
      if (magnitude < 0.0000008) continue
      const angle = Math.atan2(field.y, field.x)
      const length = dense ? 8 : 13
      context.globalAlpha = Math.min(0.88, magnitude * 12000 + 0.18)
      context.beginPath()
      context.moveTo(x - Math.cos(angle) * length / 2, y - Math.sin(angle) * length / 2)
      context.lineTo(x + Math.cos(angle) * length / 2, y + Math.sin(angle) * length / 2)
      context.stroke()
      if (!dense) {
        context.beginPath()
        context.moveTo(x + Math.cos(angle) * length / 2, y + Math.sin(angle) * length / 2)
        context.lineTo(x + Math.cos(angle + 2.55) * 4, y + Math.sin(angle + 2.55) * 4)
        context.stroke()
      }
    }
  }
  context.restore()
}

export default App
