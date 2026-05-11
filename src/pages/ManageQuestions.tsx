import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { collection, query, getDocs, addDoc, deleteDoc, doc, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Question } from '../types';
import { Plus, Trash2, ArrowLeft, Upload, FileText, CheckCircle2 } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { motion, AnimatePresence } from 'motion/react';
import Papa from 'papaparse';

export default function ManageQuestions() {
  const { examId } = useParams();
  const navigate = useNavigate();
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [formData, setFormData] = useState({
    text: '',
    options: { a: '', b: '', c: '', d: '' },
    correctOption: 'a' as 'a' | 'b' | 'c' | 'd'
  });

  const fetchQuestions = async () => {
    if (!examId) return;
    try {
      const q = query(collection(db, 'exams', examId, 'questions'));
      const snap = await getDocs(q);
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() } as Question));
      setQuestions(list);
    } catch (err) {
      toast.error('Failed to load questions');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQuestions();
  }, [examId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!examId) return;
    try {
      await addDoc(collection(db, 'exams', examId, 'questions'), {
        ...formData,
        examId
      });
      toast.success('Question added');
      setIsModalOpen(false);
      setFormData({ text: '', options: { a: '', b: '', c: '', d: '' }, correctOption: 'a' });
      fetchQuestions();
    } catch (err) {
      toast.error('Failed to add question');
    }
  };

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !examId) return;

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (header) => header.trim().toLowerCase(),
      complete: async (results) => {
        const rows = results.data;
        let count = 0;
        let batch = writeBatch(db);
        let batchCount = 0;
        const totalBatches = [];

        for (const rowObj of rows) {
          const row = rowObj as any;
          if (count === 0) console.log('DEBUG: First Row Sample', row);
          
          // Clean keys and values
          const cleanRow: any = {};
          Object.keys(row).forEach(k => {
            cleanRow[k.trim().toLowerCase()] = row[k]?.toString().trim();
          });

          // Detect fields
          const text = cleanRow.text || cleanRow.question || cleanRow.q;
          const option_a = cleanRow.option_a || cleanRow.a;
          const option_b = cleanRow.option_b || cleanRow.b;
          const option_c = cleanRow.option_c || cleanRow.c;
          const option_d = cleanRow.option_d || cleanRow.d;
          const correct = (cleanRow.correct_option || cleanRow.answer || cleanRow.correct || cleanRow.correctoption)?.toLowerCase();

          if (text && option_a && option_b && option_c && option_d && correct) {
            const docRef = doc(collection(db, 'exams', examId, 'questions'));
            batch.set(docRef, {
              examId,
              text,
              options: {
                a: option_a,
                b: option_b,
                c: option_c,
                d: option_d
              },
              correctOption: correct.charAt(0) // take just 'a' from 'a' or 'option a'
            });
            count++;
            batchCount++;

            if (batchCount === 450) { // Limit is 500, but 450 is safer
              totalBatches.push(batch.commit());
              batch = writeBatch(db);
              batchCount = 0;
            }
          }
        }
        
        if (count === 0) {
          toast.error('No valid questions found. Ensure headers are: text, a, b, c, d, correct');
          return;
        }

        try {
          if (batchCount > 0) {
            totalBatches.push(batch.commit());
          }
          await Promise.all(totalBatches);
          toast.success(`Imported ${count} questions`);
          fetchQuestions();
          // Reset file input
          e.target.value = '';
        } catch (err: any) {
          toast.error(`Import failed: ${err.message || 'Unknown error'}`);
          console.error('CSV Import Error:', err);
        }
      }
    });
  };

  const handleDelete = async (id: string) => {
    if (!examId) return;
    try {
      await deleteDoc(doc(db, 'exams', examId, 'questions', id));
      toast.success('Question deleted');
      fetchQuestions();
    } catch (err) {
      toast.error('Delete failed');
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button 
            onClick={() => navigate('/admin/exams')}
            className="p-3 bg-white border border-slate-200 rounded-2xl hover:bg-slate-50 transition-all shadow-sm"
          >
            <ArrowLeft className="w-5 h-5 text-slate-600" />
          </button>
          <div>
            <h1 className="text-3xl font-display font-bold text-slate-900">Exam Questions</h1>
            <p className="text-slate-500">Add, edit or bulk import questions</p>
          </div>
        </div>
        
        <div className="flex gap-3">
          <label className="bg-white text-slate-900 border border-slate-200 px-6 py-3 rounded-2xl flex items-center gap-2 font-bold shadow-sm hover:bg-slate-50 transition-all cursor-pointer">
            <Upload className="w-5 h-5" />
            Bulk CSV Upload
            <input type="file" accept=".csv" className="hidden" onChange={handleCsvUpload} />
          </label>
          <button
            onClick={() => setIsModalOpen(true)}
            className="bg-indigo-600 text-white px-6 py-3 rounded-2xl flex items-center gap-2 font-bold shadow-lg hover:bg-indigo-700 active:scale-95 transition-all"
          >
            <Plus className="w-5 h-5" />
            Manual Add
          </button>
        </div>
      </div>

      <div className="space-y-6">
        {loading ? (
          <div className="flex justify-center py-20"><div className="animate-spin rounded-full h-12 w-12 border-4 border-indigo-200 border-t-indigo-600"></div></div>
        ) : questions.length === 0 ? (
          <div className="py-20 text-center bg-white rounded-3xl border border-dashed border-slate-300">
            <FileText className="w-12 h-12 text-slate-300 mx-auto mb-4" />
            <p className="text-slate-500">This exam has no questions yet.</p>
          </div>
        ) : (
          questions.map((q, idx) => (
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              key={q.id}
              className="bg-white p-8 rounded-3xl border border-slate-100 shadow-sm relative group"
            >
              <div className="flex justify-between items-start mb-6">
                <span className="bg-indigo-50 text-indigo-600 px-4 py-1 rounded-full text-xs font-bold uppercase tracking-widest">
                  Question {idx + 1}
                </span>
                <button 
                  onClick={() => handleDelete(q.id)}
                  className="text-slate-400 hover:text-red-500 p-2 hover:bg-red-50 rounded-lg transition-all"
                >
                  <Trash2 className="w-5 h-5" />
                </button>
              </div>
              
              <h3 className="text-lg font-bold text-slate-800 mb-6 leading-relaxed">{q.text}</h3>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {Object.entries(q.options).map(([key, val]) => (
                  <div key={key} className={`flex items-center gap-4 p-4 rounded-2xl border ${q.correctOption === key ? 'bg-emerald-50 border-emerald-200' : 'bg-slate-50 border-transparent'}`}>
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs uppercase ${q.correctOption === key ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-600'}`}>
                      {key}
                    </div>
                    <span className="flex-1 font-medium">{val}</span>
                    {q.correctOption === key && <CheckCircle2 className="w-5 h-5 text-emerald-500" />}
                  </div>
                ))}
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
              className="relative bg-white w-full max-w-2xl rounded-3xl p-8 shadow-2xl max-h-[90vh] overflow-y-auto"
            >
              <h2 className="text-2xl font-display font-bold mb-6">Add New Question</h2>
              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="space-y-2">
                  <label className="text-sm font-bold text-slate-700">Question Text</label>
                  <textarea
                    required
                    rows={3}
                    className="w-full bg-slate-50 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-indigo-500 transition-all resize-none"
                    placeholder="Enter the question here..."
                    value={formData.text}
                    onChange={(e) => setFormData({...formData, text: e.target.value})}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {['a', 'b', 'c', 'd'].map((key) => (
                    <div key={key} className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest px-2">Option {key}</label>
                      <input
                        type="text"
                        required
                        className="w-full bg-slate-50 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-indigo-500 transition-all"
                        placeholder={`Choice ${key.toUpperCase()}`}
                        value={(formData.options as any)[key]}
                        onChange={(e) => setFormData({
                          ...formData,
                          options: { ...formData.options, [key]: e.target.value }
                        })}
                      />
                    </div>
                  ))}
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-bold text-slate-700">Correct Answer</label>
                  <div className="flex gap-4">
                    {['a', 'b', 'c', 'd'].map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setFormData({...formData, correctOption: key as any})}
                        className={`flex-1 py-3 rounded-xl border-2 transition-all font-bold uppercase ${
                          formData.correctOption === key 
                            ? 'bg-indigo-600 text-white border-indigo-600' 
                            : 'bg-white text-slate-600 border-slate-100 hover:border-slate-300'
                        }`}
                      >
                        {key}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex gap-4 pt-4">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="flex-1 h-12 bg-slate-100 text-slate-900 font-bold rounded-xl hover:bg-slate-200 transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 h-12 bg-indigo-600 text-white font-bold rounded-xl shadow-lg hover:bg-indigo-700 transition-all"
                  >
                    Add Question
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
