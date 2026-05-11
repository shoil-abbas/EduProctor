import { useState, useEffect } from 'react';
import { collection, onSnapshot, query, where, getCountFromServer } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { 
  Users, 
  ClipboardList, 
  ShieldAlert, 
  Target,
  ArrowUpRight,
  UserCheck,
  Activity,
  ArrowRight
} from 'lucide-react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer
} from 'recharts';
import { motion, AnimatePresence } from 'motion/react';
import { Exam } from '../types';
import { useNavigate } from 'react-router-dom';

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [stats, setStats] = useState({
    totalStudents: 0,
    totalExams: 0,
    activeAttempts: 0,
    totalViolations: 0
  });
  const [activeExamsSummary, setActiveExamsSummary] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Static counts for the top cards (can be periodically refreshed or one-time)
    const fetchStats = async () => {
      try {
        const studentsSnap = await getCountFromServer(query(collection(db, 'users'), where('role', '==', 'STUDENT')));
        const examsSnap = await getCountFromServer(collection(db, 'exams'));
        const activeSnap = await getCountFromServer(query(collection(db, 'attempts'), where('status', '==', 'STARTED')));
        const suspiciousSnap = await getCountFromServer(query(collection(db, 'attempts'), where('suspiciousFlag', '==', true)));

        setStats({
          totalStudents: studentsSnap.data().count,
          totalExams: examsSnap.data().count,
          activeAttempts: activeSnap.data().count,
          totalViolations: suspiciousSnap.data().count
        });
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchStats();
  }, []);

  useEffect(() => {
    // Real-time Active Exams Summary
    const unsubscribeExams = onSnapshot(collection(db, 'exams'), (examsSnap) => {
      const exams = examsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Exam));
      
      const unsubscribeAttempts = onSnapshot(collection(db, 'attempts'), (attemptsSnap) => {
        const statsMap: Record<string, { active: number; flags: number }> = {};
        
        attemptsSnap.docs.forEach(doc => {
          const data = doc.data();
          const eid = data.examId;
          if (!statsMap[eid]) statsMap[eid] = { active: 0, flags: 0 };
          
          if (data.status === 'STARTED') statsMap[eid].active++;
          if (data.suspiciousFlag) statsMap[eid].flags++;
        });

        const summary = exams.map(exam => ({
          id: exam.id,
          name: exam.name,
          activeCount: statsMap[exam.id]?.active || 0,
          flagCount: statsMap[exam.id]?.flags || 0
        })).filter(s => s.activeCount > 0 || s.flagCount > 0);

        setActiveExamsSummary(summary);
      });

      return () => unsubscribeAttempts();
    });

    return () => unsubscribeExams();
  }, []);

  const chartData = [
    { name: 'Mon', attempts: 4 },
    { name: 'Tue', attempts: 8 },
    { name: 'Wed', attempts: 6 },
    { name: 'Thu', attempts: 12 },
    { name: 'Fri', attempts: 15 },
    { name: 'Sat', attempts: 5 },
    { name: 'Sun', attempts: 2 },
  ];

  const StatCard = ({ icon: Icon, label, value, color }: any) => (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm"
    >
      <div className="flex items-center justify-between mb-4">
        <div className={`p-3 rounded-2xl ${color} bg-opacity-10 text-opacity-100`}>
          <Icon className={`w-6 h-6 ${color.replace('bg-', 'text-')}`} />
        </div>
        <div className="flex items-center gap-1 text-emerald-500 font-bold text-xs bg-emerald-50 px-2 py-1 rounded-lg">
          <ArrowUpRight className="w-3 h-3" />
          +12%
        </div>
      </div>
      <p className="text-slate-500 text-sm font-medium">{label}</p>
      <h3 className="text-3xl font-bold mt-1">{value}</h3>
    </motion.div>
  );

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-display font-bold">Admin Console</h1>
        <p className="text-slate-500">System overview and real-time monitoring</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard icon={Users} label="Total Students" value={stats.totalStudents} color="bg-indigo-500" />
        <StatCard icon={ClipboardList} label="Total Exams" value={stats.totalExams} color="bg-purple-500" />
        <StatCard icon={UserCheck} label="Active Attempts" value={stats.activeAttempts} color="bg-blue-500" />
        <StatCard icon={ShieldAlert} label="Suspicious Cases" value={stats.totalViolations} color="bg-amber-500" />
      </div>

      {activeExamsSummary.length > 0 && (
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white p-8 rounded-[32px] border border-slate-100 shadow-sm"
        >
          <div className="flex items-center justify-between mb-8">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 flex items-center justify-center">
                <Activity className="w-6 h-6 text-indigo-600" />
              </div>
              <div>
                <h3 className="font-bold text-xl">Active Exams Summary</h3>
                <p className="text-slate-400 text-sm">Real-time participation and security logs</p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-[10px] font-black text-indigo-600 bg-indigo-50 px-3 py-1 rounded-full uppercase tracking-widest animate-pulse">
              Live Monitor
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="text-slate-400 text-[11px] font-black uppercase tracking-widest border-b border-slate-50">
                  <th className="pb-4 pt-0 px-4">Exam Details</th>
                  <th className="pb-4 pt-0 px-4 text-center">Live Students</th>
                  <th className="pb-4 pt-0 px-4 text-center">Security Status</th>
                  <th className="pb-4 pt-0 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                <AnimatePresence mode="popLayout">
                  {activeExamsSummary.map((item) => (
                    <motion.tr 
                      key={item.id}
                      layout
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="group hover:bg-slate-50 transition-colors"
                    >
                      <td className="py-5 px-4">
                        <div className="font-bold text-slate-900 group-hover:text-indigo-600 transition-colors">{item.name}</div>
                        <div className="text-[10px] text-slate-400 font-mono mt-1 uppercase">ID: {item.id.slice(0, 8)}...</div>
                      </td>
                      <td className="py-5 px-4 text-center">
                        <div className="inline-flex items-center gap-2 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-100">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                          <span className="text-sm font-black text-emerald-700">{item.activeCount} taking</span>
                        </div>
                      </td>
                      <td className="py-5 px-4 text-center">
                        <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border ${
                          item.flagCount > 0 
                            ? 'bg-amber-50 text-amber-600 border-amber-100' 
                            : 'bg-slate-50 text-slate-400 border-slate-100'
                        }`}>
                          <ShieldAlert className={`w-4 h-4 ${item.flagCount > 0 ? 'animate-bounce' : ''}`} />
                          <span className="text-sm font-black">{item.flagCount} flagged</span>
                        </div>
                      </td>
                      <td className="py-5 px-4 text-right">
                        <div className="flex justify-end gap-2">
                          <button 
                            onClick={() => navigate(`/admin/logs?examId=${item.id}&active=true`)}
                            className="p-2 hover:bg-white rounded-lg transition-colors border border-transparent hover:border-slate-200"
                            title="Monitor Session"
                          >
                            <Eye className="w-5 h-5 text-slate-400" />
                          </button>
                          <button 
                            onClick={() => navigate(`/admin/logs?examId=${item.id}`)}
                            className="p-2 hover:bg-white rounded-lg transition-colors border border-transparent hover:border-slate-200"
                            title="Full Logs"
                          >
                            <ArrowRight className="w-5 h-5 text-slate-400" />
                          </button>
                        </div>
                      </td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </tbody>
            </table>
          </div>
        </motion.div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 bg-white p-8 rounded-3xl border border-slate-100 shadow-sm">
          <div className="flex items-center justify-between mb-8">
            <h3 className="font-bold text-lg">Exam Activity</h3>
            <select className="bg-slate-50 border-none rounded-xl text-sm font-medium px-4 py-2 outline-none">
              <option>Last 7 Days</option>
              <option>Last 30 Days</option>
            </select>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                <Tooltip 
                  cursor={{ fill: '#f8fafc' }}
                  contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                />
                <Bar dataKey="attempts" fill="#6366f1" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-gradient-to-br from-indigo-600 to-purple-700 p-8 rounded-3xl text-white shadow-xl relative overflow-hidden">
          <div className="relative z-10">
            <h3 className="font-bold text-xl mb-2">Proctor Status</h3>
            <p className="text-white/80 text-sm mb-8">Automated monitoring is currently active for all sessions.</p>
            
            <div className="space-y-6">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
                  <Target className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs text-white/60 font-bold uppercase tracking-wider">Health</p>
                  <p className="font-bold">System Online</p>
                </div>
              </div>
              
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
                  <ShieldAlert className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs text-white/60 font-bold uppercase tracking-wider">Violations</p>
                  <p className="font-bold">{stats.totalViolations} Flagged Today</p>
                </div>
              </div>
            </div>

            <button className="w-full mt-10 bg-white text-indigo-600 h-12 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-slate-50 transition-all">
              Live Inspector
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>
          
          <div className="absolute top-[-10%] right-[-10%] w-48 h-48 bg-white/10 rounded-full blur-3xl"></div>
          <div className="absolute bottom-[-5%] left-[-5%] w-32 h-32 bg-purple-400/20 rounded-full blur-2xl"></div>
        </div>
      </div>
    </div>
  );
}
