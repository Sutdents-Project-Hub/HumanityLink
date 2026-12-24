import { geoGraticule10, geoOrthographic, geoPath, geoDistance, type GeoProjection } from 'd3-geo'
import { feature } from 'topojson-client'
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Feature, FeatureCollection, Geometry } from 'geojson'
import type { GeometryCollection, Topology } from 'topojson-specification'
import type { Arc } from '../../app/view'
import { useI18n } from '../../i18n'
import { locate } from '../geo/places'

export interface Spot { country: string; city: string }
export interface GlobePin { id: string; place: Spot; kind: 'need' | 'done' | 'own'; label: string }
/** Offers of help in one country, drawn at the country's reference city. */
export interface GlobeDot { country: string; count: number }

/** Needs in the same town would cover each other, so they stand side by side. */
function sideBySide(pins: readonly GlobePin[]): Map<string, number> {
  const groups = new Map<string, string[]>()
  for (const pin of pins) { const { lat, lon } = locate(pin.place); const key = `${lat},${lon}`; groups.set(key, [...(groups.get(key) ?? []), pin.id]) }
  return new Map([...groups.values()].flatMap(ids => ids.map((id, index) => [id, (index - (ids.length - 1) / 2) * 20] as const)))
}

/** ISO 3166-1 numeric codes, which is how the boundary file names countries. */
const numeric: Record<string, string> = {
  MWI: '454', TWN: '158', PHL: '608', AUS: '036', BRA: '076', CAN: '124', CHL: '152', COL: '170', DEU: '276', ESP: '724', FRA: '250',
  GBR: '826', GHA: '288', IND: '356', JPN: '392', KEN: '404', KOR: '410', MEX: '484', NLD: '528', NZL: '554', SGP: '702', USA: '840', ZAF: '710',
}

type Countries = FeatureCollection<Geometry, { name: string }>
interface Topo { land: Feature<Geometry>; countries: Countries }
let loading: Promise<Topo> | undefined
function loadWorld(): Promise<Topo> {
  loading ??= fetch('/data/countries-110m.json').then(response => {
    if (!response.ok) throw new Error('Boundary file missing')
    return response.json() as Promise<Topology<{ countries: GeometryCollection<{ name: string }>; land: GeometryCollection }>>
  }).then(topology => ({
    land: feature(topology, topology.objects.land) as unknown as Feature<Geometry>,
    countries: feature(topology, topology.objects.countries) as unknown as Countries,
  })).catch(error => { loading = undefined; throw error })
  return loading
}

const SIZE = 520
const RADIUS = 246
const graticule = geoGraticule10()
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export interface GlobeProps {
  pins?: GlobePin[]
  dots?: GlobeDot[]
  arcs?: Arc[]
  /** Place to turn towards. Changing it turns the globe. */
  focus?: Spot
  label: string
  className?: string
  onPin?: (id: string) => void
  spin?: boolean
  /** A second rotation target, for arcs that span the picture. */
  rotateKey?: string
}

