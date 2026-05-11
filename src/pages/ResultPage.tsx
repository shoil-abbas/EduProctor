import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { collection, query, where, getDocs, orderBy, limit } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { Result } from '../types';
import { 
  FileText, 
  Download, 
  Home, 
  Award, 
  CheckCircle2, 
  XCircle, 
  PieChart,
  BarChart3,
  ChevronRight,
  Trophy
} from 'lucide-react';
import { motion } from 'motion/react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatDate } from '../lib/utils';

export default function ResultPage() {
  const { examId } = useParams();
  const { profile } = useAuth();
  const [result, setResult] = useState<Result | null>(null);
  const [rank, setRank] = useState<number | null>(null);
  const [totalAttempts, setTotalAttempts] = useState<number>(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchResultAndRank = async () => {
      if (!examId || !profile?.uid) return;
      try {
        const q = query(
          collection(db, 'results'),
          where('examId', '==', examId),
          where('studentId', '==', profile.uid)
        );
        const snap = await getDocs(q);
        if (!snap.empty) {
          const results = snap.docs.map(d => ({ id: d.id, ...d.data() } as Result));
          // Sort by submittedAt desc and take the first one
          results.sort((a, b) => {
            const timeA = a.submittedAt?.seconds ? a.submittedAt.seconds : new Date(a.submittedAt).getTime();
            const timeB = b.submittedAt?.seconds ? b.submittedAt.seconds : new Date(b.submittedAt).getTime();
            return timeB - timeA;
          });
          const studentResult = results[0];
          setResult(studentResult);

          // Calculate Rank
          const allResultsSnap = await getDocs(query(collection(db, 'results'), where('examId', '==', examId)));
          const allResults = allResultsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Result));
          
          // Filter to get only the best result per student for ranking
          const bestResultsMap: Record<string, Result> = {};
          allResults.forEach(r => {
            if (!bestResultsMap[r.studentId] || r.score > bestResultsMap[r.studentId].score) {
              bestResultsMap[r.studentId] = r;
            }
          });

          const rankedResults = Object.values(bestResultsMap).sort((a, b) => {
            if (b.score !== a.score) return b.score - a.score;
            // Tie break: earlier submission is better
            const timeA = a.submittedAt?.seconds ? a.submittedAt.seconds : new Date(a.submittedAt).getTime();
            const timeB = b.submittedAt?.seconds ? b.submittedAt.seconds : new Date(b.submittedAt).getTime();
            return timeA - timeB;
          });

          const studentRank = rankedResults.findIndex(r => r.studentId === profile.uid) + 1;
          setRank(studentRank);
          setTotalAttempts(rankedResults.length);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchResultAndRank();
  }, [examId, profile?.uid]);

  const downloadPDF = () => {
    if (!result || !profile) return;
    const doc = new jsPDF();
    
    // Header
    doc.setFontSize(22);
    doc.text('EduProctor - Examination Result', 105, 20, { align: 'center' });
    
    doc.setFontSize(12);
    doc.text(`Student Name: ${profile.name}`, 20, 40);
    doc.text(`Exam Name: ${result.examName}`, 20, 50);
    doc.text(`Date: ${formatDate(result.submittedAt)}`, 20, 60);

    // Summary Table
    autoTable(doc, {
      startY: 70,
      head: [['Metric', 'Value']],
      body: [
        ['Total Questions', result.totalQuestions],
        ['Correct Answers', result.correctAnswers],
        ['Wrong Answers', result.wrongAnswers],
        ['Total Score', `${result.score} / ${result.totalMarks || result.totalQuestions}`],
        ['Percentage', `${result.percentage.toFixed(1)}%`],
        ['Status', result.percentage >= 40 ? 'PASSED' : 'FAILED']
      ],
      theme: 'striped',
      headStyles: { fillColor: [99, 102, 241] }
    });

    doc.save(`${result.examName}_Result.pdf`);
  };

  if (loading) return <div className="flex justify-center py-20"><div className="animate-spin rounded-full h-12 w-12 border-4 border-indigo-200 border-t-indigo-600"></div></div>;

  if (!result) return (
    <div className="text-center py-20 bg-white rounded-3xl border border-slate-100 shadow-sm">
      <FileText className="w-16 h-16 text-slate-200 mx-auto mb-6" />
      <h2 className="text-2xl font-bold mb-2">No Result Found</h2>
      <p className="text-slate-500 mb-8">We couldn't find a result for this exam.</p>
      <Link to="/dashboard" className="bg-indigo-600 text-white px-8 py-3 rounded-xl font-bold inline-flex items-center gap-2">
        <Home className="w-4 h-4" /> Go to Dashboard
      </Link>
    </div>
  );

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold">Assessment Summary</h1>
          <p className="text-slate-500">Detailed performance analysis for {result.examName}</p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={downloadPDF}
            className="bg-white text-slate-900 border border-slate-200 px-6 py-3 rounded-2xl flex items-center gap-2 font-bold shadow-sm hover:bg-slate-50 transition-all"
          >
            <Download className="w-5 h-5" />
            Download PDF
          </button>
          <Link
            to="/dashboard"
            className="bg-indigo-600 text-white px-6 py-3 rounded-2xl flex items-center gap-2 font-bold shadow-lg hover:bg-indigo-700 transition-all"
          >
            <Home className="w-5 h-5" />
            Finish
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        <motion.div 
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
          className="col-span-1 md:col-span-2 bg-white p-10 rounded-[40px] shadow-sm border border-slate-100 relative overflow-hidden"
        >
          <div className="relative z-10">
            <div className={`w-16 h-16 rounded-2xl flex items-center justify-center mb-8 shadow-inner ${result.percentage >= 40 ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}>
              <Award className="w-10 h-10" />
            </div>
            <h2 className="text-5xl font-display font-black mb-2">
              {result.percentage.toFixed(1)}%
            </h2>
            <p className="text-xl font-bold text-slate-400 mb-10 flex items-center gap-2">
              Final Score: <span className="text-slate-900">{result.score}</span> / {result.totalMarks || result.totalQuestions || 100} Marks
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-8 border-t border-slate-100 pt-10">
              <div className="col-span-1">
                <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">Total Qs</p>
                <div className="flex items-center gap-2 font-bold text-lg">
                  <PieChart className="w-4 h-4 text-indigo-400" />
                  {result.totalQuestions}
                </div>
              </div>
              <div className="col-span-1">
                <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">Correct</p>
                <div className="flex items-center gap-2 font-bold text-lg text-emerald-500">
                  <CheckCircle2 className="w-4 h-4" />
                  {result.correctAnswers}
                </div>
              </div>
              <div className="col-span-1">
                <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">Incorrect</p>
                <div className="flex items-center gap-2 font-bold text-lg text-red-400">
                  <XCircle className="w-4 h-4" />
                  {result.wrongAnswers}
                </div>
              </div>
              <div className="col-span-1">
                <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">Rank</p>
                <div className="flex items-center gap-2 font-bold text-lg text-amber-500">
                  <Award className="w-4 h-4" />
                  #{rank} <span className="text-[10px] text-slate-300 font-normal">/ {totalAttempts}</span>
                </div>
              </div>
            </div>
          </div>
          
          <div className={`absolute top-[-10%] right-[-10%] w-64 h-64 rounded-full blur-[100px] ${result.percentage >= 40 ? 'bg-emerald-400/20' : 'bg-red-400/20'}`} />
        </motion.div>

        <div className="space-y-8">
          <div className="bg-slate-900 text-white p-8 rounded-[40px] shadow-xl">
            <h3 className="font-bold text-lg mb-4 flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-indigo-400" /> Status
            </h3>
            <div className={`text-4xl font-black mb-4 ${result.percentage >= 40 ? 'text-emerald-400' : 'text-red-400'}`}>
              {result.percentage >= 40 ? 'QUALIFIED' : 'NOT QUALIFIED'}
            </div>
            <p className="text-white/60 text-sm leading-relaxed mb-6">
              Based on the institutional threshold of 40%, you have {result.percentage >= 40 ? 'successfully passed' : 'failed to clear'} this assessment.
            </p>
            <div className="flex items-center gap-4 p-4 bg-white/5 rounded-2xl border border-white/10">
              <Trophy className="w-8 h-8 text-amber-400" />
              <div>
                <p className="text-[10px] font-bold text-white/40 uppercase tracking-widest">Global Rank</p>
                <p className="text-xl font-bold">#{rank} <span className="text-sm font-normal text-white/40">of {totalAttempts}</span></p>
              </div>
            </div>
          </div>

          <div className="bg-white p-8 rounded-[40px] border border-slate-100 shadow-sm overflow-hidden relative group cursor-pointer">
            <h3 className="font-bold text-slate-900 mb-2">Review Answers</h3>
            <p className="text-slate-500 text-sm mb-4">Check detailed analysis of each question and option chose.</p>
            <div className="flex items-center text-indigo-600 font-bold text-sm gap-1 group-hover:gap-2 transition-all">
              Coming soon <ChevronRight className="w-4 h-4" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
