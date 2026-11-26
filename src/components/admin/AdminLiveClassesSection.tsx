import React, { useEffect, useState } from 'react';
import {
  Calendar,
  Clock,
  Edit3,
  ExternalLink,
  Plus,
  Radio,
  Search,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useSite } from '../../context/SiteContext';
import { broadcastPlatformUpdate } from '../../lib/realtime';

interface LiveClassRow {
  id: number;
  title: string;
  course_id: number;
  course_title?: string;
  faculty_id: number | null;
  faculty_name?: string;
  scheduled_at: string;
  end_at?: string;
  duration_minutes: number;
  meeting_url: string;
  status: string;
  live_status?: string;
  recording_url?: string;
  description?: string;
}

interface CourseOpt {
  id: number;
  title: string;
  category_name?: string;
}

interface FacultyOpt {
  id: number;
  full_name: string;
}

const HOURS_12 = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'];
const MINUTES_LIST = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));

function toIsoFrom12h(dateStr: string, hour12: string, minute: string, ampm: 'AM' | 'PM'): string {
  let h = Number(hour12) % 12;
  if (ampm === 'PM') h += 12;
  const hh = String(h).padStart(2, '0');
  const mm = String(Number(minute)).padStart(2, '0');
  return new Date(`${dateStr}T${hh}:${mm}:00`).toISOString();
}

function parseIsoTo12h(iso?: string): { date: string; hour: string; minute: string; ampm: 'AM' | 'PM' } {
  const d = iso ? new Date(iso) : new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hrs24 = d.getHours();
  const ampm: 'AM' | 'PM' = hrs24 >= 12 ? 'PM' : 'AM';
  const hrs12 = hrs24 % 12 === 0 ? 12 : hrs24 % 12;
  const mins = Math.floor(d.getMinutes() / 5) * 5;
  return {
    date: `${yyyy}-${mm}-${dd}`,
    hour: String(hrs12).padStart(2, '0'),
    minute: String(mins).padStart(2, '0'),
    ampm,
  };
}

