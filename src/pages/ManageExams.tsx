import React, { useState, useEffect } from 'react';
import { collection, query, getDocs, addDoc, deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { Exam } from '../types';
import { 
  Plus, Trash2, Edit3, Settings, Clock, Award, 
  ChevronRight, ClipboardList, Share2, QrCode, Copy, X, Trophy,
  Users as UsersIcon
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { motion, AnimatePresence } from 'motion/react';
import { Link } from 'react-router-dom';
import { cn } from '../lib/utils';
import { QRCodeSVG } from 'qrcode.react';
import { format } from 'date-fns';

export default function ManageExams() {
  const [exams, setExams] = useState<Exam[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [shareExamId, setShareExamId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const { profile } = useAuth();

  const [formData, setFormData] = useState({
    name: '',
    duration: 30,
    totalMarks: 100,
    startTime: '',
    endTime: '',
    shuffleOptions: false,
    timePerQuestion: 0,
    strictnessLevel: 'NORMAL' as 'NORMAL' | 'STRICT' | 'ULTRA'
  });

  useEffect(() => {
    if (formData.startTime && formData.duration) {
      const start = new Date(formData.startTime);
      const end = new Date(start.getTime() + formData.duration * 60000);
      
      // format to ISO-like local string for datetime-local input (YYYY-MM-DDTHH:mm)
      const year = end.getFullYear();
      const month = String(end.getMonth() + 1).padStart(2, '0');
      const day = String(end.getDate()).padStart(2, '0');
      const hours = String(end.getHours()).padStart(2, '0');
      const minutes = String(end.getMinutes()).padStart(2, '0');
      
      const formattedEnd = `${year}-${month}-${day}T${hours}:${minutes}`;
      
      if (formattedEnd !== formData.endTime) {
        setFormData(prev => ({ ...prev, endTime: formattedEnd }));
      }
    }
  }, [formData.startTime, formData.duration]);

  const fetchExams = async () => {
    try {
      const q = query(collection(db, 'exams'));
      const snap = await getDocs(q);
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() } as Exam));
      setExams(list);
    } catch (err) {
      toast.error('Failed to load exams');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchExams();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (new Date(formData.startTime) >= new Date(formData.endTime)) {
      toast.error('End time must be after start time');
      return;
    }
    try {
      if (editingExamId) {
        await updateDoc(doc(db, 'exams', editingExamId), {
          ...formData,
          updatedAt: serverTimestamp()
        });
        toast.success('Exam updated');
      } else {
        await addDoc(collection(db, 'exams'), {
          ...formData,
          createdBy: profile?.uid,
          createdAt: serverTimestamp()
        });
        toast.success('Exam created');
      }
      setIsModalOpen(false);
      setEditingExamId(null);
      setFormData({ 
        name: '', 
        duration: 30, 
        totalMarks: 100,
        startTime: '',
        endTime: '',
        shuffleOptions: false,
        timePerQuestion: 0,
        strictnessLevel: 'NORMAL'
      });
      fetchExams();
    } catch (err) {
      toast.error(editingExamId ? 'Failed to update exam' : 'Failed to create exam');
    }
  };

  const openEditModal = (exam: Exam) => {
    setEditingExamId(exam.id);
    setFormData({
      name: exam.name,
      duration: exam.duration,
      totalMarks: exam.totalMarks,
      startTime: exam.startTime || '',
      endTime: exam.endTime || '',
      shuffleOptions: exam.shuffleOptions || false,
      timePerQuestion: exam.timePerQuestion || 0,
      strictnessLevel: exam.strictnessLevel || 'NORMAL'
    });
    setIsModalOpen(true);
  };

  const openCreateModal = () => {
    setEditingExamId(null);
    setFormData({ 
      name: '', 
      duration: 30, 
      totalMarks: 100,
      startTime: '',
      endTime: '',
      shuffleOptions: false,
      timePerQuestion: 0,
      strictnessLevel: 'NORMAL'
    });
    setIsModalOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteConfirmId) return;
    try {
      await deleteDoc(doc(db, 'exams', deleteConfirmId));
      toast.success('Exam deleted');
      setDeleteConfirmId(null);
      fetchExams();
    } catch (err) {
      toast.error('Delete failed');
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-slate-900">Manage Exams</h1>
          <p className="text-slate-500">Create and oversee examination schedules</p>
        </div>
        <button
          onClick={openCreateModal}
          className="bg-indigo-600 text-white px-6 py-3 rounded-2xl flex items-center gap-2 font-bold shadow-lg hover:bg-indigo-700 active:scale-95 transition-all"
        >
          <Plus className="w-5 h-5" />
          Create New Exam
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {loading ? (
          Array(3).fill(0).map((_, i) => (
            <div key={i} className="bg-slate-200 animate-pulse h-48 rounded-3xl" />
          ))
        ) : exams.length === 0 ? (
          <div className="col-span-full py-20 text-center bg-white rounded-3xl border border-dashed border-slate-300">
            <ClipboardList className="w-12 h-12 text-slate-300 mx-auto mb-4" />
            <p className="text-slate-500">No exams created yet. Start by clicking "Create New Exam".</p>
          </div>
        ) : (
          exams.map((exam) => (
            <motion.div
              layout
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              key={exam.id}
              className="bg-white group overflow-hidden rounded-3xl border border-slate-100 shadow-sm hover:shadow-xl transition-all"
            >
              <div className="p-6">
                <div className="flex items-start justify-between mb-6">
                  <div className="w-12 h-12 bg-indigo-50 rounded-2xl flex items-center justify-center text-indigo-600 transition-colors group-hover:bg-indigo-600 group-hover:text-white">
                    <ClipboardList className="w-6 h-6" />
                  </div>
                  <div className="flex gap-2">
                    <Link
                      to={`/admin/logs?examId=${exam.id}`}
                      className="p-2 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors"
                      title="View Participants"
                    >
                      <UsersIcon className="w-4 h-4" />
                    </Link>
                    <Link
                      to={`/leaderboard/${exam.id}`}
                      className="p-2 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors"
                      title="Live Leaderboard"
                    >
                      <Trophy className="w-4 h-4" />
                    </Link>
                    <button 
                      onClick={() => openEditModal(exam)}
                      className="p-2 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button 
                      onClick={() => setDeleteConfirmId(exam.id)}
                      className="p-2 hover:bg-red-50 rounded-lg text-red-500 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <h3 className="font-bold text-xl mb-4 group-hover:text-indigo-600 transition-colors">{exam.name}</h3>

                <div className="flex items-center gap-6 text-sm text-slate-500 mb-2">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4" />
                    {exam.duration}m
                  </div>
                  <div className="flex items-center gap-2">
                    <Award className="w-4 h-4" />
                    {exam.totalMarks} Marks
                  </div>
                </div>

                <div className="text-xs text-slate-400 mb-6 space-y-1">
                  <p>Start: {exam.startTime ? format(new Date(exam.startTime), 'PPp') : 'N/A'}</p>
                  <p>End: {exam.endTime ? format(new Date(exam.endTime), 'PPp') : 'N/A'}</p>
                </div>

                <div className="flex gap-2">
                  <Link
                    to={`/admin/questions/${exam.id}`}
                    className="flex-1 bg-indigo-50 text-indigo-700 h-10 rounded-xl flex items-center justify-center gap-2 font-bold hover:bg-indigo-100 transition-all text-xs"
                  >
                    <ClipboardList className="w-4 h-4" />
                    Questions
                  </Link>
                  <button
                    onClick={() => setShareExamId(exam.id)}
                    className="flex-1 bg-emerald-50 text-emerald-700 h-10 rounded-xl flex items-center justify-center gap-2 font-bold hover:bg-emerald-100 transition-all text-xs"
                  >
                    <Share2 className="w-4 h-4" />
                    Share
                  </button>
                </div>
              </div>
            </motion.div>
          ))
        )}
      </div>

      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsModalOpen(false)}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative bg-white w-full max-w-lg rounded-3xl p-8 shadow-2xl overflow-y-auto max-h-[90vh]"
            >
              <h2 className="text-2xl font-display font-bold mb-6">{editingExamId ? 'Edit Exam' : 'Setup New Exam'}</h2>
              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="space-y-2">
                  <label className="text-sm font-bold text-slate-700">Exam Title</label>
                  <input
                    type="text"
                    required
                    className="w-full bg-slate-50 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-indigo-500 transition-all"
                    placeholder="e.g. Computer Graphics Final"
                    value={formData.name}
                    onChange={(e) => setFormData({...formData, name: e.target.value})}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-slate-700">Start Time</label>
                    <input
                      type="datetime-local"
                      required
                      className="w-full bg-slate-50 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-indigo-500 transition-all"
                      value={formData.startTime}
                      onChange={(e) => setFormData({...formData, startTime: e.target.value})}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-slate-700">End Time</label>
                    <input
                      type="datetime-local"
                      required
                      className="w-full bg-slate-50 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-indigo-500 transition-all"
                      value={formData.endTime}
                      onChange={(e) => setFormData({...formData, endTime: e.target.value})}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-slate-700">Duration (Min)</label>
                    <input
                      type="number"
                      required
                      min="1"
                      className="w-full bg-slate-50 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-indigo-500 transition-all"
                      value={isNaN(formData.duration) ? '' : formData.duration}
                      onChange={(e) => {
                        const val = parseInt(e.target.value);
                        setFormData({...formData, duration: isNaN(val) ? 0 : val});
                      }}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-slate-700">Total Marks</label>
                    <input
                      type="number"
                      required
                      min="1"
                      className="w-full bg-slate-50 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-indigo-500 transition-all"
                      value={isNaN(formData.totalMarks) ? '' : formData.totalMarks}
                      onChange={(e) => {
                        const val = parseInt(e.target.value);
                        setFormData({...formData, totalMarks: isNaN(val) ? 0 : val});
                      }}
                    />
                  </div>
                </div>

                {/* Advanced Settings */}
                <div className="pt-4 border-t border-slate-100 space-y-6">
                  <h3 className="font-bold text-slate-900 flex items-center gap-2">
                    <Settings className="w-4 h-4 text-indigo-600" />
                    Advanced Exam Controls
                  </h3>

                  <div className="space-y-4">
                    <label className="flex items-center gap-3 p-4 bg-slate-50 rounded-2xl cursor-pointer hover:bg-slate-100 transition-all">
                      <input
                        type="checkbox"
                        className="w-5 h-5 rounded-lg border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        checked={formData.shuffleOptions}
                        onChange={(e) => setFormData({...formData, shuffleOptions: e.target.checked})}
                      />
                      <div className="flex-1">
                        <p className="text-sm font-bold text-slate-700">Shuffle Options</p>
                        <p className="text-xs text-slate-500">Each student gets a different option order for questions</p>
                      </div>
                    </label>

                    <div className="space-y-2">
                      <label className="text-sm font-bold text-slate-700">Time Per Question (Seconds)</label>
                      <input
                        type="number"
                        min="0"
                        className="w-full bg-slate-50 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-indigo-500 transition-all"
                        placeholder="0 for no limit"
                        value={isNaN(formData.timePerQuestion) ? '' : formData.timePerQuestion}
                        onChange={(e) => {
                          const val = parseInt(e.target.value);
                          setFormData({...formData, timePerQuestion: isNaN(val) ? 0 : val});
                        }}
                      />
                      <p className="text-[10px] text-slate-400">If set, current question will auto-submit when time expires.</p>
                    </div>

                    <div className="space-y-2">
                      <label className="text-sm font-bold text-slate-700">Proctoring Strictness</label>
                      <div className="grid grid-cols-3 gap-2">
                        {(['NORMAL', 'STRICT', 'ULTRA'] as const).map((level) => (
                          <button
                            key={level}
                            type="button"
                            onClick={() => setFormData({...formData, strictnessLevel: level})}
                            className={cn(
                              "py-2 rounded-xl text-[10px] font-bold border-2 transition-all",
                              formData.strictnessLevel === level 
                                ? "bg-indigo-600 border-indigo-600 text-white shadow-md shadow-indigo-100" 
                                : "bg-white border-slate-100 text-slate-500 hover:border-slate-200"
                            )}
                          >
                            {level}
                          </button>
                        ))}
                      </div>
                      <p className="text-[10px] text-slate-400">
                        {formData.strictnessLevel === 'NORMAL' && "Standard monitoring of tab switches."}
                        {formData.strictnessLevel === 'STRICT' && "Flags suspicious behavior more aggressively."}
                        {formData.strictnessLevel === 'ULTRA' && "Blocks navigation and forces focus at all times."}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex gap-4 pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setIsModalOpen(false);
                      setEditingExamId(null);
                    }}
                    className="flex-1 bg-slate-100 text-slate-900 font-bold py-3 rounded-xl hover:bg-slate-200 transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 bg-indigo-600 text-white font-bold py-3 rounded-xl shadow-lg hover:bg-indigo-700 transition-all"
                  >
                    {editingExamId ? 'Update Exam' : 'Confirm & Save'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {shareExamId && (() => {
          const examUrl = `${window.location.origin}/exam/${shareExamId}`;
          return (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setShareExamId(null)}
                className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
              />
              <motion.div
                initial={{ scale: 0.9, opacity: 0, y: 20 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.9, opacity: 0, y: 20 }}
                className="relative bg-white w-full max-w-sm rounded-3xl p-8 shadow-2xl text-center"
              >
                <button 
                  onClick={() => setShareExamId(null)}
                  className="absolute top-4 right-4 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-6 h-6" />
                </button>

                <h2 className="text-xl font-display font-bold mb-6">Share Exam</h2>
                
                <div className="bg-slate-50 p-6 rounded-2xl mb-6 flex justify-center">
                  <QRCodeSVG value={examUrl} size={180} level="H" />
                </div>

                <div className="space-y-4">
                  <div className="relative group">
                    <input
                      type="text"
                      readOnly
                      value={examUrl}
                      className="w-full bg-slate-50 border-none rounded-xl py-3 px-4 pr-12 text-sm text-slate-600 font-mono"
                    />
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(examUrl);
                        toast.success('Link copied!');
                      }}
                      className="absolute right-2 top-1.5 p-1.5 hover:bg-slate-100 rounded-lg text-indigo-600"
                    >
                      <Copy className="w-5 h-5" />
                    </button>
                  </div>
                  
                  <div className="flex gap-3">
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(`Take this exam: ${examUrl}`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 bg-[#25D366] text-white py-3 rounded-xl flex items-center justify-center gap-2 font-bold text-sm hover:opacity-90 transition-all"
                    >
                      WhatsApp
                    </a>
                    <a
                      href={`mailto:?subject=Exam Invitation&body=${encodeURIComponent(`Click here to take the exam: ${examUrl}`)}`}
                      className="flex-1 bg-slate-800 text-white py-3 rounded-xl flex items-center justify-center gap-2 font-bold text-sm hover:opacity-90 transition-all"
                    >
                      Email
                    </a>
                  </div>
                  
                  <p className="text-xs text-slate-400">
                    Students can scan the QR code or use the link to access the exam during its scheduled time.
                  </p>
                </div>
              </motion.div>
            </div>
          );
        })()}
      </AnimatePresence>
      <AnimatePresence>
        {deleteConfirmId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDeleteConfirmId(null)}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative bg-white w-full max-w-sm rounded-3xl p-8 shadow-2xl text-center"
            >
              <div className="w-16 h-16 bg-red-50 text-red-500 rounded-2xl flex items-center justify-center mx-auto mb-6">
                <Trash2 className="w-8 h-8" />
              </div>
              <h2 className="text-2xl font-display font-bold mb-2">Delete Exam?</h2>
              <p className="text-slate-500 mb-8">
                Are you sure? All questions and student results for this exam will be permanently lost.
              </p>
              <div className="flex gap-4">
                <button
                  onClick={() => setDeleteConfirmId(null)}
                  className="flex-1 bg-slate-100 text-slate-900 font-bold py-3 rounded-xl hover:bg-slate-200 transition-all"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDelete}
                  className="flex-1 bg-red-600 text-white font-bold py-3 rounded-xl shadow-lg shadow-red-200 hover:bg-red-700 transition-all"
                >
                  Delete
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
