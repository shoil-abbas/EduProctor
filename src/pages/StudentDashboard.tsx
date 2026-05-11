import { useState, useEffect } from 'react';
import { collection, query, getDocs, where, orderBy } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { Exam, Result } from '../types';
import { 
  ClipboardList, 
  Play, 
  CheckCircle, 
  History, 
  Clock, 
  Award,
  ChevronRight,
  TrendingUp,
  AlertCircle,
  Trophy
} from 'lucide-react';
import { motion } from 'motion/react';
import { Link } from 'react-router-dom';
import { formatDate, cn } from '../lib/utils';

export default function StudentDashboard() {
  const [availableExams, setAvailableExams] = useState<Exam[]>([]);
  const [examHistory, setExamHistory] = useState<Result[]>([]);
  const [activeAttempt, setActiveAttempt] = useState<{ examId: string, examName: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const { profile } = useAuth();

  useEffect(() => {
    const fetchData = async () => {
      try {
        if (!profile?.uid) return;

        // 1. Fetch student's attempts to know which exams they accessed/taking
        const attemptsSnap = await getDocs(query(
          collection(db, 'attempts'),
          where('studentId', '==', profile.uid)
        ));
        const attemptsData = attemptsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        const accessedExamIds = Array.from(new Set(attemptsData.map(d => d.examId)));

        // Identify active/resumable attempts (anything not submitted)
        const active = attemptsData.find(a => a.status === 'STARTED' || a.status === 'WAITING');
        
        // Identify exams starting soon (within waiting window)
        const allExamsSnap = await getDocs(query(collection(db, 'exams')));
        const allExams = allExamsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Exam));
        
        const now = new Date();
        const startingSoon = allExams.find(e => {
          if (!e.startTime) return false;
          const start = new Date(e.startTime);
          // If it's starting in the next 15 mins or already started but end time hasn't passed
          const diffMins = (start.getTime() - now.getTime()) / 60000;
          return diffMins > 0 && diffMins <= 15;
        });

        if (accessedExamIds.length === 0 && !startingSoon) {
          setAvailableExams(allExams); // Show all if none accessed yet
          setExamHistory([]);
          setLoading(false);
          return;
        }

        const accessedExams = allExams.filter(exam => accessedExamIds.includes(exam.id));
        
        // If there's an active attempt, find its name for the banner
        if (active) {
          const activeExam = allExams.find(e => e.id === active.examId);
          if (activeExam) {
            setActiveAttempt({ examId: active.examId, examName: activeExam.name });
          }
        } else if (startingSoon) {
          // If no active attempt but one is starting soon, show it as active/waiting
          setActiveAttempt({ examId: startingSoon.id, examName: startingSoon.name });
        }

        // 3. Fetch student's results
        const resultsSnap = await getDocs(query(
          collection(db, 'results'), 
          where('studentId', '==', profile.uid)
        ));
        const history = resultsSnap.docs
          .map(d => ({ id: d.id, ...d.data() } as Result))
          .sort((a, b) => {
            const timeA = a.submittedAt?.seconds ? a.submittedAt.seconds : new Date(a.submittedAt).getTime();
            const timeB = b.submittedAt?.seconds ? b.submittedAt.seconds : new Date(b.submittedAt).getTime();
            return timeB - timeA;
          });
        
        // 4. Filter out already taken exams
        const completedIds = new Set(history.map(r => r.examId));
        const available = allExams.filter(e => !completedIds.has(e.id));
        
        setAvailableExams(available);
        setExamHistory(history);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    if (profile?.uid) fetchData();
  }, [profile?.uid]);

  const isInProgress = (examId: string) => {
    return activeAttempt?.examId === examId;
  };

  return (
    <div className="space-y-12">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h1 className="text-3xl font-display font-bold">Welcome, {profile?.name}</h1>
          <p className="text-slate-500">Ready for your assessments today?</p>
        </div>
        
        {activeAttempt && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex items-center gap-4 bg-amber-50 border border-amber-200 p-4 rounded-2xl shadow-sm"
          >
            <div className="w-10 h-10 rounded-xl bg-amber-500 flex items-center justify-center text-white shrink-0">
              <Clock className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <p className="text-xs font-bold text-amber-700 uppercase tracking-widest">Active Session</p>
              <h3 className="font-bold text-slate-900 truncate max-w-[150px]">{activeAttempt.examName}</h3>
            </div>
            <Link 
              to={`/exam/${activeAttempt.examId}`}
              className="bg-amber-500 hover:bg-amber-600 text-white px-5 py-2 rounded-xl text-sm font-bold transition-all shadow-md shadow-amber-200"
            >
              Resume
            </Link>
          </motion.div>
        )}
      </div>

      {examHistory.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-gradient-to-br from-indigo-500 to-indigo-600 p-6 rounded-3xl text-white shadow-lg overflow-hidden relative">
            <TrendingUp className="absolute right-[-10px] top-[-10px] w-32 h-32 text-white/10" />
            <p className="text-white/60 text-xs font-bold uppercase tracking-widest mb-1">Average Score</p>
            <h3 className="text-3xl font-bold">
              {(examHistory.reduce((acc, r) => acc + r.percentage, 0) / examHistory.length).toFixed(1)}%
            </h3>
          </div>
          <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
            <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mb-1">Exams Completed</p>
            <h3 className="text-3xl font-bold">{examHistory.length}</h3>
          </div>
          <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
            <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mb-1">Available Tasks</p>
            <h3 className="text-3xl font-bold">{availableExams.length}</h3>
          </div>
        </div>
      )}

      {/* Available Exams */}
      <section className="space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-1.5 h-6 bg-indigo-600 rounded-full" />
          <h2 className="text-xl font-bold">Available Examinations</h2>
        </div>
        
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {loading ? (
            Array(3).fill(0).map((_, i) => <div key={i} className="bg-slate-200 animate-pulse h-48 rounded-3xl" />)
          ) : availableExams.length === 0 ? (
            <div className="col-span-full py-20 bg-white rounded-3xl border border-slate-100 flex flex-col items-center justify-center text-slate-500">
              <CheckCircle className="w-12 h-12 mb-4 text-emerald-500" />
              <p>You have completed all pending examinations!</p>
            </div>
          ) : (
            availableExams.map((exam) => (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                key={exam.id}
                className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm hover:shadow-xl transition-all group"
              >
                <div className="flex justify-between items-start mb-6">
                  <div className="w-12 h-12 bg-indigo-50 rounded-2xl flex items-center justify-center text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white transition-all">
                    <ClipboardList className="w-6 h-6" />
                  </div>
                  <div className="bg-slate-100 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider text-slate-600">
                    Active
                  </div>
                </div>
                
                <h3 className="font-bold text-lg mb-4">{exam.name}</h3>
                
                <div className="flex items-center gap-4 text-xs text-slate-500 mb-6">
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    {exam.duration} mins
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5" />
                    {exam.totalMarks} Marks
                  </div>
                </div>

                <Link
                  to={`/exam/${exam.id}`}
                  className={cn(
                    "w-full h-11 rounded-xl flex items-center justify-center gap-2 font-bold transition-all text-sm shadow-md",
                    isInProgress(exam.id)
                      ? "bg-amber-500 text-white hover:bg-amber-600 shadow-amber-200"
                      : "bg-indigo-600 text-white hover:bg-indigo-700 shadow-indigo-200"
                  )}
                >
                  <Play className={cn("w-4 h-4 fill-white", isInProgress(exam.id) && "animate-pulse")} />
                  {isInProgress(exam.id) ? "Resume Assessment" : "Begin Assessment"}
                </Link>
              </motion.div>
            ))
          )}
        </div>
      </section>

      {/* History */}
      <section className="space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-1.5 h-6 bg-slate-300 rounded-full" />
          <h2 className="text-xl font-bold">Assessment History</h2>
        </div>
        
        <div className="bg-white rounded-3xl border border-slate-100 overflow-hidden shadow-sm">
          {examHistory.length === 0 ? (
            <div className="p-12 text-center text-slate-500 flex flex-col items-center">
              <History className="w-10 h-10 mb-4 opacity-20" />
              <p>No past exam records found.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-50 border-b border-slate-100">
                  <tr>
                    <th className="px-8 py-5 text-xs font-bold text-slate-400 uppercase tracking-widest">Exam Name</th>
                    <th className="px-8 py-5 text-xs font-bold text-slate-400 uppercase tracking-widest">Date</th>
                    <th className="px-8 py-5 text-xs font-bold text-slate-400 uppercase tracking-widest">Score</th>
                    <th className="px-8 py-5 text-xs font-bold text-slate-400 uppercase tracking-widest">Result</th>
                    <th className="px-8 py-5 text-xs font-bold text-slate-400 uppercase tracking-widest"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {examHistory.map((res) => (
                    <tr key={res.id} className="hover:bg-slate-50 transition-colors group">
                      <td className="px-8 py-6 font-bold">{res.examName}</td>
                      <td className="px-8 py-6 text-sm text-slate-500">{formatDate(res.submittedAt)}</td>
                      <td className="px-8 py-6">
                        <span className="font-mono font-bold">{res.score}</span>
                        <span className="text-slate-400 text-xs ml-1">/{res.totalMarks || '-'}</span>
                      </td>
                      <td className="px-8 py-6">
                        <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold ${
                          res.percentage >= 40 ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'
                        }`}>
                          {res.percentage.toFixed(1)}%
                          {res.percentage >= 40 ? <TrendingUp className="w-3 h-3" /> : <AlertCircle className="w-3 h-3" />}
                        </div>
                      </td>
                      <td className="px-8 py-6 text-right">
                        <div className="flex justify-end gap-2">
                          <Link 
                            to={`/leaderboard/${res.examId}`}
                            className="p-2 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-indigo-600 transition-all opacity-0 group-hover:opacity-100"
                            title="View Leaderboard"
                          >
                            <Trophy className="w-5 h-5" />
                          </Link>
                          <Link 
                            to={`/results/${res.examId}`}
                            className="p-2 hover:bg-indigo-50 rounded-lg text-indigo-600 transition-all opacity-0 group-hover:opacity-100"
                            title="View Result"
                          >
                            <ChevronRight className="w-5 h-5" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