export const AdminLiveClassesSection: React.FC<{
  onNotify: (msg: string) => void;
}> = ({ onNotify }) => {
  const { cms, refreshSite: refreshPublicSite } = useSite();
  const [classes, setClasses] = useState<LiveClassRow[]>([]);
  const [courses, setCourses] = useState<CourseOpt[]>([]);
  const [facultyList, setFacultyList] = useState<FacultyOpt[]>([]);
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState(false);
  const [search, setSearch] = useState('');
  const [courseFilter, setCourseFilter] = useState('all');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [title, setTitle] = useState('');
  const [courseId, setCourseId] = useState('');
  const [facultyId, setFacultyId] = useState('');
  const [meetingUrl, setMeetingUrl] = useState('');
  const [description, setDescription] = useState('');
  const [recordingUrl, setRecordingUrl] = useState('');

  // Dynamic Start & End Time State (Date + Hour + Minute + AM/PM)
  const [dateStr, setDateStr] = useState(() => new Date().toISOString().split('T')[0]);
  const [startHour, setStartHour] = useState('10');
  const [startMin, setStartMin] = useState('00');
  const [startAmPm, setStartAmPm] = useState<'AM' | 'PM'>('AM');
  const [endHour, setEndHour] = useState('11');
  const [endMin, setEndMin] = useState('00');
  const [endAmPm, setEndAmPm] = useState<'AM' | 'PM'>('AM');

  const isEnabled = cms.live_classes_enabled !== false;

  const loadAll = async () => {
    setLoading(true);
    try {
      const [lcRes, crsRes, usrRes] = await Promise.all([
        api<LiveClassRow[]>('/api/admin/live-classes'),
        api<CourseOpt[]>('/api/admin/courses'),
        api<Array<{ id: number; full_name: string; role: string }>>('/api/admin/users'),
      ]);
      setClasses(Array.isArray(lcRes) ? lcRes : []);
      setCourses(Array.isArray(crsRes) ? crsRes : []);
      setFacultyList(
        Array.isArray(usrRes) ? usrRes.filter((u) => u.role === 'faculty' || u.role === 'admin') : []
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleToggleGlobal = async () => {
    setToggling(true);
    try {
      const nextVal = !isEnabled;
      await api('/api/admin/cms', {
        method: 'PUT',
        body: JSON.stringify({ live_classes_enabled: nextVal }),
      });
      await refreshPublicSite();
      broadcastPlatformUpdate('cms');
      onNotify(nextVal ? 'Live Classes turned ON for students.' : 'Live Classes turned OFF for students.');
    } finally {
      setToggling(false);
    }
  };

  const openCreateModal = () => {
    setEditingId(null);
    setFormError('');
    setTitle('');
    setCourseId(courses[0]?.id ? String(courses[0].id) : '');
    setFacultyId('');
    setMeetingUrl('');
    setDescription('');
    setRecordingUrl('');
    setDateStr(new Date().toISOString().split('T')[0]);
    setStartHour('10');
    setStartMin('00');
    setStartAmPm('AM');
    setEndHour('11');
    setEndMin('00');
    setEndAmPm('AM');
    setModalOpen(true);
  };

  const openEditModal = (lc: LiveClassRow) => {
    setEditingId(lc.id);
    setFormError('');
    setTitle(lc.title);
    setCourseId(String(lc.course_id));
    setFacultyId(lc.faculty_id ? String(lc.faculty_id) : '');
    setMeetingUrl(lc.meeting_url);
    setDescription(lc.description || '');
    setRecordingUrl(lc.recording_url || '');

    const sParsed = parseIsoTo12h(lc.scheduled_at);
    const eIso = lc.end_at || new Date(new Date(lc.scheduled_at).getTime() + (lc.duration_minutes || 60) * 60000).toISOString();
    const eParsed = parseIsoTo12h(eIso);
    setDateStr(sParsed.date);
    setStartHour(sParsed.hour);
    setStartMin(sParsed.minute);
    setStartAmPm(sParsed.ampm);
    setEndHour(eParsed.hour);
    setEndMin(eParsed.minute);
    setEndAmPm(eParsed.ampm);
    setModalOpen(true);
  };

  const handleSaveMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!title.trim() || !courseId || !meetingUrl.trim()) {
      setFormError('Meeting title, course, and Zoom meeting URL are required.');
      return;
    }
    const startIso = toIsoFrom12h(dateStr, startHour, startMin, startAmPm);
    const endIso = toIsoFrom12h(dateStr, endHour, endMin, endAmPm);
    if (new Date(endIso).getTime() <= new Date(startIso).getTime()) {
      setFormError('End time must be after start time.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        course_id: Number(courseId),
        faculty_id: facultyId ? Number(facultyId) : null,
        scheduled_at: startIso,
        end_at: endIso,
        meeting_url: meetingUrl.trim(),
        description: description.trim(),
        recording_url: recordingUrl.trim(),
      };
      if (editingId) {
        await api(`/api/admin/live-classes/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        onNotify('Live class schedule updated.');
      } else {
        await api('/api/admin/live-classes', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onNotify('Zoom meeting scheduled & enrolled students notified!');
      }
      setModalOpen(false);
      loadAll();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save live class.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Delete this scheduled live class?')) return;
    await api(`/api/admin/live-classes/${id}`, { method: 'DELETE' });
    onNotify('Live class deleted.');
    loadAll();
  };

  const filtered = classes.filter((lc) => {
    const matchCourse = courseFilter === 'all' || String(lc.course_id) === courseFilter;
    const s = search.trim().toLowerCase();
    const matchSearch = !s || lc.title.toLowerCase().includes(s) || (lc.course_title || '').toLowerCase().includes(s);
    return matchCourse && matchSearch;
  });

  const formatTimeRange = (startIso: string, endIso?: string, mins = 60) => {
    const start = new Date(startIso);
    const end = endIso ? new Date(endIso) : new Date(start.getTime() + mins * 60000);
    const dStr = start.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    const sStr = start.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
    const eStr = end.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
    return `${dStr} · ${sStr} – ${eStr}`;
  };

  const inputCls =
    'w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#FF7A00] focus:outline-none';

  return (
    <div className="space-y-5">
      {/* Global Live Classes Toggle Banner */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3">
          <div className={`p-2.5 rounded-xl ${isEnabled ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'}`}>
            <Radio className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-base font-bold text-white">Live Classes Visibility</h2>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  isEnabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                }`}
              >
                {isEnabled ? 'ON' : 'OFF'}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Toggle ON to show the Live Classes page to enrolled students. Toggle OFF to hide it across the student portal.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={toggling}
            onClick={handleToggleGlobal}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              isEnabled
                ? 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
            }`}
          >
            {toggling ? 'Updating…' : isEnabled ? 'Turn Live Classes OFF' : 'Turn Live Classes ON'}
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF7A00] hover:bg-[#E66D00] px-4 py-2 text-xs font-bold text-white shadow cursor-pointer transition"
          >
            <Plus className="h-4 w-4" /> Schedule Zoom Class
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="sm:col-span-8 relative">
          <Search className="h-4 w-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search meetings by title or course..."
            className="w-full rounded-xl border border-slate-800 bg-slate-900/90 pl-10 pr-4 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-[#FF7A00] focus:outline-none"
          />
        </div>
        <div className="sm:col-span-4">
          <select
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-800 bg-slate-900/90 px-3.5 py-2.5 text-xs text-white focus:border-[#FF7A00] focus:outline-none"
          >
            <option value="all">All Courses ({courses.length})</option>
            {courses.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 bg-slate-950/70 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <tr>
                <th className="py-3.5 px-4">Meeting &amp; Course</th>
                <th className="py-3.5 px-4">Scheduled Time (Start – End)</th>
                <th className="py-3.5 px-4 text-center">Duration</th>
                <th className="py-3.5 px-4 text-center">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-400">
                    Loading live classes…
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500">
                    No live classes scheduled yet. Click &ldquo;Schedule Zoom Class&rdquo; to create one.
                  </td>
                </tr>
              ) : (
                filtered.map((lc) => {
                  const st = lc.live_status || lc.status;
                  return (
                    <tr key={lc.id} className="hover:bg-slate-800/35 transition">
                      <td className="py-3.5 px-4">
                        <span className="inline-block rounded-md bg-blue-500/15 px-2 py-0.5 text-[10px] font-bold text-blue-300">
                          {lc.course_title}
                        </span>
                        <p className="font-bold text-white mt-1">{lc.title}</p>
                      </td>
                      <td className="py-3.5 px-4 text-slate-300 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-[#FF7A00]" />
                          {formatTimeRange(lc.scheduled_at, lc.end_at, lc.duration_minutes)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-center text-slate-300 font-mono">
                        {lc.duration_minutes} mins
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                            st === 'live'
                              ? 'bg-red-500/20 text-red-300 animate-pulse'
                              : st === 'upcoming'
                              ? 'bg-blue-500/20 text-blue-300'
                              : 'bg-slate-700 text-slate-300'
                          }`}
                        >
                          {st === 'completed' ? 'Ended' : st}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <a
                            href={lc.meeting_url}
                            target="_blank"
                            rel="noreferrer"
                            title="Open Zoom Link"
                            className="rounded-lg bg-slate-800 p-1.5 text-slate-300 hover:text-white"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => openEditModal(lc)}
                            title="Edit Schedule"
                            className="rounded-lg bg-amber-500/15 p-1.5 text-amber-300 hover:bg-amber-500/25 cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(lc.id)}
                            title="Delete"
                            className="rounded-lg bg-rose-500/15 p-1.5 text-rose-400 hover:bg-rose-500/25 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Responsive Schedule / Edit Zoom Meeting Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4 backdrop-blur-xs overflow-y-auto"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleSaveMeeting}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-3xl border border-slate-800 bg-[#0F172A] text-slate-100 shadow-2xl overflow-hidden my-auto"
          >
            <div className="border-b border-slate-800 bg-slate-900 px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Video className="h-5 w-5 text-[#FF7A00]" />
                <h3 className="font-display font-bold text-base text-white">
                  {editingId ? 'Edit Zoom Live Class' : 'Schedule Zoom Live Class'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-full text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[78vh] overflow-y-auto">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-bold">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Select Course (Enrolled Only) *
                  </label>
                  <select
                    required
                    value={courseId}
                    onChange={(e) => setCourseId(e.target.value)}
                    className={inputCls}
                  >
                    <option value="">Choose Course…</option>
                    {courses.map((c) => (
                      <option key={c.id} value={String(c.id)}>
                        {c.title} {c.category_name ? `(${c.category_name})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Instructor / Faculty
                  </label>
                  <select
                    value={facultyId}
                    onChange={(e) => setFacultyId(e.target.value)}
                    className={inputCls}
                  >
                    <option value="">Default Course Faculty</option>
                    {facultyList.map((f) => (
                      <option key={f.id} value={String(f.id)}>
                        {f.full_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Meeting Title *
                </label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Python Functions & OOP Live Workshop"
                  className={inputCls}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Zoom Meeting URL *
                </label>
                <input
                  required
                  type="url"
                  value={meetingUrl}
                  onChange={(e) => setMeetingUrl(e.target.value)}
                  placeholder="https://us02web.zoom.us/j/..."
                  className={inputCls}
                />
              </div>

              {/* Date + Dynamic Start & End Time (Hour, Min, AM/PM) */}
              <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Meeting Date *
                  </label>
                  <input
                    required
                    type="date"
                    value={dateStr}
                    onChange={(e) => setDateStr(e.target.value)}
                    className={inputCls}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Start Time */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-emerald-400" /> Start Time *
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      <select value={startHour} onChange={(e) => setStartHour(e.target.value)} className={inputCls}>
                        {HOURS_12.map((h) => (
                          <option key={h} value={h}>{h} hr</option>
                        ))}
                      </select>
                      <select value={startMin} onChange={(e) => setStartMin(e.target.value)} className={inputCls}>
                        {MINUTES_LIST.map((m) => (
                          <option key={m} value={m}>{m} min</option>
                        ))}
                      </select>
                      <div className="grid grid-cols-2 rounded-xl border border-slate-700 overflow-hidden text-xs font-bold">
                        {(['AM', 'PM'] as const).map((ap) => (
                          <button
                            key={ap}
                            type="button"
                            onClick={() => setStartAmPm(ap)}
                            className={`py-2 cursor-pointer transition ${
                              startAmPm === ap ? 'bg-[#0052CC] text-white' : 'bg-slate-900 text-slate-400'
                            }`}
                          >
                            {ap}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* End Time */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-rose-400" /> End Time *
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      <select value={endHour} onChange={(e) => setEndHour(e.target.value)} className={inputCls}>
                        {HOURS_12.map((h) => (
                          <option key={h} value={h}>{h} hr</option>
                        ))}
                      </select>
                      <select value={endMin} onChange={(e) => setEndMin(e.target.value)} className={inputCls}>
                        {MINUTES_LIST.map((m) => (
                          <option key={m} value={m}>{m} min</option>
                        ))}
                      </select>
                      <div className="grid grid-cols-2 rounded-xl border border-slate-700 overflow-hidden text-xs font-bold">
                        {(['AM', 'PM'] as const).map((ap) => (
                          <button
                            key={ap}
                            type="button"
                            onClick={() => setEndAmPm(ap)}
                            className={`py-2 cursor-pointer transition ${
                              endAmPm === ap ? 'bg-[#FF7A00] text-white' : 'bg-slate-900 text-slate-400'
                            }`}
                          >
                            {ap}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Description / Agenda
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Topics covered in this live Zoom session..."
                  className={inputCls}
                />
              </div>

              {editingId && (
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Recording URL (Optional, shown after meeting ends)
                  </label>
                  <input
                    value={recordingUrl}
                    onChange={(e) => setRecordingUrl(e.target.value)}
                    placeholder="https://..."
                    className={inputCls}
                  />
                </div>
              )}
            </div>

            <div className="border-t border-slate-800 bg-slate-900/90 px-5 py-3.5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-bold text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-[#FF7A00] hover:bg-[#E66D00] text-white text-xs font-bold shadow cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Saving…' : editingId ? 'Update Schedule' : 'Schedule & Notify Enrolled'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
