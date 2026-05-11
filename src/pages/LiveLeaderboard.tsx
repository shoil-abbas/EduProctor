import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { collection, query, where, onSnapshot, doc, getDoc, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { ProctorLog, Exam } from '../types';
import { 
  Trophy, 
  Users, 
  Clock, 
  ChevronLeft, 
  Trophy as TrophyIcon, 
  Medal,
  Timer,
  Zap
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';

export default function LiveLeaderboard() {
  const { examId } = useParams();
  const [exam, setExam] = useState<Exam | null>(null);
  const [questionCount, setQuestionCount] = useState(0);
  const [attempts, setAttempts] = useState<ProctorLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!examId) return;

    // Fetch exam details and question count
    const fetchExamData = async () => {
      const examSnap = await getDoc(doc(db, 'exams', examId));
      if (examSnap.exists()) {
        setExam({ id: examSnap.id, ...examSnap.data() } as Exam);
      }
      
      const qSnap = await getDocs(collection(db, 'exams', examId, 'questions'));
      setQuestionCount(qSnap.size);
    };
    fetchExamData();

    // Live subscription to attempts
    const q = query(collection(db, 'attempts'), where('examId', '==', examId));
    const unsubscribe = onSnapshot(q, (snap) => {
      const data = snap.docs.map(d => ({ id: d.id, ...d.data() } as ProctorLog));
      
      // Sort logic for leaderboard:
      // 1. Higher score first
      // 2. Fewer violations if score is same
      // 3. Faster total time if everything else is same
      const sorted = data.sort((a, b) => {
        if ((b.score || 0) !== (a.score || 0)) return (b.score || 0) - (a.score || 0);
        const violationsA = a.tabSwitchCount + a.fullscreenExitCount;
        const violationsB = b.tabSwitchCount + b.fullscreenExitCount;
        if (violationsA !== violationsB) return violationsA - violationsB;
        
        const totalTimeA = Object.values(a.questionTimes || {}).reduce((sum, t) => (sum as number) + (t as number), 0) as number;
        const totalTimeB = Object.values(b.questionTimes || {}).reduce((sum, t) => (sum as number) + (t as number), 0) as number;
        return totalTimeA - totalTimeB;
      });

      setAttempts(sorted);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [examId]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-indigo-200 border-t-indigo-600 mb-4"></div>
        <p className="text-slate-500 font-medium">Syncing live scores...</p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-20">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link to="/dashboard" className="p-2 hover:bg-slate-100 rounded-xl transition-colors">
            <ChevronLeft className="w-6 h-6 text-slate-400" />
          </Link>
          <div>
            <h1 className="text-3xl font-display font-bold text-slate-900 flex items-center gap-3">
              <Zap className="w-8 h-8 text-amber-500 fill-amber-500" /> Live Leaderboard
            </h1>
            <p className="text-slate-500 font-medium">{exam?.name} • {attempts.length} Participants</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Top 3 Stats */}
        {attempts.slice(0, 3).map((attempt, idx) => (
          <motion.div
            key={attempt.id}
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: idx * 0.1 }}
            className={cn(
              "p-8 rounded-[40px] relative overflow-hidden flex flex-col items-center text-center shadow-xl border-t-4",
              idx === 0 ? "bg-amber-50 border-amber-400 scale-105 z-10" : 
              idx === 1 ? "bg-slate-50 border-slate-300" : "bg-orange-50 border-orange-300"
            )}
          >
            <div className={cn(
              "w-16 h-16 rounded-3xl flex items-center justify-center mb-6 shadow-lg",
              idx === 0 ? "bg-amber-400 text-white" : 
              idx === 1 ? "bg-slate-300 text-slate-600" : "bg-orange-400 text-white"
            )}>
              {idx === 0 ? <TrophyIcon className="w-10 h-10" /> : <Medal className="w-8 h-8" />}
            </div>
            <p className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">Rank #{idx + 1}</p>
            <h3 className="text-xl font-bold text-slate-900 mb-4 truncate w-full">{attempt.studentName}</h3>
            <div className="text-4xl font-black text-slate-900 mb-1">{attempt.score || 0}</div>
            <p className="text-xs font-bold text-slate-400 uppercase tracking-widest leading-none">Points</p>
            
            <div className="absolute top-2 right-4 flex items-center gap-1 text-[10px] font-bold text-slate-400">
               <Clock className="w-3 h-3" />
               {Object.values(attempt.questionTimes || {}).reduce((s, t) => (s as number) + (t as number), 0) as number}s
            </div>
          </motion.div>
        ))}
      </div>

      <div className="bg-white rounded-[40px] shadow-sm border border-slate-100 overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50/50">
              <th className="px-8 py-5 text-xs font-bold text-slate-400 uppercase tracking-widest">Rank</th>
              <th className="px-8 py-5 text-xs font-bold text-slate-400 uppercase tracking-widest">Student</th>
              <th className="px-8 py-5 text-xs font-bold text-slate-400 uppercase tracking-widest text-center">Score</th>
              <th className="px-8 py-5 text-xs font-bold text-slate-400 uppercase tracking-widest text-center">Progress</th>
              <th className="px-8 py-5 text-xs font-bold text-slate-400 uppercase tracking-widest text-center">Efficiency</th>
              <th className="px-8 py-5 text-xs font-bold text-slate-400 uppercase tracking-widest text-right">Last Update</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            <AnimatePresence>
              {attempts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-8 py-20 text-center text-slate-400">
                    <Users className="w-12 h-12 mx-auto mb-4 opacity-20" />
                    No participants have started yet.
                  </td>
                </tr>
              ) : (
                attempts.map((attempt, idx) => {
                  const totalTime = Object.values(attempt.questionTimes || {}).reduce((s, t) => (s as number) + (t as number), 0) as number;
                  const progress = questionCount > 0 ? ((attempt.currentQuestionIdx || 0) / questionCount) * 100 : 0;
                  
                  return (
                    <motion.tr
                      key={attempt.id}
                      layout
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className={cn(
                        "group hover:bg-slate-50/50 transition-colors",
                        attempt.status === 'SUBMITTED' ? "opacity-75" : ""
                      )}
                    >
                      <td className="px-8 py-5">
                        <div className={cn(
                          "w-8 h-8 rounded-lg flex items-center justify-center font-bold text-sm",
                          idx < 3 ? "bg-indigo-50 text-indigo-600" : "text-slate-400"
                        )}>
                          #{idx + 1}
                        </div>
                      </td>
                      <td className="px-8 py-5">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 font-bold">
                            {attempt.studentName?.charAt(0)}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900 flex items-center gap-2">
                              {attempt.studentName}
                              {attempt.status === 'SUBMITTED' && <Medal className="w-3 h-3 text-emerald-500" />}
                            </div>
                            <div className="text-xs text-slate-400 font-medium">
                              {attempt.status === 'STARTED' ? '📝 In Progress' : '✅ Completed'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-8 py-5 text-center">
                        <span className="text-lg font-black text-slate-900">{attempt.score || 0}</span>
                      </td>
                      <td className="px-8 py-5">
                        <div className="flex flex-col items-center gap-1.5 min-w-[120px]">
                          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <motion.div 
                              initial={{ width: 0 }}
                              animate={{ width: `${Math.min(100, progress)}%` }}
                              className="h-full bg-indigo-500 rounded-full"
                            />
                          </div>
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter">
                            Qs Attempted: {attempt.currentQuestionIdx || 0} / {questionCount}
                          </span>
                        </div>
                      </td>
                      <td className="px-8 py-5 text-center">
                        <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-100 rounded-full text-slate-600 font-bold text-xs">
                          <Timer className="w-3 h-3" />
                          {totalTime}s
                        </div>
                      </td>
                      <td className="px-8 py-5 text-right">
                        <span className="text-xs font-bold text-slate-400">
                          {attempt.lastSavedAt ? 'Active Now' : 'Pending...'}
                        </span>
                      </td>
                    </motion.tr>
                  );
                })
              )}
            </AnimatePresence>
          </tbody>
        </table>
      </div>
    </div>
  );
}
