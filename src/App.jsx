import React, { useState, useEffect } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithCustomToken, signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, collection, onSnapshot, addDoc, query, serverTimestamp } from 'firebase/firestore';
import { 
  Mail, 
  Sparkles, 
  RefreshCcw, 
  CheckCircle2, 
  LogOut,
  Clock,
  Inbox,
  AlertCircle,
  Loader2
} from 'lucide-react';

// Fungsi bantuan untuk mengambil config Firebase secara aman
const getFirebaseConfig = () => {
  try {
    if (typeof __firebase_config !== 'undefined') return JSON.parse(__firebase_config);
    
    const envConfig = typeof process !== 'undefined' ? process.env.VITE_FIREBASE_CONFIG : null;
    if (envConfig) return JSON.parse(envConfig);

    return {
      apiKey: "API_KEY_ANDA_DI_SINI", 
      authDomain: "project-anda.firebaseapp.com",
      projectId: "project-anda",
      storageBucket: "project-anda.appspot.com",
      messagingSenderId: "12345",
      appId: "1:12345:web:6789"
    };
  } catch (e) {
    return null;
  }
};

const firebaseConfig = getFirebaseConfig();
const isValidConfig = firebaseConfig && firebaseConfig.apiKey !== "API_KEY_ANDA_DI_SINI";

let app, auth, db;
if (isValidConfig) {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
}

const appId = typeof __app_id !== 'undefined' ? __app_id : 'gmail-ai-automator';

const App = () => {
  const [user, setUser] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [isScanning, setIsScanning] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState(!isValidConfig ? "Konfigurasi Firebase tidak ditemukan." : null);

  useEffect(() => {
    if (!isValidConfig) return;

    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) {
        setError("Gagal masuk ke sistem.");
      }
    };
    initAuth();

    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    // RULE 3: Auth Before Queries & Guard
    if (!user || !isValidConfig) return;

    // RULE 1: Menggunakan path yang benar sesuai aturan segmen ganjil untuk koleksi
    // Path: /artifacts/{appId}/users/{userId}/{collectionName}
    const tasksCollection = collection(db, 'artifacts', appId, 'users', user.uid, 'tasks');
    
    // RULE 2: No Complex Queries (Gunakan onSnapshot sederhana)
    const unsubscribe = onSnapshot(tasksCollection, 
      (snapshot) => {
        const taskList = [];
        snapshot.forEach((doc) => {
          const data = doc.data();
          taskList.push({ 
            id: doc.id, 
            ...data,
            // Pastikan timestamp dikonversi ke string/angka agar tidak menyebabkan error render objek
            createdAt: data.createdAt?.seconds ? data.createdAt.seconds * 1000 : Date.now()
          });
        });
        // Sortir di memori JavaScript
        setTasks(taskList.sort((a, b) => b.createdAt - a.createdAt));
      }, 
      (err) => {
        console.error("Firestore error:", err);
      }
    );

    return () => unsubscribe();
  }, [user]);

  const handleScan = async () => {
    if (!user || isScanning) return;
    setIsScanning(true);
    setStatus('Mencari email baru...');

    try {
      const tasksCollection = collection(db, 'artifacts', appId, 'users', user.uid, 'tasks');
      await addDoc(tasksCollection, {
        title: "Tugas Otomatis dari Email",
        description: "Menganalisis permintaan reservasi dari klien.",
        status: "pending",
        createdAt: serverTimestamp()
      });
      
      setTimeout(() => {
        setStatus('Selesai!');
        setIsScanning(false);
      }, 2000);
    } catch (err) {
      setError("Gagal menambahkan tugas.");
      setIsScanning(false);
    }
  };

  if (!isValidConfig) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-sm border border-slate-100 p-8 text-center">
          <AlertCircle className="w-12 h-12 text-amber-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-slate-900 mb-2">Konfigurasi Dibutuhkan</h2>
          <p className="text-slate-500 text-sm mb-6">Sila masukkan API Key Firebase Anda di Vercel Environment Variables.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Mail className="text-indigo-600 w-5 h-5" />
              <h1 className="text-xl font-black text-slate-900 tracking-tight">Gmail AI Task Automator</h1>
            </div>
            <p className="text-slate-500 text-xs">ID Pengguna: <span className="font-mono">{user?.uid}</span></p>
          </div>
          
          <button 
            onClick={handleScan}
            disabled={isScanning}
            className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white px-6 py-3 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-lg shadow-indigo-100"
          >
            {isScanning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {isScanning ? 'Memproses...' : 'Scan Email Baru'}
          </button>
        </header>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
            <div className="bg-blue-50 w-10 h-10 rounded-xl flex items-center justify-center mb-4">
              <Inbox className="text-blue-600 w-5 h-5" />
            </div>
            <div className="text-2xl font-black text-slate-900">{tasks.length}</div>
            <div className="text-slate-500 text-xs font-medium uppercase tracking-wider">Total Tugas</div>
          </div>
          <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
            <div className="bg-amber-50 w-10 h-10 rounded-xl flex items-center justify-center mb-4">
              <Clock className="text-amber-600 w-5 h-5" />
            </div>
            <div className="text-2xl font-black text-slate-900">
              {tasks.filter(t => t.status === 'pending').length}
            </div>
            <div className="text-slate-500 text-xs font-medium uppercase tracking-wider">Menunggu</div>
          </div>
          <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
            <div className="bg-emerald-50 w-10 h-10 rounded-xl flex items-center justify-center mb-4">
              <CheckCircle2 className="text-emerald-600 w-5 h-5" />
            </div>
            <div className="text-2xl font-black text-slate-900">
              {tasks.filter(t => t.status === 'completed').length}
            </div>
            <div className="text-slate-500 text-xs font-medium uppercase tracking-wider">Selesai</div>
          </div>
        </div>

        {/* Task List */}
        <div className="space-y-4">
          <h3 className="text-sm font-bold text-slate-400 uppercase tracking-widest px-2">Daftar Aktivitas Terkini</h3>
          {tasks.length === 0 ? (
            <div className="bg-white rounded-3xl border border-dashed border-slate-200 p-12 text-center">
              <p className="text-slate-400 text-sm">Belum ada tugas otomatis. Klik scan untuk memulai.</p>
            </div>
          ) : (
            tasks.map((task) => (
              <div key={task.id} className="bg-white p-5 rounded-3xl border border-slate-100 shadow-sm flex items-center gap-4 group hover:border-indigo-200 transition-colors">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                  task.status === 'completed' ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-50 text-slate-400'
                }`}>
                  <CheckCircle2 size={20} />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-sm font-bold text-slate-900 truncate">{task.title}</h4>
                  <p className="text-xs text-slate-500 truncate">{task.description}</p>
                </div>
                <div className="text-[10px] font-bold text-slate-300 whitespace-nowrap">
                  {new Date(task.createdAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                </div>
              </div>
            ))
          )}
        </div>

        {status && (
          <div className="fixed bottom-8 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-xs font-bold py-3 px-6 rounded-full shadow-2xl animate-bounce">
            {status}
          </div>
        )}
      </div>
    </div>
  );
};

export default App;
