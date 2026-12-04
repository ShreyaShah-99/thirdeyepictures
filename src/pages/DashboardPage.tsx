import {
    ArrowUpRight, CalendarDays, Camera, Check, Edit3,
    HardDrive, ListFilter, Play, Plus, ShieldCheck
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { activityApi, shootsApi } from '../api'
import { useAuth } from '../auth'
import { AppLayout, Badge, MiniStat, PageHeader, SectionTitle } from '../components'
import { formatActivityIST } from '../data'
import { useResources } from '../resources'
import { Loader } from '../Spinner'
import type { Activity, Shoot } from '../types'

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Parse a shoot date (ISO "2026-10-30" or "Oct 30, 2026") into day + month. */
function dateBox(raw?: string): { day: string; mon: string } {
  if (!raw) return { day: '—', mon: '' }
  const d = new Date(raw)
  if (!Number.isNaN(d.getTime())) {
    return { day: String(d.getDate()), mon: MONTHS_SHORT[d.getMonth()] }
  }
  return { day: '—', mon: '' }
}

export function Dashboard() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { members } = useResources()
  const [shoots, setShoots] = useState<Shoot[]>([])
  const [activities, setActivities] = useState<Activity[]>([])
  const [loading, setLoading] = useState(true)
  // Which list the Shoots card shows: everything coming next, or just mine.
  const [shootTab, setShootTab] = useState<'upcoming' | 'mine'>('upcoming')

  // First name for a friendly greeting, falling back to the full name.
  const firstName = (user?.name ?? '').trim().split(/\s+/)[0] || 'there'

  useEffect(() => {
    Promise.all([
      shootsApi.list(),
      activityApi.list(),
    ]).then(([s, acts]) => {
      setShoots(s)
      setActivities(acts)
    }).finally(() => setLoading(false))
  }, [])

  // A shoot is "delivered" (done) if either its status or stage is Delivered.
  const isDelivered = (s: Shoot) => s.status === 'Delivered' || s.currentStage === 'Delivered'

  const counts = {
    total:     shoots.length,
    // Upcoming = early pipeline and not delivered.
    upcoming:  shoots.filter(s => !isDelivered(s) && ['Inquiry', 'Confirm', 'Schedule', 'Crew Assign', 'Equipment Assign', 'Shoot Day Notes', 'Cards Assign'].includes(s.currentStage)).length,
    progress:  shoots.filter(s => !isDelivered(s) && s.status === 'In Progress').length,
    wrapped:   shoots.filter(s => !isDelivered(s) && s.currentStage === 'Wrapped').length,
    data:      shoots.filter(s => !isDelivered(s) && s.currentStage === 'Data Copy').length,
    sorting:   shoots.filter(s => !isDelivered(s) && s.currentStage === 'Sorting').length,
    editing:   shoots.filter(s => !isDelivered(s) && s.currentStage === 'Editing').length,
    delivered: shoots.filter(isDelivered).length,
  }

  // Start of today (local), so a shoot happening today still counts as upcoming.
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  // A shoot's date as a local-midnight Date, or null if missing/unparseable.
  // ISO "2026-11-14" is read as a local date (not UTC) to avoid off-by-one days.
  const shootDay = (raw?: string): Date | null => {
    if (!raw) return null
    const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw)
    const d = iso ? new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])) : new Date(raw)
    if (Number.isNaN(d.getTime())) return null
    d.setHours(0, 0, 0, 0)
    return d
  }

  // Upcoming = not delivered and dated today or later, soonest first. Shoots
  // whose date has already passed are post-production, not "coming next".
  const upcomingShoots = shoots
    .filter(s => {
      if (isDelivered(s)) return false
      const d = shootDay(s.date)
      return !!d && d >= today
    })
    .sort((a, b) => shootDay(a.date)!.getTime() - shootDay(b.date)!.getTime())

  // My shoots = active shoots where I'm on the crew. The logged-in user is
  // matched to their crew record by email. Upcoming ones come first (soonest
  // first), then earlier ones (most recent first), then undated.
  const me = members.find(m => !!m.email && m.email.toLowerCase() === (user?.email ?? '').toLowerCase())
  const crewIdsOf = (s: Shoot): string[] =>
    s.crewIds?.length
      ? s.crewIds
      : ((s.stageFormData?.['Crew Assign']?.crewAssignments as { crewId: string }[] | undefined) ?? []).map(c => c.crewId)
  const rank = (s: Shoot): [number, number] => {
    const d = shootDay(s.date)
    if (!d) return [2, 0]
    return d >= today ? [0, d.getTime()] : [1, -d.getTime()]
  }
  const myShoots = me
    ? shoots
        .filter(s => !isDelivered(s) && crewIdsOf(s).includes(me.id))
        .sort((a, b) => { const [ra, ta] = rank(a); const [rb, tb] = rank(b); return ra - rb || ta - tb })
    : []

  const shownShoots = shootTab === 'mine' ? myShoots : upcomingShoots

  return (
    <AppLayout>
      <PageHeader
        title={`Hi ${firstName}`}
        subtitle="A quick view of today's production operations"
        action={
          <Link to="/shoots" className="btn btn-primary">
            <Plus size={16} /> New Shoot
          </Link>
        }
      />

      <div className="stats-grid">
        <MiniStat label="Total Shoots"  value={counts.total}     icon={Camera}      detail="Across all projects" />
        <MiniStat label="Upcoming"      value={counts.upcoming}  icon={CalendarDays} detail="Scheduled / enquiry" className="mobile-keep" />
        <MiniStat label="In Progress"   value={counts.progress}  icon={Play}        detail="Currently shooting" />
        <MiniStat label="Wrapped"       value={counts.wrapped}   icon={Check}       detail="Awaiting post-production" />
        <MiniStat label="Data Copy"     value={counts.data}      icon={HardDrive}   detail="Storage action needed" className="mobile-keep" />
        <MiniStat label="Sorting"       value={counts.sorting}   icon={ListFilter}  detail="Selection in progress" className="mobile-keep" />
        <MiniStat label="Editing"       value={counts.editing}   icon={Edit3}       detail="Post-production" className="mobile-keep" />
        <MiniStat label="Delivered"     value={counts.delivered} icon={ShieldCheck} detail="Closed successfully" />
      </div>

      {loading && <Loader message="Loading dashboard..." />}

      <div className="dashboard-grid">
        <section className="card">
          <SectionTitle
            title={shootTab === 'mine' ? 'My Shoots' : "Today's / Upcoming Shoots"}
            action={
              shootTab === 'mine'
                ? <Link to="/shoots" className="text-link">All shoots <ArrowUpRight size={14} /></Link>
                : <Link to="/calendar" className="text-link">Calendar <ArrowUpRight size={14} /></Link>
            }
          />
          <div className="activity-filters" style={{ marginBottom: 8 }}>
            <button
              type="button"
              className={`activity-chip ${shootTab === 'upcoming' ? 'active' : ''}`}
              onClick={() => setShootTab('upcoming')}
            >
              Upcoming ({upcomingShoots.length})
            </button>
            <button
              type="button"
              className={`activity-chip ${shootTab === 'mine' ? 'active' : ''}`}
              onClick={() => setShootTab('mine')}
            >
              My Shoots ({myShoots.length})
            </button>
          </div>
          <div className="compact-list">
            {shownShoots.slice(0, 5).map(s => (
              <button key={s.id} type="button" className="compact-row" onClick={() => navigate(`/shoots/${s.id}`)}>
                <div className="date-box">
                  <strong>{dateBox(s.date).day}</strong>
                  <span>{dateBox(s.date).mon}</span>
                </div>
                <div className="grow">
                  <strong>{s.name}</strong>
                  <span>{s.venue} · {s.city}</span>
                </div>
                <Badge tone="info">{s.currentStage}</Badge>
              </button>
            ))}
            {shownShoots.length === 0 && !loading && (
              <p style={{ color: '#888', fontSize: 13, padding: 8 }}>
                {shootTab === 'upcoming'
                  ? 'No upcoming shoots.'
                  : me
                    ? 'No shoots assigned to you right now.'
                    : "You're not on the crew list yet, so no shoots are assigned to you."}
              </p>
            )}
          </div>
        </section>

        <section className="card">
          <SectionTitle
            title="Recent Activity"
            action={<Link to="/activity" className="text-link">View all <ArrowUpRight size={14} /></Link>}
          />
          <div className="activity-list">
            {activities.slice(0, 6).map(a => (
              <div className="activity-row" key={a.id}>
                <span className="activity-dot" />
                <div>
                  <strong>{a.text}</strong>
                  <span>{formatActivityIST(a)} · {a.user}</span>
                </div>
              </div>
            ))}
            {activities.length === 0 && !loading && (
              <p style={{ color: '#888', fontSize: 13, padding: 8 }}>No activity yet.</p>
            )}
          </div>
        </section>
      </div>
    </AppLayout>
  )
}
