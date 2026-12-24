import { useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { z } from 'zod'
import { featuredIds, fictionalNotice, fictionalWorld } from './data/fictional'
import {
  addOffer, applyReply, capabilities, confirmedOffer, countryCodes, createReply, DAY, formFields, issueInvitation,
  places, readInvitation, readOffer, reportPartner, runSchema, type OfferForm, type Place, type Run, type World,
} from './engine'
import './style.css'

const storageKey = 'humanitylink.run.v1'
const keyName = 'humanitylink.coordinator.v1'
const dateTime = (at: number, zone: string) => new Intl.DateTimeFormat('en', {
  timeZone: zone, dateStyle: 'medium', timeStyle: 'short',
}).format(at)
const present = (value: string) => value.replaceAll('-', ' ')
const message = (error: unknown) => error instanceof z.ZodError ? error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`).join('. ') :
  error instanceof Error ? error.message : 'The operation failed.'
const planningReply = z.union([z.object({ run: runSchema, elapsedMs: z.number().nonnegative() }), z.object({ error: z.string() })])
const benchSummary = z.object({ summary: z.record(z.string(), z.object({ fullyMet: z.object({ mean: z.number(), worlds: z.number() }) })) })
const resultFiles = import.meta.glob('../bench/results/summary.json', { eager: true, import: 'default' })
const results = benchSummary.safeParse(resultFiles['../bench/results/summary.json']).data

function readSaved() {
  try {
    const value = localStorage.getItem(storageKey)
    return value ? runSchema.parse(JSON.parse(value)) : undefined
  } catch { return undefined }
}

function coordinatorKey() {
  const existing = localStorage.getItem(keyName)
  if (existing && /^[a-f0-9]{64}$/.test(existing)) return existing
  const secret = [...crypto.getRandomValues(new Uint8Array(32))].map(byte => byte.toString(16).padStart(2, '0')).join('')
  localStorage.setItem(keyName, secret)
  return secret
}

function planInWorker(world: World) {
  return new Promise<{ run: Run; elapsedMs: number }>((resolve, reject) => {
    const worker = new Worker(new URL('./engine/worker.ts', import.meta.url), { type: 'module' })
    worker.addEventListener('message', (event: MessageEvent<unknown>) => {
      worker.terminate()
      const result = planningReply.safeParse(event.data)
      if (!result.success) reject(new Error('Invalid planner response'))
      else if ('error' in result.data) reject(new Error(result.data.error))
      else resolve(result.data)
    }, { once: true })
    worker.addEventListener('error', event => {
      worker.terminate()
      reject(new Error(event.message))
    }, { once: true })
    worker.postMessage(world)
  })
}

function freshWorld(): World {
  const at = Math.floor(Date.now() / 60_000) * 60_000
  const offset = at - fictionalWorld.at
  return {
    ...fictionalWorld, at, needs: fictionalWorld.needs.map(need => ({
      ...need, slots: need.slots.map(slot => ({ ...slot, by: slot.by + offset })),
    })),
  }
}

function exportRun(run: Run) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(run, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'humanitylink-run.json'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function PartnerView() {
  const [reply, setReply] = useState('')
  const [error, setError] = useState('')
  let invitation
  try { invitation = readInvitation(location.hash, Date.now()) } catch (problem) {
    return <main className="mx-auto max-w-2xl p-5"><h1>Partner invitation</h1><p role="alert">{message(problem)}</p><a href="/">Return to planner</a></main>
  }
  return <main className="mx-auto max-w-2xl space-y-4 p-5">
    <h1>Partner invitation</h1>
    <p>{fictionalNotice}</p>
    <h2>{invitation.partner}</h2>
    <ul className="list-disc pl-6">
      {invitation.assignments.map(piece => <li key={`${piece.slotId}:${piece.offerId}`}>
        {piece.quantity} × {present(piece.capability)} in {piece.city}, {piece.country}. Ready {dateTime(piece.arrives, 'UTC')} UTC.
        {piece.session === undefined ? null : ` Session: ${dateTime(piece.session, 'UTC')} UTC.`}
      </li>)}
    </ul>
    <p>Reply by {dateTime(invitation.expires, 'UTC')} UTC.</p>
    <div className="flex flex-wrap gap-2">{(['accept', 'decline'] as const).map(decision =>
      <button key={decision} type="button" onClick={() => {
        try { setReply(createReply(location.hash, decision, Date.now())); setError('') } catch (problem) { setError(message(problem)) }
      }}>{decision === 'accept' ? 'We can do this' : 'Not this time'}</button>)}</div>
    {error && <p role="alert">{error}</p>}
    {reply && <label>Reply code to give the coordinator<textarea value={reply} readOnly rows={3} /></label>}
  </main>
}

const fieldNames = { capability: 'What you can offer', quantity: 'Quantity', country: 'Country and site', readyInDays: 'Days until ready' }
function GiveForm({ site, onAdd }: { site: Place; onAdd: (form: OfferForm, details: Record<string, unknown>) => Promise<void> }) {
  const [description, setDescription] = useState('')
  const [form, setForm] = useState<OfferForm>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!form) return
    const fields = new FormData(event.currentTarget)
    const string = (name: string) => String(fields.get(name) ?? '')
    const number = (name: string) => string(name) === '' ? undefined : Number(string(name))
    setBusy(true)
    void onAdd(form, {
      site: fields.has('atSite') ? site : undefined, reach: fields.getAll('reach'), vetted: fields.has('vetted'),
      org: string('org'), languages: string('languages').split(/[,\s]+/).filter(Boolean), plug: string('plug') || undefined,
      minVoltage: number('minVoltage'), maxVoltage: number('maxVoltage'), adapterPlug: string('adapterPlug') || undefined,
      adapterSocket: string('adapterSocket') || undefined, sourceVoltage: number('sourceVoltage'), targetVoltage: number('targetVoltage'),
    }).then(() => { setForm(undefined); setDescription(''); setError('') }).catch(problem => setError(message(problem))).finally(() => setBusy(false))
  }

  return <section className="space-y-3 rounded-lg bg-white p-4" aria-labelledby="give-title">
    <h2 id="give-title">Read an offer</h2>
    <label>Offer in English or Chinese<textarea value={description} onChange={event => setDescription(event.target.value)}
      placeholder="We have 40 used laptops in Taipei, ready in two weeks." rows={3} maxLength={1500} /></label>
    <button type="button" onClick={() => {
      try { setForm(readOffer(description)); setError('') } catch (problem) { setError(message(problem)) }
    }}>Read offer</button>
    {error && <p role="alert">{error}</p>}
    {form && <form className="space-y-3" onSubmit={submit}>
      {formFields.map(field => <label key={field}>{fieldNames[field]} {form[field] === null && <small>Needs confirmation</small>}
        {field === 'capability' ? <select required value={form.capability ?? ''} onChange={event =>
          setForm({ ...form, capability: (event.target.value || null) as OfferForm['capability'] })}>
          <option value="">Choose a capability</option>{capabilities.map(value => <option key={value} value={value}>{present(value)}</option>)}
        </select> : field === 'country' ? <select required value={form.country ?? ''} onChange={event =>
          setForm({ ...form, country: (event.target.value || null) as OfferForm['country'] })}>
          <option value="">Choose a site</option>{countryCodes.map(code => <option key={code} value={code}>{places[code].city}, {code}</option>)}
        </select> : <input type="number" required min={field === 'quantity' ? 1 : 0} max={field === 'quantity' ? 1000 : 180}
          value={form[field] ?? ''} onChange={event => setForm({ ...form, [field]: event.target.value ? Number(event.target.value) : null })} />}
      </label>)}
      <label className="flex items-center gap-2">
        <input type="checkbox" name="atSite" disabled={form.country !== site.country} />
        At the selected need site: {site.city}
      </label>
      <label>Ships or serves in these countries
        <select name="reach" multiple size={4}>
          {countryCodes.map(code => <option key={code} value={code}>{code}</option>)}
        </select>
      </label>
      <label className="flex items-center gap-2">
        <input type="checkbox" name="vetted" /> Coordinator has completed vetting
      </label>
      <label>Fictional organization<input name="org" required maxLength={100} /></label>
      <label>Language codes, if applicable<input name="languages" placeholder="en, zh" /></label>
      {form.capability === 'laptop' && <div className="grid gap-2 sm:grid-cols-3">
        <label>Plug type<input name="plug" required maxLength={1} /></label>
        <label>Minimum input voltage<input name="minVoltage" type="number" required min={1} /></label>
        <label>Maximum input voltage<input name="maxVoltage" type="number" required min={1} /></label>
      </div>}
      {form.capability === 'plug-adapter' && <div className="grid gap-2 sm:grid-cols-2">
        <label>Equipment plug type<input name="adapterPlug" required maxLength={1} /></label>
        <label>Site socket type<input name="adapterSocket" required maxLength={1} /></label>
      </div>}
      {form.capability === 'voltage-converter' && <div className="grid gap-2 sm:grid-cols-2">
        <label>Source voltage<input name="sourceVoltage" type="number" required min={1} /></label>
        <label>Output voltage<input name="targetVoltage" type="number" required min={1} /></label>
      </div>}
      <button disabled={busy}>Confirm and add offer</button>
    </form>}
  </section>
}

function PlannerView() {
  const [run, setRun] = useState(readSaved)
  const [needId, setNeedId] = useState('school')
  const [elapsed, setElapsed] = useState<number>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState('')
  const [link, setLink] = useState('')
  const [reply, setReply] = useState('')
  const source = run?.world ?? fictionalWorld
  const need = source.needs.find(need => need.id === needId)!
  const plan = run?.plans.find(item => item.needId === needId)
  const partners = plan ? [...new Set(plan.pieces.map(piece => source.offers.find(offer => offer.id === piece.offerId)!.org))] : []

  function save(updated: Run, announcement: string) {
    localStorage.setItem(storageKey, JSON.stringify(updated))
    setRun(updated)
    setResult(announcement)
  }
  async function calculate(world: World) {
    setPending(true); setError(''); setLink('')
    try {
      const calculation = await planInWorker(world)
      setElapsed(calculation.elapsedMs)
      save(calculation.run, 'Planning finished.')
    } catch (problem) { setError(message(problem)); throw problem } finally { setPending(false) }
  }
  function action(fn: () => void) {
    setError('')
    try { fn() } catch (problem) { setError(message(problem)) }
  }

  return <main className="mx-auto max-w-4xl space-y-4 p-5">
    <h1>HumanityLink engine</h1>
    <p>{fictionalNotice}</p>
    <section className="space-y-3 rounded-lg bg-white p-4" aria-labelledby="plan-title">
      <h2 id="plan-title">Build a team</h2>
      <label htmlFor="need-picker">Need</label><select id="need-picker" value={needId} onChange={event => { setNeedId(event.target.value); setLink(''); setError('') }}>
        {source.needs.map(item => <option key={item.id} value={item.id}>{featuredIds.includes(item.id) ? `${item.id[0].toUpperCase()}${item.id.slice(1)} · ` : ''}{item.place.city}</option>)}
      </select>
      <p>{need.story}</p>
      <button type="button" disabled={pending || run?.plans.some(item => item.pieces.some(piece => piece.status !== 'proposed'))}
        onClick={() => { void calculate(run?.world ?? freshWorld()).catch(() => undefined) }}>{pending ? 'Planning…' : 'Plan with shared supply'}</button>
      {elapsed !== undefined && <p>Planning time for {source.needs.length} needs: {Math.round(elapsed)} ms</p>}
      {error && <p role="alert">{error}</p>}
      <p role="status">{result}</p>
    </section>
    {run && plan && <section className="space-y-3 rounded-lg bg-white p-4" aria-labelledby="pieces-title">
      <h2 id="pieces-title">{plan.complete ? 'Reviewed plan' : 'Plan needs attention'}</h2>
      {plan.searchExhausted === false && <p>Search limit reached. A better allocation may exist.</p>}
      <p>{plan.days} days · {plan.cost} simulated cost units</p>
      <ol className="list-decimal space-y-2 pl-6">
        {plan.slots.map(slot => <li key={slot.id}>
          <strong>{present(slot.capability)}</strong> · {slot.quantity} {slot.unit}
          {slot.origin === 'hidden' && <p>{slot.because} {slot.source?.startsWith('https:') && <a href={slot.source}>Source</a>}</p>}
          {plan.pieces.filter(piece => piece.slotId === slot.id).map(piece => <p key={piece.offerId}>
            {source.offers.find(offer => offer.id === piece.offerId)?.org}: {piece.quantity} · {piece.status}
          </p>)}
          {plan.missing.find(item => item.id === slot.id) && <p>Missing {plan.missing.find(item => item.id === slot.id)?.quantity}.</p>}
        </li>)}
      </ol>
      {plan.schedule.map(item => <p key={`${item.slotId}:${item.offerId}`}>Class: {item.site} at the site · {item.provider} for the teacher · {dateTime(item.at, need.place.zone)}</p>)}
      <h3>Partner actions</h3>
      {partners.map(partner => {
        const offers = new Set(source.offers.filter(offer => offer.org === partner).map(offer => offer.id))
        const pieces = plan.pieces.filter(piece => offers.has(piece.offerId))
        const proposed = pieces.some(piece => piece.status === 'proposed')
        const accepted = pieces.some(piece => piece.status === 'accepted')
        const report = (status: 'withdrawn' | 'delivered' | 'delivery-failed') =>
          action(() => save(reportPartner(run, needId, partner, status, Date.now()), `${partner} · ${present(status)}`))
        return <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 py-2" key={partner}>
          <span>{partner}</span>
          {proposed && plan.complete && <button type="button" onClick={() => action(() => {
            const at = Date.now()
            const issued = issueInvitation(run, needId, partner, at, at + DAY, coordinatorKey())
            setLink(new URL(`/partner${issued.fragment}`, location.href).href)
            save(issued.run, `Invitation prepared for ${partner}.`)
          })}>Create invitation</button>}
          {(proposed || accepted) && <button type="button" onClick={() => report('withdrawn')}>Partner withdrew</button>}
          {accepted && <><button type="button" onClick={() => report('delivered')}>Report delivery</button>
            <button type="button" onClick={() => report('delivery-failed')}>Report delivery failure</button></>}
        </div>
      })}
      {link && <p><a href={link} target="_blank" rel="noreferrer">Open partner invitation</a></p>}
      <label>Partner reply code<textarea value={reply} rows={2} onChange={event => setReply(event.target.value)} /></label>
      <button type="button" disabled={!reply.trim()} onClick={() => action(() => {
        save(applyReply(run, reply.trim(), Date.now(), coordinatorKey()), 'Partner reply applied.')
        setReply(''); setLink('')
      })}>Apply reply</button>
      <details><summary>Planning events</summary><ol className="list-decimal space-y-2 pl-6">
        {run.events.filter(event => event.taskId === needId).map(event => <li key={event.seq}>
          {event.agent} · {present(event.type)} · {event.message}
          {event.data.findings?.slice(1).map((finding, index) => <p key={index}>{finding.message}</p>)}
        </li>)}
      </ol></details>
      <button type="button" onClick={() => exportRun(run)}>Export run JSON</button>
    </section>}
    <GiveForm site={need.place} onAdd={async (form, details) => {
      const world = run?.world ?? freshWorld()
      const offer = confirmedOffer(form, { ...details, id: `submitted-${world.offers.length + 1}` })
      if (run && (Object.keys(run.excluded).length || run.plans.some(plan => !plan.complete || plan.pieces.some(piece => piece.status !== 'proposed')))) {
        save(addOffer(run, offer, Date.now()), 'Offer added. Existing commitments were retained.')
      } else {
        await calculate({ ...world, offers: [...world.offers, offer] })
      }
    }} />
    {results && <section className="space-y-2 rounded-lg bg-white p-4"><h2>Experiment</h2>
      <ul className="list-disc pl-6">{Object.entries(results.summary).map(([method, metrics]) =>
        <li key={method}>{method}: {metrics.fullyMet.mean.toFixed(2)} independently feasible needs per world ({metrics.fullyMet.worlds} simulated worlds)</li>)}</ul>
    </section>}
  </main>
}

createRoot(document.getElementById('root')!).render(location.pathname === '/partner' ? <PartnerView /> : <PlannerView />)