/** A d3-geo orthographic globe drawn as SVG. Paths are updated directly on every frame, so React does not re-render while it turns. */
export function Globe({ pins = [], dots = [], arcs = [], focus, label, className, onPin, spin = true, rotateKey }: GlobeProps) {
  const { t } = useI18n()
  const [topo, setTopo] = useState<Topo | undefined>()
  const [failed, setFailed] = useState(false)
  const [turning, setTurning] = useState(spin && typeof window !== 'undefined' && !reducedMotion())
  const rotation = useRef<[number, number]>([-20, -18])
  const frame = useRef(0)
  const dragging = useRef<{ x: number; y: number; id: number; far: boolean } | undefined>(undefined)
  const projection = useRef<GeoProjection>(geoOrthographic().scale(RADIUS).translate([SIZE / 2, SIZE / 2]).clipAngle(90).precision(0.7))
  const nodes = useRef({ land: null as SVGPathElement | null, engaged: null as SVGPathElement | null, grid: null as SVGPathElement | null,
    pins: new Map<string, SVGGElement>(), dots: new Map<string, SVGGElement>(), arcs: new Map<string, SVGPathElement>() })
  const turningRef = useRef(turning)
  turningRef.current = turning

  useEffect(() => { void loadWorld().then(setTopo, () => setFailed(true)) }, [])

  const engaged = useMemo(() => {
    if (!topo) return undefined
    const ids = new Set([...pins.map(pin => numeric[pin.place.country]), ...dots.map(dot => numeric[dot.country])].filter(Boolean))
    return { type: 'FeatureCollection' as const, features: topo.countries.features.filter(item => ids.has(String(item.id).padStart(3, '0'))) }
  }, [topo, pins, dots])

  const draw = useCallback(() => {
    const view = projection.current
    view.rotate([rotation.current[0], rotation.current[1]])
    const path = geoPath(view)
    const n = nodes.current
    if (n.land && topo) n.land.setAttribute('d', path(topo.land) ?? '')
    if (n.engaged && engaged) n.engaged.setAttribute('d', path(engaged) ?? '')
    if (n.grid) n.grid.setAttribute('d', path(graticule) ?? '')
    const center: [number, number] = [-rotation.current[0], -rotation.current[1]]
    const put = (element: SVGGElement | undefined, spot: Spot, shift = 0) => {
      if (!element) return
      const { lat, lon } = locate(spot)
      const visible = geoDistance(center, [lon, lat]) < Math.PI / 2 - 0.05
      const point = view([lon, lat])
      if (!visible || !point) { element.setAttribute('visibility', 'hidden'); return }
      element.setAttribute('visibility', 'visible')
      element.setAttribute('transform', `translate(${(point[0] + shift).toFixed(1)} ${point[1].toFixed(1)})`)
    }
    const shifts = sideBySide(pins)
    for (const pin of pins) put(n.pins.get(pin.id), pin.place, shifts.get(pin.id))
    for (const dot of dots) put(n.dots.get(dot.country), { country: dot.country, city: '' })
    for (const arc of arcs) n.arcs.get(arc.id)?.setAttribute('d', path({ type: 'LineString', coordinates: [arc.from, arc.to] }) ?? '')
  }, [topo, engaged, pins, dots, arcs])

  const drawRef = useRef(draw)
  drawRef.current = draw
  useEffect(() => { drawRef.current() })

  // Turning, one frame at a time. It stops when the person touches the globe or reduced motion is on.
  useEffect(() => {
    if (!turning) return
    let last = performance.now()
    const tick = (time: number) => {
      const delta = Math.min(0.05, (time - last) / 1000)
      last = time
      if (!dragging.current && turningRef.current) { rotation.current = [rotation.current[0] - delta * 7, rotation.current[1]]; drawRef.current() }
      frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame.current)
  }, [turning])

  // Turn towards the focus country, easing over 700 ms. With reduced motion it jumps.
  const aim = focus && locate(focus)
  const [aimLat, aimLon] = [aim?.lat, aim?.lon]
  useEffect(() => {
    if (aimLat === undefined || aimLon === undefined) return
    const target: [number, number] = [-aimLon, Math.max(-55, Math.min(55, -aimLat * 0.8))]
    if (reducedMotion()) { rotation.current = target; drawRef.current(); return }
    const from = rotation.current
    let delta = target[0] - from[0]
    delta = ((delta + 540) % 360) - 180
    const began = performance.now()
    let handle = 0
    const step = (time: number) => {
      const progress = Math.min(1, (time - began) / 700)
      const eased = 1 - (1 - progress) ** 3
      rotation.current = [from[0] + delta * eased, from[1] + (target[1] - from[1]) * eased]
      drawRef.current()
      if (progress < 1) handle = requestAnimationFrame(step)
    }
    handle = requestAnimationFrame(step)
    return () => cancelAnimationFrame(handle)
  }, [aimLat, aimLon, rotateKey])

  const nudge = (degrees: number) => { rotation.current = [rotation.current[0] + degrees, rotation.current[1]]; setTurning(false); drawRef.current() }

  const down = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    dragging.current = { x: event.clientX, y: event.clientY, id: event.pointerId, far: false }
    setTurning(false)
  }
  const move = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragging.current
    if (!drag || drag.id !== event.pointerId) return
    if (event.buttons === 0) { dragging.current = undefined; return }
    // Taking the pointer at once would swallow the click on a pin, so a press only becomes a drag after a few pixels.
    if (!drag.far) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) <= 4) return
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    const scale = SIZE / event.currentTarget.getBoundingClientRect().width * 0.32
    rotation.current = [rotation.current[0] + (event.clientX - drag.x) * scale, Math.max(-70, Math.min(70, rotation.current[1] - (event.clientY - drag.y) * scale))]
    dragging.current = { x: event.clientX, y: event.clientY, id: drag.id, far: true }
    drawRef.current()
  }
  const up = (event: React.PointerEvent<HTMLDivElement>) => {
    if (dragging.current?.id === event.pointerId) dragging.current = undefined
  }

  return (
    <div className={`globe ${className ?? ''}`}>
      <div className="globe-stage" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onFocus={() => setTurning(false)}>
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={label}>
          <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="#CFE3FA" />
          <path ref={element => { nodes.current.grid = element }} fill="none" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="1" />
          <path ref={element => { nodes.current.land = element }} fill="#FFFDF7" stroke="#B6C7E0" strokeWidth="0.8" strokeLinejoin="round" className="globe-land" data-ready={topo ? 'true' : 'false'} />
          <path ref={element => { nodes.current.engaged = element }} fill="#DCE9FB" stroke="#7FA2DF" strokeWidth="1" strokeLinejoin="round" />
          <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="none" stroke="#17233C" strokeOpacity="0.18" strokeWidth="2" />
          {dots.map(dot => (
            <g key={dot.country} ref={element => { if (element) nodes.current.dots.set(dot.country, element); else nodes.current.dots.delete(dot.country) }}>
              <circle r={4 + Math.min(4, Math.sqrt(dot.count))} fill="#2A5FC4" stroke="#FFFFFF" strokeWidth="2" />
            </g>
          ))}
          {arcs.map(arc => (
            <path key={arc.id} ref={element => { if (element) nodes.current.arcs.set(arc.id, element); else nodes.current.arcs.delete(arc.id) }}
              className="globe-arc" pathLength={1} fill="none" strokeWidth="3.5" strokeLinecap="round"
              stroke="#2A5FC4" strokeDasharray={arc.state === 'filled' ? undefined : '0.04 0.03'} />
          ))}
          {pins.map(pin => (
            <g key={pin.id} ref={element => { if (element) nodes.current.pins.set(pin.id, element); else nodes.current.pins.delete(pin.id) }}
              className="globe-pin" data-pin={pin.id} onClick={onPin ? () => onPin(pin.id) : undefined} style={{ cursor: onPin ? 'pointer' : undefined }}>
              <circle cy="-18" r="24" fill="transparent" />
              <path d="M0 0C-9 -12 -11 -19 -11 -24a11 11 0 1 1 22 0C11 -19 9 -12 0 0Z" transform="translate(0 -1)" fill={pin.kind === 'done' ? '#2E7D5B' : '#D9472B'} stroke={pin.kind === 'own' ? '#17233C' : '#FFFFFF'} strokeWidth="2.5" strokeLinejoin="round" />
              <circle cy="-25" r="4.2" fill="#FFFFFF" />
            </g>
          ))}
        </svg>
        {failed && <p className="globe-fail" role="status">{t('common.retry')}</p>}
      </div>
      {spin !== undefined && (
        <div className="globe-controls">
          <button type="button" className="icon-btn" onClick={() => nudge(-18)} aria-label={t('world.rotate.left')}><ChevronLeft aria-hidden="true" /></button>
          <button type="button" className="icon-btn" onClick={() => setTurning(value => !value)} aria-pressed={!turning}
            aria-label={turning ? t('world.rotate.pause') : t('world.rotate.play')}>
            {turning ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
          </button>
          <button type="button" className="icon-btn" onClick={() => nudge(18)} aria-label={t('world.rotate.right')}><ChevronRight aria-hidden="true" /></button>
        </div>
      )}
    </div>
  )
}
