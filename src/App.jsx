import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@supabase/supabase-js'
import {
  Activity, AlertTriangle, Bell, Camera, ChartNoAxesCombined, CircleHelp,
  Clock3, Database, Download, HardDrive, LayoutDashboard, RefreshCw,
  Search, ShieldCheck, Trash2, Video, Wifi, WifiOff, X
} from 'lucide-react'

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
)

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
  const [controlBusy, setControlBusy] = useState(false)
  const [controlPending, setControlPending] = useState('')

  async function refresh() {
    try {
      const { data: rows, error: dbError } = await supabase
        .from('cctv_events')
        .select('*')
        .order('detected_at', { ascending: false })
        .limit(2000)
      if (dbError) throw dbError

      const cloudEvents = (rows || []).map(row => ({ ...row, id: row.event_id, snapshot_url: null, clip_url: null }))
      const [recordingResult, cameraResult, systemResult, agentResult] = await Promise.all([
        supabase.from('cctv_recordings').select('*').order('modified_at', { ascending: false }).limit(1000),
        supabase.from('cctv_camera_status').select('*').order('camera'),
        supabase.from('cctv_system_status').select('*').eq('id', 1).maybeSingle(),
        supabase.from('cctv_agent_status').select('*').eq('id', 1).maybeSingle()
      ])
      if (recordingResult.error) throw recordingResult.error
      if (cameraResult.error) throw cameraResult.error
      if (systemResult.error) throw systemResult.error
      if (agentResult.error) throw agentResult.error
      const system = systemResult.data || null
      const agent = agentResult.data || null
      setData(prev => ({
        ...prev,
        events: cloudEvents,
        recordings: recordingResult.data || [],
        cameras: cameraResult.data || [],
        storage: system ? { ...system, threshold_bytes: 100 * 1024 ** 3 } : null,
        agent,
        stats: {
          total_events: cloudEvents.length,
          person_events: cloudEvents.filter(e => String(e.object_type || '').toLowerCase().includes('person')).length,
          whatsapp_sent: cloudEvents.filter(e => String(e.whatsapp_status || '').toLowerCase() === 'sent').length
        },
        updated_at: new Date().toISOString()
      }))
      setError('')
      setLocalApiError(API ? '' : 'Cloud metadata is available. Live camera video and opening local media require the Windows API tunnel.')
    } catch (e) {
      setError(e.message || 'Could not load CCTV events from Supabase')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    refresh()
    const t = setInterval(refresh, 5000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    if (controlPending && data?.agent?.recorder_status === controlPending) {
      setControlPending('')
    }
  }, [controlPending, data?.agent?.recorder_status])

  const events = data?.events || []
  const recordings = data?.recordings || []
  const filtered = useMemo(() => events.filter(e =>
    `${e.camera} ${e.object_type} ${e.detected_at}`.toLowerCase().includes(query.toLowerCase())
  ), [events, query])
  const storage = data?.storage

  const isCameraOnline = (camera) => {
    if (camera.status !== 'ONLINE' || !camera.last_seen_at) {
      return false
    }

    const lastSeen = new Date(camera.last_seen_at).getTime()
    if (Number.isNaN(lastSeen)) return false

    // Consider camera offline if no heartbeat for 30 seconds
    return Date.now() - lastSeen <= 30000
  }

  const usedPct = storage ? Math.min(100, Math.max(0, storage.used_bytes / storage.total_bytes * 100)) : 0
  const low = storage && storage.free_bytes < storage.threshold_bytes

  const agent = data?.agent
  const agentOnline = Boolean(agent?.agent_online && agent?.last_seen_at && Date.now() - new Date(agent.last_seen_at).getTime() < 45000)
  const recorderStatus = agentOnline ? (agent?.recorder_status || 'UNKNOWN') : 'AGENT OFFLINE'

  async function sendRecorderCommand(commandType) {
    setControlBusy(true)
    setNotice('')

    try {
      const { error } = await supabase
        .from('cctv_commands')
        .insert({
          command_type: commandType,
          status: 'PENDING'
        })

      if (error) throw error

      const target = commandType === 'START_CCTV' ? 'RUNNING' : 'STOPPED'
      setControlPending(target)
      window.setTimeout(() => {
        setControlPending(current => current === target ? '' : current)
      }, 60000)

      setNotice(
        `${commandType === 'START_CCTV' ? 'Start' : 'Stop'} request queued. The Windows CCTV agent will process it.`
      )
      refresh()
    } catch (e) {
      console.error('Recorder command error:', e)
      setNotice(e.message || 'Could not queue recorder command.')
    } finally {
      setControlBusy(false)
    }
  }

  async function deleteAll() {
    setBusy(true)
    setNotice('')

    try {
      const { error } = await supabase
        .from('cctv_commands')
        .insert({
          command_type: 'DELETE_COMPLETED_MEDIA',
          status: 'PENDING'
        })

      if (error) throw error

      setNotice(
        'Deletion request queued. The Windows CCTV computer will process it when online.'
      )
      setConfirm(false)
    } catch (e) {
      console.error('Deletion command error:', e)
      setNotice(e.message || 'Could not queue deletion command.')
    } finally {
      setBusy(false)
    }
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
      {error && <div className="alert danger"><WifiOff size={18}/><span>{error}</span></div>}{localApiError && <div className="alert info"><CircleHelp size={18}/><span>Cloud metadata is available. Live camera video and opening local media require the Windows API tunnel.</span></div>}
      {notice && <div className="alert info"><CircleHelp size={18}/><span>{notice}</span><button onClick={()=>setNotice('')}><X size={16}/></button></div>}
      {low && <div className="alert warning"><AlertTriangle size={18}/><span><b>Storage threshold reached.</b> Only {bytes(storage.free_bytes)} free; alert threshold is {bytes(storage.threshold_bytes)}. WhatsApp warning is handled by the local CCTV service.</span></div>}

      {section==='Overview' && <>
        <div className="welcome"><div><div className="eyebrow light">LIVE SYSTEM SUMMARY</div><h2>Surveillance at a glance.</h2><p>Two-camera monitoring, event intelligence and local recording health.</p></div><div className="welcomeicon"><ChartNoAxesCombined size={42}/></div></div>
        <div className="panel" style={{marginTop:18,marginBottom:18}}>
          <div className="panelhead"><div><h3>Remote recorder control</h3><p>Windows CCTV computer · {agent?.hostname || 'Waiting for agent'}</p></div><span className={`pill ${agentOnline ? (recorderStatus === 'RUNNING' ? 'green' : 'gray') : 'red'}`}>{recorderStatus}</span></div>
          <div style={{display:'flex',gap:10,flexWrap:'wrap',alignItems:'center'}}>
            <button className="dangerbtn" style={{background:'#176b45',borderColor:'#176b45'}} onClick={()=>sendRecorderCommand('START_CCTV')} disabled={!agentOnline || controlBusy || recorderStatus === 'RUNNING' || controlPending === 'RUNNING'}> {controlBusy ? 'Sending…' : 'Start recording'} </button>
            <button className="dangerbtn" onClick={()=>sendRecorderCommand('STOP_CCTV')} disabled={!agentOnline || controlBusy || recorderStatus === 'STOPPED' || controlPending === 'STOPPED'}>Stop recording</button>
            <span className="muted" style={{fontSize:12}}>Agent heartbeat: {date(agent?.last_seen_at)}</span>
          </div>
          {!agentOnline && <p style={{marginTop:12,color:'#b45309'}}>Windows agent is offline. Start the Python service on the CCTV computer first.</p>}
          {agent?.last_error && <p style={{marginTop:8,color:'#b91c1c'}}>{agent.last_error}</p>}
          {controlPending && <p style={{marginTop:8}}>Waiting for recorder state: {controlPending}.</p>}
        </div>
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
            <div className="cameraMini">{(data?.cameras||[]).map(c=><div className="cameraRow" key={c.camera}><span className="camicon"><Camera size={17}/></span><span><b>{c.camera.replace('_',' ')}</b><small>Last seen: {date(c.last_seen_at)}</small></span><span className={`status ${isCameraOnline(c) ? 'online' : ''}`}>
  <i/>
  {isCameraOnline(c) ? 'online' : 'offline'}
</span></div>)}</div>
          </section>
        </div>
        <section className="panel"><div className="panelhead"><div><h3>Recent detection events</h3><p>Latest local event records</p></div><button className="textbtn" onClick={()=>setSection('Events')}>View all events</button></div><EventTable events={events.slice(0,6)}/></section>
      </>}

      {section==='Events' && <section className="panel"><div className="panelhead"><div><h3>Detection history</h3><p>Event metadata remains available after local media deletion.</p></div><div className="search"><Search size={15}/><input placeholder="Search events..." value={query} onChange={e=>setQuery(e.target.value)}/></div></div><EventTable events={filtered}/></section>}

      {section==='Recordings' && <section className="panel"><div className="panelhead"><div><h3>Local recordings</h3><p>MP4 files stored on the CCTV computer</p></div><button className="dangerbtn" onClick={()=>setConfirm(true)}><Trash2 size={15}/> Delete all local media</button></div>
        <div className="callout"><AlertTriangle size={17}/><span>This deletes completed recordings, event clips and snapshots. Any file currently being written is kept, and live recording continues. Event history is retained.</span></div>
        <div className="recordlist">{recordings.map((r,i)=>{const status=String(r.status||'UNKNOWN').toUpperCase();const statusColor=status==='RECORDING'?'#34d399':status==='DELETED'?'#fb7185':status==='COMPLETED'?'#a1a1aa':'#fbbf24';return <div className="recordrow" key={r.recording_id || `${r.file_name}-${i}`} style={{display:'grid',gridTemplateColumns:'38px minmax(0,1fr) minmax(150px,220px) auto auto',alignItems:'center',columnGap:'16px'}}><span className="fileicon"><Video size={18}/></span><span className="recordname"><b>{r.file_name}</b><small>{r.camera} · {date(r.modified_at)}</small></span><span className="recordstatus" style={{justifySelf:'center',minWidth:'118px',textAlign:'center',padding:'7px 13px',borderRadius:'7px',border:`1px solid ${statusColor}55`,background:`${statusColor}16`,color:statusColor,fontSize:'11px',fontWeight:800,letterSpacing:'.07em'}}>{status}</span><span className="filesize">{bytes(r.file_size_bytes)}</span>{API && r.url && status!=='DELETED' ? <a className="openlink" href={`${API}${r.url}`} target="_blank" rel="noreferrer">Open</a> : <span/>}</div>})}{!recordings.length&&<Empty text="No recording inventory has synced yet."/>}</div>
      </section>}

      {section==='Cameras' && <div className="cameraGrid">{(data?.cameras||[]).map(c=><section className="panel cameraPanel" key={c.camera}><div className="panelhead"><div><h3>{c.camera.replace('_',' ')}</h3><p>Last camera heartbeat: {date(c.last_seen_at)}</p></div><span className={`pill ${isCameraOnline(c) ? 'green' : 'gray'}`}>
  {isCameraOnline(c) ? 'online' : 'offline'}
</span></div><div className="liveframe">{API && <img src={`${API}/stream/${c.camera}`} alt={`${c.camera} live stream`} onError={e=>{e.currentTarget.style.display='none'}}/>}<div className="liveplaceholder"><Camera size={28}/><span>Live feed requires local network access</span></div></div></section>)}</div>}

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
