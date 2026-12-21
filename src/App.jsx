import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)
import {
  Activity, AlertTriangle, Bell, Camera, ChartNoAxesCombined, CircleHelp,
  Clock3, Database, Download, HardDrive, LayoutDashboard, RefreshCw,
  Search, ShieldCheck, Trash2, Video, Wifi, WifiOff, X
} from 'lucide-react'

const API = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')
const bytes = n => {
  if (n == null) return '—'
  const units = ['B','KB','MB','GB','TB']; let v = Number(n), i = 0
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++ }
  return `${v.toFixed(i > 1 ? 1 : 0)} ${units[i]}`
}
const date = s => s ? new Date(s).toLocaleString() : '—'

export default function App() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [section, setSection] = useState('Overview')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [localApiError, setLocalApiError] = useState('')

  async function refresh() {
    try {
      const { data: rows, error: dbError } = await supabase
        .from('cctv_events')
        .select('*')
        .order('detected_at', { ascending: false })
        .limit(2000)
      if (dbError) throw dbError

      const cloudEvents = (rows || []).map(row => ({
        ...row,
        id: row.event_id,
        snapshot_url: null,
        clip_url: null
      }))

      setData(prev => ({
        ...prev,
        events: cloudEvents,
        stats: {
          total_events: cloudEvents.length,
          person_events: cloudEvents.filter(e => String(e.object_type || '').toLowerCase() === 'person').length,
          whatsapp_sent: cloudEvents.filter(e => String(e.whatsapp_status || '').toLowerCase() === 'sent').length
        },
        updated_at: new Date().toISOString()
      }))
      setError('')

      // Local-only information (recording list, live cameras and disk space)
      // is optional and does not block cloud event history.
      if (API) {
        try {
          const r = await fetch(`${API}/api/dashboard`, { cache: 'no-store' })
          if (!r.ok) throw new Error(`Local API returned ${r.status}`)
          const local = await r.json()
          setData(prev => ({ ...prev, recordings: local.recordings || [], storage: local.storage, cameras: local.cameras || [] }))
          setLocalApiError('')
        } catch (e) {
          setLocalApiError(e.message || 'Local CCTV API unavailable')
          setData(prev => ({ ...prev, recordings: [], storage: null, cameras: [] }))
        }
      } else {
        setLocalApiError('Local CCTV API URL is not configured')
        setData(prev => ({ ...prev, recordings: [], storage: null, cameras: [] }))
      }
    } catch (e) {
      setError(e.message || 'Could not load CCTV events from Supabase')
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    refresh()
    const t = setInterval(refresh, 10000)
    return () => clearInterval(t)
  }, [])

  const events = data?.events || []
  const recordings = data?.recordings || []
  const filtered = useMemo(() => events.filter(e =>
    `${e.camera} ${e.object_type} ${e.detected_at}`.toLowerCase().includes(query.toLowerCase())
  ), [events, query])
  const storage = data?.storage
  const usedPct = storage ? Math.min(100, Math.max(0, storage.used_bytes / storage.total_bytes * 100)) : 0
  const low = storage && storage.free_bytes < storage.threshold_bytes

  async function deleteAll() {
    setBusy(true); setNotice('')
    try {
      const { data: command, error } = await supabase.from('cctv_commands').insert({
        command_type: 'DELETE_COMPLETED_MEDIA', status: 'PENDING'
      }).select('id').single()
      if (error) throw error
      setNotice(`Deletion request queued (${command.id}). The Windows CCTV computer will process it when online.`)
      setConfirm(false)
    } catch (e) { setNotice(e.message || 'Could not queue deletion command.') }
    finally { setBusy(false) }
  }


  const nav = [
    ['Overview', LayoutDashboard], ['Events', Activity],
    ['Recordings', Video], ['Cameras', Camera]
  ]
  return <div className="shell">
    <aside className="sidebar">
      <div className="brand"><div className="brandmark"><Camera size={20}/></div><div><b>WATCHTOWER</b><small>CCTV CONTROL ROOM</small></div></div>
      <div className="navlabel">MONITORING</div>
      {nav.map(([name, Icon]) => <button key={name} className={`navitem ${section===name?'active':''}`} onClick={()=>setSection(name)}><Icon size={17}/>{name}</button>)}
      <div className="sidebottom"><div className="secure"><ShieldCheck size={17}/><span><b>Local-first storage</b><small>Media stays on CCTV PC</small></span></div><small className="version">DASHBOARD · 1.0</small></div>
    </aside>
    <main className="main">
      <header className="topbar"><div><div className="eyebrow">SECURITY OPERATIONS / {section.toUpperCase()}</div><h1>{section}</h1></div><div className="topactions"><span className={`connection ${error?'offline':''}`}><i/>{error?'Cloud data disconnected':'Cloud data connected'}</span><button className="iconbtn" onClick={refresh} title="Refresh"><RefreshCw size={17}/></button></div></header>
      {error && <div className="alert danger"><WifiOff size={18}/><span>{error}</span></div>}{localApiError && <div className="alert info"><CircleHelp size={18}/><span>Local CCTV API unavailable: cloud event history remains available; live cameras, local recordings and disk status require the Windows API tunnel.</span></div>}
      {notice && <div className="alert info"><CircleHelp size={18}/><span>{notice}</span><button onClick={()=>setNotice('')}><X size={16}/></button></div>}
      {low && <div className="alert warning"><AlertTriangle size={18}/><span><b>Storage threshold reached.</b> Only {bytes(storage.free_bytes)} free; alert threshold is {bytes(storage.threshold_bytes)}. WhatsApp warning is handled by the local CCTV service.</span></div>}

      {section==='Overview' && <>
        <div className="welcome"><div><div className="eyebrow light">LIVE SYSTEM SUMMARY</div><h2>Surveillance at a glance.</h2><p>Two-camera monitoring, event intelligence and local recording health.</p></div><div className="welcomeicon"><ChartNoAxesCombined size={42}/></div></div>
        <div className="statgrid">
          <Stat icon={Activity} label="Total events" value={data?.stats?.total_events ?? '—'} sub="Recorded detections"/>
          <Stat icon={Camera} label="Person events" value={data?.stats?.person_events ?? '—'} sub="Person detections"/>
          <Stat icon={Bell} label="WhatsApp alerts" value={data?.stats?.whatsapp_sent ?? '—'} sub="Submitted alerts"/>
          <Stat icon={HardDrive} label="Free storage" value={bytes(storage?.free_bytes)} sub="Local disk capacity"/>
        </div>
        <div className="twocol">
          <section className="panel"><div className="panelhead"><div><h3>Storage health</h3><p>Local CCTV computer</p></div><span className={`pill ${low?'red':'green'}`}>{low?'Low space':'Healthy'}</span></div>
            <div className="storagebig">{bytes(storage?.free_bytes)} <small>free</small></div><div className="bar"><span style={{width:`${usedPct}%`}}/></div><div className="barlabels"><span>{bytes(storage?.used_bytes)} used</span><span>{bytes(storage?.total_bytes)} total</span></div>
            <div className="threshold"><AlertTriangle size={15}/> WhatsApp alert threshold: {bytes(storage?.threshold_bytes)} free</div>
          </section>
          <section className="panel"><div className="panelhead"><div><h3>Camera status</h3><p>Recorder connection state</p></div><span className="muted">{data?.cameras?.length || 0} configured</span></div>
            <div className="cameraMini">{(data?.cameras||[]).map(c=><div className="cameraRow" key={c.name}><span className="camicon"><Camera size={17}/></span><span><b>{c.name.replace('_',' ')}</b><small>RTSP camera</small></span><span className={`status ${c.status==='online'?'online':''}`}><i/>{c.status}</span></div>)}</div>
          </section>
        </div>
        <section className="panel"><div className="panelhead"><div><h3>Recent detection events</h3><p>Latest local event records</p></div><button className="textbtn" onClick={()=>setSection('Events')}>View all events</button></div><EventTable events={events.slice(0,6)}/></section>
      </>}

      {section==='Events' && <section className="panel"><div className="panelhead"><div><h3>Detection history</h3><p>Event metadata remains available after local media deletion.</p></div><div className="search"><Search size={15}/><input placeholder="Search events..." value={query} onChange={e=>setQuery(e.target.value)}/></div></div><EventTable events={filtered}/></section>}

      {section==='Recordings' && <section className="panel"><div className="panelhead"><div><h3>Local recordings</h3><p>MP4 files stored on the CCTV computer</p></div><button className="dangerbtn" onClick={()=>setConfirm(true)}><Trash2 size={15}/> Delete all local media</button></div>
        <div className="callout"><AlertTriangle size={17}/><span>This deletes completed recordings, event clips and snapshots. Any file currently being written is kept, and live recording continues. Event history is retained.</span></div>
        <div className="recordlist">{recordings.map((r,i)=><div className="recordrow" key={`${r.name}-${i}`}><span className="fileicon"><Video size={18}/></span><span className="recordname"><b>{r.name}</b><small>{r.camera} · {date(r.modified)}</small></span><span className="filesize">{bytes(r.size_bytes)}</span><a className="openlink" href={`${API}${r.url}`} target="_blank" rel="noreferrer">Open</a></div>)}{!recordings.length&&<Empty text="No local recordings found."/>}</div>
      </section>}

      {section==='Cameras' && <div className="cameraGrid">{(data?.cameras||[]).map(c=><section className="panel cameraPanel" key={c.name}><div className="panelhead"><div><h3>{c.name.replace('_',' ')}</h3><p>RTSP live stream</p></div><span className={`pill ${c.status==='online'?'green':'gray'}`}>{c.status}</span></div><div className="liveframe"><img src={`${API}${c.stream_url}`} alt={`${c.name} live stream`} onError={e=>{e.currentTarget.style.display='none'}}/><div className="liveplaceholder"><Camera size={28}/><span>Live feed requires local network access</span></div></div></section>)}</div>}

      <footer><span>Supabase event history · Local media remains on CCTV PC</span><span>Last refresh: {date(data?.updated_at)}</span></footer>
    </main>
    {confirm && <div className="modalback"><div className="modal"><div className="modalicon"><Trash2 size={21}/></div><h2>Delete all local CCTV media?</h2><p>This queues a request for the Windows CCTV computer. It will delete completed recordings, clips and snapshots only. Active files are protected; event history remains. The computer must be online to process the request.</p><div className="modalactions"><button className="secondary" onClick={()=>setConfirm(false)} disabled={busy}>Cancel</button><button className="dangerbtn" onClick={deleteAll} disabled={busy}>{busy?'Queueing…':'Queue deletion'}</button></div></div></div>}
  </div>
}
function Stat({icon:Icon,label,value,sub}) { return <div className="statcard"><span className="staticon"><Icon size={18}/></span><span className="statlabel">{label}</span><b>{value}</b><small>{sub}</small></div> }
function Empty({text}) { return <div className="empty">{text}</div> }
function EventTable({events}) {
  if (!events.length) return <Empty text="No events to display."/>
  return <div className="tablewrap"><table><thead><tr><th>TIME</th><th>CAMERA</th><th>DETECTION</th><th>CONFIDENCE</th><th>EMAIL</th><th>WHATSAPP</th><th>MEDIA</th></tr></thead><tbody>{events.map(e=><tr key={e.id}><td>{date(e.detected_at)}</td><td>{e.camera}</td><td><span className="eventtag">{e.object_type}</span></td><td>{e.confidence==null?'—':`${Math.round(e.confidence*100)}%`}</td><td><span className={`tiny ${e.email_status}`}>{e.email_status}</span></td><td><span className={`tiny ${e.whatsapp_status}`}>{e.whatsapp_status}</span></td><td className="medialinks">{e.snapshot_url&&<a href={`${API}${e.snapshot_url}`} target="_blank" rel="noreferrer">Photo</a>}{e.clip_url&&<a href={`${API}${e.clip_url}`} target="_blank" rel="noreferrer">Clip</a>}{!e.snapshot_url&&!e.clip_url&&<span className="muted">Deleted</span>}</td></tr>)}</tbody></table></div>
}
