import { useEffect, useState } from 'react';
import { Calendar, Clock, ExternalLink, Lock, PlayCircle, Radio, UserCheck, Video } from 'lucide-react';
import { DashboardLayout, STUDENT_LINKS } from '../../components/DashboardLayout';
import { EmptyState, LoadingState } from '../../components/ui/StateViews';
import { useSite } from '../../context/SiteContext';
import { api } from '../../lib/api';
import type { LiveClass } from '../../types';

export function LiveClassesPage() {
  const { cms } = useSite();
  const [classes, setClasses] = useState<LiveClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [disabledByAdmin, setDisabledByAdmin] = useState(false);
  const [joiningId, setJoiningId] = useState<number | null>(null);
  const [joinError, setJoinError] = useState('');

  const loadClasses = () => {
    if (cms.live_classes_enabled === false) {
      setDisabledByAdmin(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    setDisabledByAdmin(false);
    api<LiveClass[]>('/api/student/live-classes')
      .then((res) => setClasses(Array.isArray(res) ? res : []))
      .catch((err) => {
        if (err instanceof Error && err.message.toLowerCase().includes('disabled')) {
          setDisabledByAdmin(true);
        }
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadClasses();
  }, [cms.live_classes_enabled]);

  const handleJoinMeeting = async (lcId: number) => {
    setJoiningId(lcId);
    setJoinError('');
    try {
      const res = await api<{ meeting_url: string }>(`/api/student/live-classes/${lcId}/join`);
      if (res.meeting_url) {
        window.open(res.meeting_url, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Unable to join meeting right now.');
    } finally {
      setJoiningId(null);
    }
  };

  const formatRange = (startIso: string, endIso?: string, mins = 60) => {
    const start = new Date(startIso);
    const end = endIso ? new Date(endIso) : new Date(start.getTime() + mins * 60000);
    const dateStr = start.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    const sTime = start.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
    const eTime = end.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
    return `${dateStr} · ${sTime} – ${eTime}`;
  };

  const liveNow = classes.filter((c) => c.status === 'live');
  const upcoming = classes.filter((c) => c.status === 'upcoming');
  const previous = classes.filter((c) => c.status === 'completed');

  return (
    <DashboardLayout
      title="Live Classes"
      subtitle="Join your enrolled course Zoom sessions at their scheduled times"
      links={STUDENT_LINKS}
    >
      {loading ? (
        <LoadingState message="Loading your enrolled live class schedule…" />
      ) : disabledByAdmin ? (
        <EmptyState
          title="Live Classes Currently Disabled"
          description="Live classes have been turned off by the administrator. Please check your enrolled courses for recorded video lectures."
        />
      ) : classes.length === 0 ? (
        <EmptyState
          title="No live classes scheduled for your enrolled courses."
          description="Only live Zoom sessions for courses you are enrolled in appear here."
        />
      ) : (
        <div className="space-y-8">
          {joinError && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
              {joinError}
            </div>
          )}

          {/* Today's Live */}
          <div>
            <h2 className="font-display font-bold text-lg text-[#002B7A] flex items-center gap-2 mb-4">
              <Radio className="w-5 h-5 text-red-500 animate-pulse" /> Live Now
            </h2>
            {liveNow.length === 0 ? (
              <p className="text-sm text-slate-500 bg-white p-5 rounded-2xl border border-slate-200">
                No session is live right this minute. See upcoming scheduled classes below.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {liveNow.map((lc) => (
                  <div
                    key={lc.id}
                    className="bg-gradient-to-br from-[#00338D] to-[#0052CC] text-white rounded-3xl p-6 shadow-xl"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-3 py-1 rounded-full bg-white/15 text-xs font-bold">
                        {lc.course_title}
                      </span>
                      <span className="px-3 py-1 rounded-full bg-red-500 text-white text-xs font-bold animate-pulse">
                        ● LIVE NOW
                      </span>
                    </div>
                    <h3 className="font-display font-bold text-xl mt-3">{lc.title}</h3>
                    <p className="text-xs text-blue-100 mt-1.5">{lc.description}</p>
                    <div className="flex flex-wrap items-center gap-4 text-xs text-blue-100 mt-4">
                      {lc.faculty_name && (
                        <span className="inline-flex items-center gap-1.5">
                          <UserCheck className="w-4 h-4 text-[#FF9B3D]" /> {lc.faculty_name}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-[#FF9B3D]" /> {formatRange(lc.scheduled_at, lc.end_at, lc.duration_minutes)}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={joiningId === lc.id}
                      onClick={() => handleJoinMeeting(lc.id)}
                      className="mt-5 w-full py-3 rounded-xl bg-[#FF7A00] hover:bg-[#E66D00] text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-60"
                    >
                      <Video className="w-4 h-4" />
                      {joiningId === lc.id ? 'Connecting to Zoom…' : 'Join Zoom Meeting'}
                      <ExternalLink className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Upcoming */}
          {upcoming.length > 0 && (
            <div>
              <h2 className="font-display font-bold text-lg text-[#002B7A] mb-4">Upcoming Scheduled Classes</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {upcoming.map((lc) => (
                  <div key={lc.id} className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex flex-col">
                    <span className="text-[11px] font-bold text-[#0052CC] bg-blue-50 px-3 py-1 rounded-full self-start">
                      {lc.course_title}
                    </span>
                    <h3 className="font-display font-bold text-base text-slate-900 mt-3">{lc.title}</h3>
                    <p className="text-xs text-slate-500 mt-1 flex-1">{lc.description}</p>
                    <div className="mt-4 space-y-1.5 text-xs text-slate-600">
                      {lc.faculty_name && (
                        <p className="flex items-center gap-1.5">
                          <UserCheck className="w-3.5 h-3.5 text-[#0052CC]" /> {lc.faculty_name}
                        </p>
                      )}
                      <p className="flex items-center gap-1.5 font-medium text-slate-700">
                        <Calendar className="w-3.5 h-3.5 text-[#FF7A00]" />
                        {formatRange(lc.scheduled_at, lc.end_at, lc.duration_minutes)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleJoinMeeting(lc.id)}
                      className="mt-4 w-full py-2.5 rounded-xl bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-[#0052CC] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition border border-slate-200"
                    >
                      <Clock className="w-3.5 h-3.5" /> Opens 10m before start
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Previous / Ended */}
          {previous.length > 0 && (
            <div>
              <h2 className="font-display font-bold text-lg text-[#002B7A] mb-4">
                Ended / Recorded Classes
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {previous.map((lc) => (
                  <div
                    key={lc.id}
                    className="bg-white rounded-2xl p-5 border border-slate-200 flex items-center justify-between gap-4"
                  >
                    <div>
                      <span className="text-[11px] font-bold text-slate-500">{lc.course_title}</span>
                      <h3 className="font-bold text-sm text-slate-900 mt-0.5">{lc.title}</h3>
                      <p className="text-xs text-slate-500 mt-1">
                        {formatRange(lc.scheduled_at, lc.end_at, lc.duration_minutes)}
                      </p>
                    </div>
                    {lc.recording_url ? (
                      <a
                        href={lc.recording_url}
                        target="_blank"
                        rel="noreferrer"
                        className="px-4 py-2 rounded-xl bg-blue-50 text-[#0052CC] text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
                      >
                        <PlayCircle className="w-4 h-4" /> Watch Recording
                      </a>
                    ) : (
                      <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-500 text-xs font-semibold inline-flex items-center gap-1 shrink-0">
                        <Lock className="w-3.5 h-3.5" /> Meeting Ended
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </DashboardLayout>
  );
}
