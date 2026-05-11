import { useAuth } from '../context/AuthContext';
import { User, Mail, Shield, Calendar, LogOut } from 'lucide-react';
import { motion } from 'motion/react';
import { formatDate } from '../lib/utils';
import { auth } from '../lib/firebase';
import { useNavigate } from 'react-router-dom';

export default function ProfilePage() {
  const { profile } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await auth.signOut();
    navigate('/login');
  };

  return (
    <div className="max-w-2xl mx-auto py-8">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-[40px] shadow-sm border border-slate-100 overflow-hidden"
      >
        <div className="h-32 gradient-bg" />
        <div className="px-10 pb-10">
          <div className="flex justify-between items-end -mt-12 mb-8">
            <div className="w-24 h-24 rounded-[32px] bg-white p-1.5 shadow-xl">
              <div className="w-full h-full rounded-[26px] bg-indigo-100 flex items-center justify-center text-indigo-600 font-display text-4xl font-bold uppercase">
                {profile?.name?.charAt(0)}
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="bg-red-50 text-red-600 px-6 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 hover:bg-red-100 transition-all mb-4"
            >
              <LogOut className="w-4 h-4" /> Sign Out
            </button>
          </div>

          <div className="space-y-8">
            <div>
              <h1 className="text-3xl font-display font-bold">{profile?.name}</h1>
              <p className="text-slate-500 font-medium">{profile?.role} Account</p>
            </div>

            <div className="grid grid-cols-1 gap-4">
              <div className="flex items-center gap-6 p-6 bg-slate-50 rounded-3xl group hover:bg-white hover:shadow-md transition-all border border-transparent hover:border-slate-100">
                <div className="w-12 h-12 rounded-2xl bg-white shadow-sm flex items-center justify-center text-slate-400 group-hover:text-indigo-600 transition-colors">
                  <Mail className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-[10px] text-slate-500 uppercase font-bold tracking-widest mb-0.5">Email Address</p>
                  <p className="font-bold">{profile?.email}</p>
                </div>
              </div>

              <div className="flex items-center gap-6 p-6 bg-slate-50 rounded-3xl group hover:bg-white hover:shadow-md transition-all border border-transparent hover:border-slate-100">
                <div className="w-12 h-12 rounded-2xl bg-white shadow-sm flex items-center justify-center text-slate-400 group-hover:text-indigo-600 transition-colors">
                  <Shield className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-[10px] text-slate-500 uppercase font-bold tracking-widest mb-0.5">Role Authorization</p>
                  <p className="font-bold">{profile?.role}</p>
                </div>
              </div>

              <div className="flex items-center gap-6 p-6 bg-slate-50 rounded-3xl group hover:bg-white hover:shadow-md transition-all border border-transparent hover:border-slate-100">
                <div className="w-12 h-12 rounded-2xl bg-white shadow-sm flex items-center justify-center text-slate-400 group-hover:text-indigo-600 transition-colors">
                  <Calendar className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-[10px] text-slate-500 uppercase font-bold tracking-widest mb-0.5">Member Since</p>
                  <p className="font-bold">{formatDate(profile?.createdAt)}</p>
                </div>
              </div>
            </div>

            <div className="pt-8 border-t border-slate-100 text-center">
              <p className="text-slate-400 text-sm italic">Account management is handled via the institutional central portal.</p>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
