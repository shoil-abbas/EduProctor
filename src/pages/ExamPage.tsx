import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { 
  collection, doc, getDoc, getDocs, setDoc, updateDoc, 
  serverTimestamp, addDoc, onSnapshot, query, where,
  arrayUnion, increment, limit 
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { Exam, Question, ProctorLog } from '../types';
import { 
  Clock, 
  ChevronLeft, 
  ChevronRight, 
  Send, 
  ShieldAlert, 
  Maximize,
  AlertTriangle,
  Timer,
  Award,
  ClipboardList,
  CheckCircle,
  Trophy,
  Zap,
  Medal,
  Search,
  ArrowDownNarrowWide,
  Ban
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { format } from 'date-fns';

export default function ExamPage() {
  const { examId } = useParams();
  const navigate = useNavigate();
  const { profile } = useAuth();
  
  const [exam, setExam] = useState<Exam | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [markedForReview, setMarkedForReview] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [examStatus, setExamStatus] = useState<'UPCOMING' | 'ONGOING' | 'ENDED'>('ONGOING');
  const [timeLeftToStart, setTimeLeftToStart] = useState<number | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  
  const [timeLeft, setTimeLeft] = useState(0);
  const [questionTimeLeft, setQuestionTimeLeft] = useState(0);
  const [isExamStarted, setIsExamStarted] = useState(false);
  const [isCurrentQuestionSubmitted, setIsCurrentQuestionSubmitted] = useState(false);
  const [shuffledOptions, setShuffledOptions] = useState<Record<string, {key: string, value: string}[]>>({});
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [violations, setViolations] = useState({ tabSwitches: 0, fullscreenExits: 0 });
  const [showWarning, setShowWarning] = useState<string | null>(null);
  
  const [isTerminated, setIsTerminated] = useState(false);
  const [terminationReason, setTerminationReason] = useState('');
  
  const timerRef = useRef<NodeJS.Timeout|null>(null);
  const autoSaveRef = useRef<NodeJS.Timeout|null>(null);
  const setupInitiated = useRef(false);
  const submitting = useRef(false);
  const processingRef = useRef<{ idx: number; timestamp: number } | null>(null);

  // 0. Upcoming Countdown
  useEffect(() => {
    if (examStatus === 'UPCOMING' && timeLeftToStart !== null && timeLeftToStart > 0) {
      const timer = setInterval(() => {
        setTimeLeftToStart(prev => {
          if (prev !== null && prev <= 1) {
            setExamStatus('ONGOING');
            // Re-setup the exam for ongoing status
            setupInitiated.current = false;
            setRefreshKey(k => k + 1);
            return 0;
          }
          return prev !== null ? prev - 1 : null;
        });
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [examStatus, timeLeftToStart]);

  // 0.1 Termination Listener
  useEffect(() => {
    if (!attemptId) return;
    const unsubscribe = onSnapshot(doc(db, 'attempts', attemptId), (docSnap) => {
      const data = docSnap.data();
      if (data?.status === 'TERMINATED') {
        setIsTerminated(true);
        setTerminationReason(data.terminationReason || 'Administrative Intervention');
        setIsExamStarted(false);
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
      }
    });
    return () => unsubscribe();
  }, [attemptId]);

  // 1. Initial Load
  useEffect(() => {
    const startExamSetup = async () => {
      if (!examId || !profile?.uid || setupInitiated.current) return;
      setupInitiated.current = true;
      setLoading(true);
      
      try {
        const examSnap = await getDoc(doc(db, 'exams', examId));
        if (!examSnap.exists()) throw new Error('Exam not found');
        const examData = examSnap.data() as Exam;
        
        const now = new Date();
        const start = examData.startTime ? new Date(examData.startTime) : null;
        const end = examData.endTime ? new Date(examData.endTime) : null;

        if (start && now < start) {
          setExamStatus('UPCOMING');
          setExam(examData);
          setTimeLeftToStart(Math.floor((start.getTime() - now.getTime()) / 1000));
          
          // Check for existing WAITING attempt
          const qWaiting = query(
            collection(db, 'attempts'),
            where('studentId', '==', profile.uid),
            where('examId', '==', examId),
            limit(1)
          );
          const waitingSnap = await getDocs(qWaiting);
          if (waitingSnap.empty) {
            await addDoc(collection(db, 'attempts'), {
              studentId: profile.uid,
              studentName: profile.name,
              examId,
              examName: examData.name,
              status: 'WAITING',
              createdAt: serverTimestamp()
            });
          }
          
          setLoading(false);
          return;
        }

        if (end && now > end) {
          setExamStatus('ENDED');
          setExam(examData);
          setLoading(false);
          return;
        }

        setExam(examData);
        setTimeLeft(examData.duration * 60);

        const qSnap = await getDocs(collection(db, 'exams', examId, 'questions'));
        const qs = qSnap.docs.map(d => ({ id: d.id, ...d.data() } as Question));
        
        if (qs.length === 0) {
          toast.error('This exam has no questions.');
          navigate('/dashboard');
          return;
        }

        setQuestions(qs);

        // Handle option shuffling
        const newShuffled: Record<string, {key: string, value: string}[]> = {};
        qs.forEach(q => {
          const optionsArray = Object.entries(q.options).map(([key, value]) => ({ key, value }));
          if (examData.shuffleOptions) {
            newShuffled[q.id] = optionsArray.sort(() => Math.random() - 0.5);
          } else {
            newShuffled[q.id] = optionsArray;
          }
        });
        setShuffledOptions(newShuffled);

        // Handle per-question timing
        if (examData.timePerQuestion && examData.timePerQuestion > 0) {
          setQuestionTimeLeft(examData.timePerQuestion);
        } else {
          const durationPerQ = Math.floor((examData.duration * 60) / qs.length);
          setQuestionTimeLeft(durationPerQ);
        }

        // Check for existing attempt
        const qExisting = query(
          collection(db, 'attempts'), 
          where('studentId', '==', profile.uid),
          where('examId', '==', examId),
          limit(1)
        );
        const existingDocs = await getDocs(qExisting);

        if (!existingDocs.empty) {
          const attemptDoc = existingDocs.docs[0];
          const attemptData = attemptDoc.data() as any;
          
          if (attemptData.status === 'WAITING') {
             // Upgrade to STARTED
             await updateDoc(doc(db, 'attempts', attemptDoc.id), {
               status: 'STARTED',
               startTime: serverTimestamp(),
               tabSwitchCount: 0,
               fullscreenExitCount: 0,
               suspiciousFlag: false,
               violations: [],
               currentQuestionIdx: 0,
               score: 0,
               answers: {},
               questionTimes: {}
             });
             setAttemptId(attemptDoc.id);
             setLoading(false);
             return;
          }

          if (attemptData.status !== 'STARTED') {
            toast.success("You have already submitted this exam.");
            navigate(`/results/${examId}`);
            return;
          }

          setAttemptId(attemptDoc.id);
          setAnswers(attemptData.answers || {});
          setCurrentIdx(attemptData.currentQuestionIdx || 0);
          
          // Calculate remaining time
          const startTs = attemptData.startTime?.toDate?.() || (attemptData.startTime as any);
          if (startTs) {
            const startMillis = typeof startTs === 'object' && 'seconds' in startTs 
              ? startTs.seconds * 1000 
              : new Date(startTs).getTime();
              
            const elapsed = Math.floor((new Date().getTime() - startMillis) / 1000);
            const remaining = (examData.duration * 60) - elapsed;
            
            if (remaining <= 0) {
              // Time has passed while user was away
              setIsExamStarted(false);
              setTimeLeft(0);
              setLoading(false);
              return;
            }
            setTimeLeft(remaining);
          }
          
          setLoading(false);
          return;
        }

        // Create attempt log
        const logRef = await addDoc(collection(db, 'attempts'), {
          studentId: profile.uid,
          studentName: profile.name,
          examId,
          examName: examData.name,
          startTime: serverTimestamp(),
          status: 'STARTED',
          tabSwitchCount: 0,
          fullscreenExitCount: 0,
          suspiciousFlag: false,
          violations: [],
          currentQuestionIdx: 0,
          score: 0,
          answers: {},
          questionTimes: {}
        });
        setAttemptId(logRef.id);
        setLoading(false);
      } catch (err: any) {
        toast.error(err.message);
        navigate('/dashboard');
      } finally {
        setLoading(false);
      }
    };
    startExamSetup();
  }, [examId, profile, refreshKey]);

  // 2. Proctoring Logic
  useEffect(() => {
    if (!isExamStarted || !attemptId) return;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        addViolation('TAB_SWITCH');
      }
    };

    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) {
        addViolation('FULLSCREEN_EXIT');
      }
    };

    const addViolation = async (type: string) => {
      if (!attemptId) return;

      const message = type === 'TAB_SWITCH' 
        ? 'Tab switch detected! This incident has been logged.' 
        : 'Fullscreen exit detected!';
      
      setShowWarning(message);
      
      setViolations(prev => {
        const next = {
          tabSwitches: type === 'TAB_SWITCH' ? prev.tabSwitches + 1 : prev.tabSwitches,
          fullscreenExits: type === 'FULLSCREEN_EXIT' ? prev.fullscreenExits + 1 : prev.fullscreenExits
        };
        
        let tabThreshold = 5;
        let exitThreshold = 3;

        if (exam?.strictnessLevel === 'STRICT') {
          tabThreshold = 2;
          exitThreshold = 1;
        } else if (exam?.strictnessLevel === 'ULTRA') {
          tabThreshold = 0;
          exitThreshold = 0;
        }

        if (next.tabSwitches > tabThreshold || next.fullscreenExits > exitThreshold) {
          toast.error("Suspicious activity threshold exceeded. Auto-submitting...");
          handleSubmit();
        }
        
        return next;
      });

      try {
        const updateData: any = {
          violations: arrayUnion({ type, timestamp: new Date().toISOString() }),
          suspiciousFlag: true
        };
        
        if (type === 'TAB_SWITCH') {
          updateData.tabSwitchCount = increment(1);
        } else {
          updateData.fullscreenExitCount = increment(1);
        }

        await updateDoc(doc(db, 'attempts', attemptId), updateData);
      } catch (err) {
        console.error("Failed to log violation:", err);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    
    // Disable right click, copy, paste
    const preventAction = (e: Event) => e.preventDefault();
    document.addEventListener('contextmenu', preventAction);
    document.addEventListener('copy', preventAction);
    document.addEventListener('paste', preventAction);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('contextmenu', preventAction);
      document.removeEventListener('copy', preventAction);
      document.removeEventListener('paste', preventAction);
    };
  }, [isExamStarted, attemptId]);

  // 3. Exam Handlers
  const handleSubmit = useCallback(async () => {
    if (!isExamStarted || !attemptId || !exam || submitting.current) return;
    submitting.current = true;
    setIsExamStarted(false); // Stop timer
    setLoading(true);
    
    try {
      if (document.fullscreenElement) {
        document.exitFullscreen();
      }

      // Calculate score precisely from final answers state
      let correct = 0;
      let wrong = 0;
      
      questions.forEach(q => {
        if (answers[q.id] === q.correctOption) {
          correct++;
        } else if (answers[q.id]) {
          wrong++;
        }
      });
      
      const preciseScore = (correct / questions.length) * exam.totalMarks;
      const percentage = (preciseScore / exam.totalMarks) * 100;
      
      // Save Result
      await addDoc(collection(db, 'results'), {
        studentId: profile?.uid,
        studentName: profile?.name,
        examId,
        examName: exam.name,
        score: Math.round(preciseScore * 100) / 100,
        totalQuestions: questions.length,
        correctAnswers: correct,
        wrongAnswers: wrong,
        percentage: Math.round(percentage * 100) / 100,
        totalMarks: exam.totalMarks,
        unanswered: questions.length - (correct + wrong),
        submittedAt: serverTimestamp()
      });
      
      // Update Attempt
      await updateDoc(doc(db, 'attempts', attemptId), {
        status: timeLeft === 0 ? 'AUTO_SUBMITTED' : 'SUBMITTED',
        endTime: serverTimestamp(),
        finalScore: Math.round(preciseScore * 100) / 100,
        currentQuestionIdx: questions.length
      });
      
      toast.success('Exam submitted successfully!');
      navigate(`/results/${examId}`);
    } catch (err) {
      console.error("Submit Error:", err);
      toast.error('Submission failed. Retrying...');
      submitting.current = false;
      setIsExamStarted(true);
    } finally {
      setLoading(false);
    }
  }, [isExamStarted, attemptId, exam, questions, answers, timeLeft, profile, examId, navigate]);

  const handleQuestionSubmit = useCallback(async (forceNext = false) => {
    // Basic guard: Already submitting or no attempt or past last question
    if (!attemptId || !exam || currentIdx >= questions.length || submitting.current) return;
    
    // Logic Guard: Prevent double-processing of the SAME index
    const now = Date.now();
    if (processingRef.current && processingRef.current.idx === currentIdx) {
      // If it's very recent (within 800ms), ignore to prevent double trigger from both timer and click
      if (now - processingRef.current.timestamp < 800) return;
    }
    
    // Mark this index as being processed
    processingRef.current = { idx: currentIdx, timestamp: now };

    const currentQuestion = questions[currentIdx];
    const selectedAnswer = answers[currentQuestion.id] || '';
    
    // Calculate time taken for this question
    const originalTime = exam.timePerQuestion || Math.floor((exam.duration * 60) / questions.length);
    const timeTaken = Math.max(0, originalTime - questionTimeLeft);

    try {
      const isCorrect = selectedAnswer === currentQuestion.correctOption;
      
      // Only update DB if not already locked manually
      if (!isCurrentQuestionSubmitted) {
        await updateDoc(doc(db, 'attempts', attemptId), {
          [`answers.${currentQuestion.id}`]: selectedAnswer,
          [`questionTimes.${currentQuestion.id}`]: timeTaken,
          score: increment(isCorrect ? (exam.totalMarks / questions.length) : 0),
          currentQuestionIdx: currentIdx + 1,
          lastSavedAt: serverTimestamp()
        });
      }

      if (forceNext) {
        if (currentIdx < questions.length - 1) {
          setCurrentIdx(prev => prev + 1);
        } else {
          await handleSubmit();
        }
      } else {
        setIsCurrentQuestionSubmitted(true);
      }
    } catch (err) {
      console.error("Failed to submit question:", err);
      // Reset ref so user can try again on failure
      processingRef.current = null;
      if (!forceNext) toast.error("Connection error. Please check your internet.");
    }
  }, [attemptId, exam, currentIdx, questions, answers, questionTimeLeft, isCurrentQuestionSubmitted, handleSubmit]);

  // 4. Timer Logic
  useEffect(() => {
    if (isExamStarted && timeLeft > 0) {
      timerRef.current = setInterval(() => {
        setTimeLeft(prev => {
          if (prev <= 1) {
            handleSubmit();
            return 0;
          }
          return prev - 1;
        });

        setQuestionTimeLeft(prev => {
          if (prev <= 1) {
            // Auto-advance
            handleQuestionSubmit(true);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [isExamStarted, timeLeft, handleQuestionSubmit, handleSubmit]);

  // 5. Reset question timer
  useEffect(() => {
    if (isExamStarted && exam && questions.length > 0) {
      const perQ = exam.timePerQuestion || Math.floor((exam.duration * 60) / questions.length);
      setQuestionTimeLeft(perQ);
      setIsCurrentQuestionSubmitted(false);
    }
  }, [currentIdx, isExamStarted, exam, questions.length]);

  // 6. Auto-save answers (every 15s)
  useEffect(() => {
    if (isExamStarted && attemptId) {
      autoSaveRef.current = setInterval(async () => {
        try {
          await updateDoc(doc(db, 'attempts', attemptId), {
            answers: answers,
            lastSavedAt: serverTimestamp()
          });
        } catch (err) {
          console.error("Auto-save failed");
        }
      }, 15000);
    }
    return () => { if (autoSaveRef.current) clearInterval(autoSaveRef.current); };
  }, [isExamStarted, attemptId, answers]);

  const startFullscreen = () => {
    document.documentElement.requestFullscreen().then(() => {
      setIsExamStarted(true);
    }).catch(() => {
      toast.error("Could not enter fullscreen. Please enable it for the exam.");
      // We can optionally still start it if we want, but usually secure means mandatory
      // For now, let's just start it anyway if fullscreen fails but they tried
      setIsExamStarted(true);
    });
  };

  if (isTerminated) return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4 text-center">
      <motion.div 
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="bg-white p-12 rounded-[40px] shadow-2xl max-w-lg w-full"
      >
        <div className="w-20 h-20 bg-red-50 rounded-3xl flex items-center justify-center text-red-500 mx-auto mb-8 shadow-inner">
          <Ban className="w-10 h-10" />
        </div>
        <h1 className="text-3xl font-display font-bold text-slate-900 mb-4">Account Restricted</h1>
        <div className="bg-red-50 border border-red-100 p-6 rounded-3xl mb-8">
          <p className="text-red-700 font-bold mb-2 uppercase tracking-widest text-xs">Reason for Termination:</p>
          <p className="text-red-600 font-medium">{terminationReason}</p>
        </div>
        <p className="text-slate-500 text-sm mb-8 leading-relaxed">
          Your session has been terminated by the administrator. Any progress made has been voided. 
          Please contact your institution for further details regarding this disciplinary action.
        </p>
        <button 
          onClick={() => navigate('/dashboard')}
          className="w-full bg-slate-900 text-white h-14 rounded-2xl font-bold text-lg hover:bg-slate-800 transition-all active:scale-95 shadow-xl"
        >
          Return to Dashboard
        </button>
      </motion.div>
    </div>
  );

  if (loading) return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-8 text-center">
      <div className="animate-spin rounded-full h-16 w-16 border-4 border-indigo-200 border-t-indigo-600 mb-4"></div>
      <p className="text-slate-500 font-medium">Preparing your secure environment...</p>
    </div>
  );

  if (examStatus === 'UPCOMING') return (
    <div className="min-h-screen gradient-bg flex items-center justify-center p-4 text-center">
      <div className="bg-white p-12 rounded-[40px] shadow-2xl max-w-lg w-full">
        <Clock className="w-16 h-16 text-indigo-600 mx-auto mb-6" />
        <h1 className="text-3xl font-bold mb-4">Exam Starting Soon</h1>
        
        {timeLeftToStart !== null && timeLeftToStart > 0 ? (
          <div className="mb-8">
            <p className="text-slate-500 mb-4">Exam starts in:</p>
            <div className="flex justify-center gap-4">
              {[
                { label: 'Hrs', value: Math.floor(timeLeftToStart / 3600) },
                { label: 'Min', value: Math.floor((timeLeftToStart % 3600) / 60) },
                { label: 'Sec', value: timeLeftToStart % 60 }
              ].map(t => (
                <div key={t.label} className="bg-slate-50 px-4 py-3 rounded-2xl min-w-[70px]">
                  <div className="text-2xl font-black text-indigo-600 leading-none mb-1">{t.value}</div>
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{t.label}</div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="mb-8">
            <p className="text-emerald-500 font-bold text-lg animate-pulse mb-4">Exam is ready to start!</p>
            <button 
              onClick={() => {
                setExamStatus('ONGOING');
                setupInitiated.current = false;
                setRefreshKey(k => k + 1);
              }}
              className="w-full bg-emerald-600 text-white h-14 rounded-2xl font-bold text-lg shadow-xl hover:bg-emerald-700 active:scale-95 transition-all"
            >
              Start Exam Now
            </button>
          </div>
        )}

        <p className="text-slate-400 text-sm italic mb-6">
           Scheduled for: {exam?.startTime ? format(new Date(exam.startTime), 'PPp') : 'N/A'}
        </p>
        <button onClick={() => navigate('/dashboard')} className="text-slate-500 font-bold hover:text-indigo-600 transition-colors">Back to Dashboard</button>
      </div>
    </div>
  );

  if (examStatus === 'ENDED') return (
    <div className="min-h-screen gradient-bg flex items-center justify-center p-4 text-center">
      <div className="bg-white p-12 rounded-[40px] shadow-2xl max-w-lg w-full">
        <AlertTriangle className="w-16 h-16 text-red-500 mx-auto mb-6" />
        <h1 className="text-3xl font-bold mb-4">Exam Expired</h1>
        <p className="text-slate-500 mb-8">This exam link is no longer active. It ended at:<br/>
          <span className="font-bold text-slate-900">{exam?.endTime ? format(new Date(exam.endTime), 'PPp') : 'N/A'}</span>
        </p>
        <button onClick={() => navigate('/dashboard')} className="bg-slate-100 text-slate-900 px-8 py-3 rounded-2xl font-bold">Back to Dashboard</button>
      </div>
    </div>
  );

  if (!isExamStarted && timeLeft > 0) return (
    <div className="min-h-screen gradient-bg flex items-center justify-center p-4">
      <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="bg-white p-12 rounded-[40px] shadow-2xl max-w-2xl w-full text-center">
        <div className="w-20 h-20 bg-indigo-50 rounded-3xl flex items-center justify-center text-indigo-600 mx-auto mb-8 shadow-inner">
          <ShieldAlert className="w-10 h-10" />
        </div>
        <h1 className="text-4xl font-display font-bold mb-4">{exam?.name}</h1>
        <div className="flex justify-center gap-6 mb-8 text-slate-500 font-medium">
          <div className="flex items-center gap-2"><Clock className="w-5 h-5" /> {exam?.duration} Mins</div>
          <div className="flex items-center gap-2"><Award className="w-5 h-5" /> {questions.length} Questions</div>
        </div>
        
        <div className="bg-amber-50 border border-amber-100 p-6 rounded-3xl mb-8 text-left">
          <h4 className="flex items-center gap-2 text-amber-800 font-bold mb-2">
            <AlertTriangle className="w-4 h-4" /> Proctoring Rules:
          </h4>
          <ul className="text-amber-700 text-sm space-y-2 list-disc list-inside font-medium">
            <li>Fullscreen mode is mandatory.</li>
            <li>Do not switch tabs or windows.</li>
            <li>Right-click, Copy, and Paste are disabled.</li>
            <li>System is tracking all interactions.</li>
          </ul>
        </div>
        
        <button 
          onClick={startFullscreen}
          className="w-full bg-indigo-600 text-white h-14 rounded-2xl font-bold text-lg shadow-xl hover:bg-indigo-700 active:scale-95 transition-all flex items-center justify-center gap-3"
        >
          <Maximize className="w-5 h-5" />
          Enter Secure Mode & Start Exam
        </button>
      </motion.div>
    </div>
  );

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const currentQuestion = questions[currentIdx];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between sticky top-0 z-30 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center text-white shadow-md">
            <GraduationCap className="w-6 h-6" />
          </div>
          <div className="hidden sm:block">
            <h2 className="font-bold text-lg leading-tight">{exam?.name}</h2>
            <p className="text-slate-400 text-xs font-bold uppercase tracking-wider">Attempting Assessment</p>
          </div>
        </div>

        <div className="flex items-center gap-6">
          <div className={cn(
            "flex items-center gap-3 px-5 py-2.5 rounded-2xl font-mono text-xl font-bold shadow-inner transition-colors",
            timeLeft < 60 ? "bg-red-50 text-red-600 border border-red-200 animate-pulse" : "bg-slate-100 text-slate-700"
          )}>
            <Timer className="w-5 h-5 text-indigo-500" />
            <div className="flex flex-col items-center">
              <span className="text-lg leading-tight">{formatTime(timeLeft)}</span>
              <span className="text-[10px] text-slate-400 font-sans uppercase tracking-tighter">Total Time</span>
            </div>
          </div>

          <div className={cn(
            "flex items-center gap-3 px-5 py-2.5 rounded-2xl font-mono text-xl font-bold shadow-inner transition-colors bg-indigo-50 text-indigo-700 border border-indigo-100",
            questionTimeLeft < 10 ? "animate-pulse text-red-600 bg-red-50 border-red-100" : ""
          )}>
            <Clock className="w-5 h-5" />
            <div className="flex flex-col items-center">
              <span className="text-lg leading-tight">{formatTime(questionTimeLeft)}</span>
              <span className="text-[10px] text-indigo-400 font-sans uppercase tracking-tighter">Q Timer</span>
            </div>
          </div>

          <button 
            onClick={() => { if(confirm('Are you sure you want to submit your exam now?')) handleSubmit(); }}
            className="bg-indigo-600 text-white px-6 py-2.5 rounded-xl font-bold flex items-center gap-2 hover:bg-indigo-700 transition-all shadow-md active:scale-95"
          >
            Finish & Submit
            <Send className="w-4 h-4" />
          </button>
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        {/* Main Exam Area */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-12 relative bg-slate-50">
          <motion.div 
            key={currentIdx}
            initial={{ x: 20, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            className="max-w-3xl mx-auto"
          >
            <div className="flex items-center justify-between mb-8">
              <span className="text-xs font-bold text-indigo-600 uppercase tracking-widest bg-indigo-50 px-4 py-1.5 rounded-full border border-indigo-100">
                Question {currentIdx + 1} / {questions.length}
              </span>
              <div className="flex items-center gap-2 text-slate-400 text-xs font-bold uppercase tracking-widest">
                 <Timer className="w-4 h-4" />
                 Progress: {Object.values(answers).length} / {questions.length} Solved
              </div>
            </div>

            <h1 className="text-2xl font-bold text-slate-900 mb-12 leading-relaxed">
              {currentQuestion?.text}
            </h1>

            <div className="grid grid-cols-1 gap-4">
              {(shuffledOptions[currentQuestion?.id] || []).map((opt, optIdx) => {
                const key = opt.key;
                const value = opt.value;
                const label = String.fromCharCode(65 + optIdx); // A, B, C, D...

                return (
                  <button
                    key={key}
                    disabled={!isExamStarted || isCurrentQuestionSubmitted}
                    onClick={() => setAnswers(prev => ({ ...prev, [currentQuestion.id]: key }))}
                    className={cn(
                      "w-full text-left p-6 rounded-3xl border-2 transition-all flex items-center gap-6 group",
                      answers[currentQuestion.id] === key 
                        ? "bg-indigo-50 border-indigo-600 shadow-md ring-4 ring-indigo-500/10" 
                        : "bg-white border-slate-100 hover:border-slate-200 hover:bg-slate-50",
                      (!isExamStarted || isCurrentQuestionSubmitted) && "opacity-50 cursor-not-allowed"
                    )}
                  >
                    <div className={cn(
                      "w-10 h-10 rounded-2xl flex items-center justify-center font-bold text-lg uppercase transition-all",
                      answers[currentQuestion.id] === key 
                        ? "bg-indigo-600 text-white shadow-indigo-200" 
                        : "bg-slate-100 text-slate-500 group-hover:bg-slate-200"
                    )}>
                      {label}
                    </div>
                    <span className={cn(
                      "text-lg font-medium flex-1",
                      answers[currentQuestion.id] === key ? "text-indigo-900" : "text-slate-600"
                    )}>
                      {value}
                    </span>
                    
                    <div className={cn(
                      "w-6 h-6 rounded-full border-2 flex items-center justify-center",
                      answers[currentQuestion.id] === key ? "border-indigo-600 bg-indigo-600" : "border-slate-200"
                    )}>
                      {answers[currentQuestion.id] === key && <CheckCircle className="w-4 h-4 text-white" />}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-12 flex flex-col items-center gap-6">
              <button
                onClick={() => handleQuestionSubmit(false)}
                disabled={!answers[currentQuestion?.id] || isCurrentQuestionSubmitted}
                className={cn(
                  "px-12 py-5 rounded-2xl font-bold flex items-center gap-3 shadow-xl transition-all active:scale-95 text-lg",
                  isCurrentQuestionSubmitted
                    ? "bg-emerald-50 text-emerald-600 border border-emerald-100 cursor-default"
                    : answers[currentQuestion?.id] 
                      ? "bg-indigo-600 text-white hover:bg-indigo-700 hover:shadow-indigo-200" 
                      : "bg-slate-200 text-slate-400 cursor-not-allowed"
                )}
              >
                {isCurrentQuestionSubmitted ? (
                  <>
                    <CheckCircle className="w-5 h-5" />
                    Answer Locked
                  </>
                ) : (
                  <>
                    {currentIdx < questions.length - 1 ? "Lock Answer" : "Final Submission"}
                    <ChevronRight className="w-5 h-5" />
                  </>
                )}
              </button>
              
              <p className={cn(
                "text-xs font-bold uppercase tracking-widest transition-colors",
                isCurrentQuestionSubmitted ? "text-emerald-500 animate-pulse" : "text-slate-400"
              )}>
                {isCurrentQuestionSubmitted 
                  ? "Waiting for timer to expire before next question..." 
                  : "Choice will be permanent after locking"}
              </p>
            </div>
          </motion.div>
        </main>

        {/* Live Leaderboard Sidebar */}
        <aside className="w-64 sm:w-80 bg-white border-l border-slate-100 flex flex-col sticky top-0 h-[calc(100vh-80px)] shadow-[-10px_0_30px_-15px_rgba(0,0,0,0.05)] shrink-0">
          <div className="p-4 sm:p-6 pb-2 flex items-center justify-between">
            <h3 className="font-bold text-slate-800 text-sm">
              Current Students
            </h3>
            <div className="flex items-center gap-2">
              <Search className="w-4 h-4 text-slate-300" />
              <ArrowDownNarrowWide className="w-4 h-4 text-slate-300" />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto px-1 sm:px-2">
            <LeaderboardList examId={examId!} currentStudentId={profile?.uid} />
          </div>
        </aside>
      </div>

      <AnimatePresence>
        {showWarning && (
          <div className="fixed bottom-10 left-1/2 -translate-x-1/2 z-50">
            <motion.div
              initial={{ y: 50, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 50, opacity: 0 }}
              className="bg-red-600 text-white px-8 py-4 rounded-3xl shadow-2xl flex items-center gap-4 relative overflow-hidden"
            >
              <div className="bg-white/20 p-2 rounded-xl">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <p className="font-bold pr-8">{showWarning}</p>
              <button 
                onClick={() => setShowWarning(null)}
                className="absolute right-4 top-1/2 -translate-y-1/2 p-1 hover:bg-white/10 rounded-full"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="absolute top-0 left-0 h-1 bg-white/30 animate-progress" />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <style>{`
        @keyframes progress {
          from { width: 100%; }
          to { width: 0%; }
        }
        .animate-progress {
          animation: progress 5s linear forwards;
        }
      `}</style>
    </div>
  );
}

function LeaderboardList({ examId, currentStudentId }: { examId: string; currentStudentId: string | undefined }) {
  const [attempts, setAttempts] = useState<ProctorLog[]>([]);

  useEffect(() => {
    const q = query(collection(db, 'attempts'), where('examId', '==', examId));
    const unsubscribe = onSnapshot(q, (snap) => {
      const data = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as ProctorLog));
      const sorted = data.sort((a, b) => {
        if ((b.score || 0) !== (a.score || 0)) return (b.score || 0) - (a.score || 0);
        const totalTimeA = Object.values(a.questionTimes || {}).reduce((s, t) => (s as number) + (t as number), 0) as number;
        const totalTimeB = Object.values(b.questionTimes || {}).reduce((s, t) => (s as number) + (t as number), 0) as number;
        return totalTimeA - totalTimeB;
      });
      setAttempts(sorted);
    });
    return () => unsubscribe();
  }, [examId]);

  return (
    <AnimatePresence>
      <div className="space-y-1">
        {attempts.map((attempt, idx) => {
          const isSelf = attempt.studentId === currentStudentId;
          const score = attempt.score || 0;
          
          // Determine badge color based on relative performance or score thresholds
          const getBadgeStyles = (s: number) => {
            if (s >= 80) return "bg-emerald-500 text-white";
            if (s >= 50) return "bg-amber-500 text-white";
            return "bg-orange-500 text-white";
          };

          return (
            <motion.div
              key={attempt.id}
              layout
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className={cn(
                "p-4 flex items-center justify-between group transition-all rounded-2xl",
                isSelf ? "bg-slate-50 border border-slate-100 ring-1 ring-slate-200" : "hover:bg-slate-50/50"
              )}
            >
              <div className="flex-1 min-w-0">
                <div className={cn(
                  "font-bold truncate text-sm",
                  isSelf ? "text-indigo-600" : "text-slate-900"
                )}>
                  {attempt.studentName} {isSelf && "(You)"}
                </div>
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter">
                  {attempt.status === 'SUBMITTED' ? (
                    <span className="text-emerald-500">Exam completed</span>
                  ) : (
                    <span>Progress: {attempt.currentQuestionIdx || 0} questions</span>
                  )}
                </div>
              </div>

              <div className={cn(
                "ml-4 px-3 py-1 rounded-full text-xs font-black min-w-[36px] text-center shadow-sm transition-transform group-hover:scale-110",
                getBadgeStyles(score)
              )}>
                {score.toFixed(1)}
              </div>
            </motion.div>
          );
        })}
      </div>
    </AnimatePresence>
  );
}

function GraduationCap(props: any) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
      <path d="M6 12v5c3 3 9 3 12 0v-5" />
    </svg>
  );
}

function X(props: any) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}
