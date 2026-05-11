import { useState, useEffect } from 'react';
import { collection, query, getDocs, orderBy, where, limit, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { ProctorLog, Exam } from '../types';
import { 
  ShieldAlert, 
  Search, 
  Filter, 
  Eye, 
  AlertTriangle,
  Clock,
  User as UserIcon,
  X,
  History,
  ClipboardList,
  Ban,
  Slash,
  Users
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { formatDate } from '../lib/utils';
import { toast } from 'react-hot-toast';
import { useSearchParams } from 'react-router-dom';

export default function ProctorLogs() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [logs, setLogs] = useState<any[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [selectedExamId, setSelectedExamId] = useState<string>(searchParams.get('examId') || 'all');
  const [loading, setLoading] = useState(true);
  const [selectedLog, setSelectedLog] = useState<any>(null);
  const [filterSuspicious, setFilterSuspicious] = useState(false);
  const [filterActive, setFilterActive] = useState(searchParams.get('active') === 'true');

  useEffect(() => {
    const examId = searchParams.get('examId');
    if (examId) setSelectedExamId(examId);
    
    const active = searchParams.get('active');
    if (active === 'true') setFilterActive(true);
  }, [searchParams]);

  useEffect(() => {
    const fetchExams = async () => {
      try {
        const snap = await getDocs(collection(db, 'exams'));
        setExams(snap.docs.map(d => ({ id: d.id, ...d.data() } as Exam)));
      } catch (err) {
        console.error("Error fetching exams:", err);
      }
    };
    fetchExams();
  }, []);

  const fetchLogs = async () => {
    try {
      setLoading(true);
      let fetchedLogs: any[] = [];
      
      let constraints: any[] = [];
      
      if (filterSuspicious) {
        constraints.push(where('suspiciousFlag', '==', true));
      }

      if (filterActive) {
        constraints.push(where('status', '==', 'STARTED'));
      }
      
      if (selectedExamId !== 'all') {
        constraints.push(where('examId', '==', selectedExamId));
      }
      
      let q;
      if (constraints.length > 0) {
        q = query(collection(db, 'attempts'), ...constraints, limit(100));
      } else {
        q = query(collection(db, 'attempts'), orderBy('startTime', 'desc'), limit(50));
      }
      
      const snap = await getDocs(q);
      fetchedLogs = snap.docs.map(d => ({ id: d.id, ...d.data() as any }));

      // Manual sort for composite filtered queries to avoid index errors
      if (constraints.length > 0) {
        fetchedLogs.sort((a: any, b: any) => {
          const timeA = a.startTime?.seconds ? a.startTime.seconds : new Date(a.startTime).getTime();
          const timeB = b.startTime?.seconds ? b.startTime.seconds : new Date(b.startTime).getTime();
          return (timeB || 0) - (timeA || 0);
        });
      }
      
      setLogs(fetchedLogs);
    } catch (err) {
      console.error("Error fetching logs:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleFilterChange = (type: 'all' | 'active' | 'suspicious') => {
    if (type === 'active') {
      setFilterActive(true);
      setFilterSuspicious(false);
      searchParams.set('active', 'true');
      searchParams.delete('suspicious');
    } else if (type === 'suspicious') {
      setFilterActive(false);
      setFilterSuspicious(true);
      searchParams.set('suspicious', 'true');
      searchParams.delete('active');
    } else {
      setFilterActive(false);
      setFilterSuspicious(false);
      searchParams.delete('active');
      searchParams.delete('suspicious');
    }
    setSearchParams(searchParams);
  };

  const handleExamChange = (val: string) => {
    setSelectedExamId(val);
    if (val === 'all') {
      searchParams.delete('examId');
    } else {
      searchParams.set('examId', val);
    }
    setSearchParams(searchParams);
  };

  useEffect(() => {
    fetchLogs();
  }, [filterSuspicious, filterActive, selectedExamId]);

  const terminateSession = async (attemptId: string) => {
    if (!confirm("Are you sure you want to terminate this student's session? They will be immediately disqualified.")) return;
    
    try {
      await updateDoc(doc(db, 'attempts', attemptId), {
        status: 'TERMINATED',
        endTime: serverTimestamp(),
        suspiciousFlag: true,
        terminationReason: 'Administrative Intervention'
      });
      toast.success("Session terminated.");
      fetchLogs();
      if (selectedLog?.id === attemptId) setSelectedLog(null);
    } catch (err) {
      toast.error("Failed to terminate session.");
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold">Proctor Logs</h1>
          <p className="text-slate-500">Security audit and behavior monitoring</p>
        </div>
        
        <div className="flex flex-wrap items-center gap-4">
          {/* Exam Filter Dropdown */}
          <div className="relative min-w-[200px]">
            <select
              value={selectedExamId}
              onChange={(e) => handleExamChange(e.target.value)}
              className="w-full bg-white border border-slate-200 rounded-2xl py-2.5 px-4 pr-10 appearance-none text-sm font-medium focus:ring-2 focus:ring-indigo-500 outline-none transition-all shadow-sm"
            >
              <option value="all">All Exams</option>
              {exams.map(exam => (
                <option key={exam.id} value={exam.id}>{exam.name}</option>
              ))}
            </select>
            <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
              <ClipboardList className="w-4 h-4" />
            </div>
          </div>

          <div className="flex bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm">
            <button 
              onClick={() => handleFilterChange('all')}
              className={`px-6 py-2 rounded-xl text-sm font-bold transition-all ${!filterSuspicious && !filterActive ? 'bg-slate-900 text-white shadow-lg' : 'text-slate-500 hover:bg-slate-50'}`}
            >
              All
            </button>
            <button 
              onClick={() => handleFilterChange('active')}
              className={`px-6 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2 ${filterActive ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-500 hover:bg-slate-50'}`}
            >
              Live
              {filterActive && <Clock className="w-4 h-4 animate-pulse" />}
            </button>
            <button 
              onClick={() => handleFilterChange('suspicious')}
              className={`px-6 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2 ${filterSuspicious ? 'bg-red-600 text-white shadow-lg' : 'text-slate-500 hover:bg-slate-50'}`}
            >
              Alerts
              {filterSuspicious && <ShieldAlert className="w-4 h-4" />}
            </button>
          </div>
      </div>
    </div>

      <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 border-b border-slate-100">
              <tr>
                <th className="px-8 py-5 text-xs font-bold text-slate-400 uppercase tracking-widest">Student</th>
                <th className="px-8 py-5 text-xs font-bold text-slate-400 uppercase tracking-widest">Exam</th>
                <th className="px-8 py-5 text-xs font-bold text-slate-400 uppercase tracking-widest">Start Time</th>
                <th className="px-8 py-5 text-xs font-bold text-slate-400 uppercase tracking-widest">Violations</th>
                <th className="px-8 py-5 text-xs font-bold text-slate-400 uppercase tracking-widest">Status</th>
                <th className="px-8 py-5 text-xs font-bold text-slate-400 uppercase tracking-widest text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {loading ? (
                Array(5).fill(0).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td colSpan={6} className="px-8 py-8"><div className="h-4 bg-slate-100 rounded w-full" /></td>
                  </tr>
                ))
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-8 py-20 text-center text-slate-400">
                    <History className="w-12 h-12 mx-auto mb-4 opacity-10" />
                    No logs found.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-8 py-6">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 font-bold text-xs uppercase">
                          {log.studentName?.charAt(0)}
                        </div>
                        <span className="font-bold">{log.studentName}</span>
                      </div>
                    </td>
                    <td className="px-8 py-6 text-sm font-medium">{log.examName}</td>
                    <td className="px-8 py-6 text-sm text-slate-500">{formatDate(log.startTime)}</td>
                    <td className="px-8 py-6">
                      <div className="flex gap-2">
                        <span className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase ${log.tabSwitchCount > 2 ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-500'}`}>
                          Tab: {log.tabSwitchCount}
                        </span>
                        <span className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase ${log.fullscreenExitCount > 1 ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-500'}`}>
                          Exit: {log.fullscreenExitCount}
                        </span>
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold border ${
                        log.suspiciousFlag 
                        ? 'bg-red-50 text-red-600 border-red-100' 
                        : 'bg-emerald-50 text-emerald-600 border-emerald-100'
                      }`}>
                        {log.suspiciousFlag ? 'Suspicious' : 'Clean'}
                      </div>
                    </td>
                    <td className="px-8 py-6 text-right">
                      <div className="flex justify-end gap-2 text-right">
                        {log.status === 'STARTED' && (
                          <button 
                            onClick={() => terminateSession(log.id)}
                            className="p-2 hover:bg-red-50 rounded-xl transition-all group"
                            title="Terminate Session"
                          >
                            <Ban className="w-5 h-5 text-slate-300 group-hover:text-red-500" />
                          </button>
                        )}
                        <button 
                          onClick={() => setSelectedLog(log)}
                          className="p-2 hover:bg-slate-100 rounded-xl transition-all"
                        >
                          <Eye className="w-5 h-5 text-slate-400" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AnimatePresence>
        {selectedLog && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSelectedLog(null)} className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" />
            <motion.div initial={{ scale: 0.9, opacity: 0, y: 20 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.9, opacity: 0, y: 20 }} className="relative bg-white w-full max-w-2xl rounded-[40px] p-10 shadow-2xl overflow-y-auto max-h-[85vh]">
              <div className="flex justify-between items-start mb-10">
                <div className="flex items-center gap-4">
                  <div className={`p-4 rounded-3xl ${selectedLog.suspiciousFlag ? 'bg-red-100 text-red-600' : 'bg-indigo-100 text-indigo-600'}`}>
                    {selectedLog.suspiciousFlag ? <ShieldAlert className="w-8 h-8" /> : <ShieldAlert className="w-8 h-8" />}
                  </div>
                  <div>
                    <h2 className="text-2xl font-display font-bold">Violation Report</h2>
                    <p className="text-slate-500">Log ID: {selectedLog.id.slice(0, 8).toUpperCase()}</p>
                  </div>
                </div>
                <button onClick={() => setSelectedLog(null)} className="p-3 bg-slate-50 hover:bg-slate-100 rounded-2xl transition-all"><X className="w-6 h-6" /></button>
              </div>

              <div className="grid grid-cols-2 gap-6 mb-10">
                <div className="bg-slate-50 p-6 rounded-3xl">
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">Student</p>
                  <p className="font-bold flex items-center gap-2 mt-1"><UserIcon className="w-4 h-4 text-indigo-600" />{selectedLog.studentName}</p>
                </div>
                <div className="bg-slate-50 p-6 rounded-3xl">
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">Attempt Period</p>
                  <p className="font-bold flex items-center gap-2 mt-1"><Clock className="w-4 h-4 text-indigo-600" />{formatDate(selectedLog.startTime)}</p>
                </div>
              </div>

              <div className="space-y-4">
                <h4 className="font-bold text-lg mb-4 flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-amber-500" /> Incident Timeline
                </h4>
                {selectedLog.violations?.length > 0 ? (
                  <div className="space-y-3">
                    {selectedLog.violations.map((v: any, i: number) => (
                      <div key={i} className="flex items-center gap-4 p-4 rounded-2xl border border-slate-100 bg-white">
                        <div className={`w-2 h-2 rounded-full ${v.type === 'TAB_SWITCH' ? 'bg-amber-500' : 'bg-red-500'}`} />
                        <div className="flex-1">
                          <p className="font-bold text-sm">{v.type.replace('_', ' ')}</p>
                          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">{new Date(v.timestamp).toLocaleTimeString()}</p>
                        </div>
                        <div className="text-slate-300"><Clock className="w-4 h-4" /></div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-10 border-2 border-dashed border-slate-100 rounded-3xl text-center text-slate-400 italic font-medium">
                    No violations recorded during this session.
                  </div>
                )}
              </div>

              <div className="mt-10 pt-8 border-t border-slate-100 flex gap-4">
                {selectedLog.status === 'STARTED' && (
                  <button 
                    onClick={() => terminateSession(selectedLog.id)}
                    className="flex-1 h-14 bg-red-50 text-red-600 rounded-2xl font-bold flex items-center justify-center gap-2 hover:bg-red-100 transition-all"
                  >
                    <Ban className="w-5 h-5" />
                    Terminate Session
                  </button>
                )}
                <button 
                  onClick={() => setSelectedLog(null)}
                  className="flex-1 h-14 bg-slate-100 text-slate-900 rounded-2xl font-bold hover:bg-slate-200 transition-all"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
