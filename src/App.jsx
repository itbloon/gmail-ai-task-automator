import React, { useState, useEffect, useCallback } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithCustomToken, signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, collection, doc, setDoc, onSnapshot, query, addDoc } from 'firebase/firestore';
import { 
  Mail, 
  Sparkles, 
  Calendar, 
  RefreshCcw, 
  CheckCircle2, 
  LogOut,
  ShieldCheck,
  Clock,
  Inbox,
  AlertCircle
} from 'lucide-react'; // Diperbaiki dari 'lucide-center' ke 'lucide-react'

// Konfigurasi Firebase & Global Variables
// Menggunakan pendekatan yang lebih kompatibel dengan berbagai target environment
const getFirebaseConfig = () => {
  try {
    if (typeof __firebase_config !== 'undefined') {
      return JSON.parse(__firebase_config);
    }
    // Fallback untuk environment Vercel/Vite
    const envConfig = import.meta.env?.VITE_FIREBASE_CONFIG;
    if (envConfig) return JSON.parse(envConfig);
  } catch (e) {
    console.error("Gagal memuat konfigurasi Firebase");
  }
  return {};
};

const firebaseConfig = getFirebaseConfig();
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'gmail-ai-automator';

const App = () => {
  const [user, setUser] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [isScanning, setIsScanning] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState(null);

  // KONFIGURASI GOOGLE - Menggunakan akses properti yang lebih aman
  const CLIENT_ID = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_CLIENT_ID) || ""; 
  const apiKey = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_GEMINI_API_KEY) || ""; 

  const SCOPES = "https://www.googleapis.com/auth/gmail.readonly";
  const DISCOVERY_DOC = "https://www.googleapis.com/discovery/v1/apis/gmail/v1/rest";

  // Inisialisasi Auth
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.error("Kesalahan Autentikasi:", err);
      }
    };
    initAuth();

    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser) {
        const savedToken = localStorage.getItem('gmail_token');
        if (savedToken) {
          setUser({ ...fbUser, name: "User Terhubung" });
        }
      } else {
        setUser(null);
      }
    });
    return () => unsubscribe();
  }, []);

  // Sinkronisasi Real-time Firestore
  useEffect(() => {
    if (!auth.currentUser) return;

    const tasksRef = collection(db, 'artifacts', appId, 'users', auth.currentUser.uid, 'tasks');
    
    const unsubscribe = onSnapshot(tasksRef, (snapshot) => {
      const taskList = [];
      snapshot.forEach((doc) => {
        taskList.push({ id: doc.id, ...doc.data() });
      });
      setTasks(taskList.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)));
    }, (err) => {
      console.error("Firestore Error:", err);
    });

    return () => unsubscribe();
  }, [auth.currentUser]);

  // Load Google SDK
  useEffect(() => {
    const loadScripts = () => {
      if (document.getElementById('google-gsi')) return;

      const gsiScript = document.createElement('script');
      gsiScript.id = 'google-gsi';
      gsiScript.src = "https://accounts.google.com/gsi/client";
      gsiScript.async = true;
      document.body.appendChild(gsiScript);

      const gapiScript = document.createElement('script');
      gapiScript.src = "https://apis.google.com/js/api.js";
      gapiScript.onload = () => {
        window.gapi.load('client', async () => {
          try {
            await window.gapi.client.init({ apiKey, discoveryDocs: [DISCOVERY_DOC] });
          } catch (e) {
            console.error("GAPI Gagal Inisialisasi", e);
          }
        });
      };
      document.body.appendChild(gapiScript);
    };
    loadScripts();
  }, [apiKey]);

  const callGemini = async (prompt, systemInstruction) => {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`;
    let retries = 5;
    for (let i = 0; i < retries; i++) {
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            systemInstruction: { parts: [{ text: systemInstruction }] },
            generationConfig: { responseMimeType: "application/json" }
          })
        });
        if (!response.ok) throw new Error("Gemini API Error");
        const data = await response.json();
        return data.candidates?.[0]?.content?.parts?.[0]?.text;
      } catch (err) {
        if (i === retries - 1) throw err;
        await new Promise(r => setTimeout(r, Math.pow(2, i) * 1000));
      }
    }
  };

  const handleLogin = () => {
    if (!window.google) {
      setError("Library Google belum siap. Mohon tunggu.");
      return;
    }
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPES,
      callback: (response) => {
        if (response.access_token) {
          localStorage.setItem('gmail_token', response.access_token);
          setUser({ ...auth.currentUser, name: "User Terhubung" });
          scanGmailInbox(response.access_token);
        }
      },
    });
    client.requestAccessToken();
  };

  const scanGmailInbox = async (token) => {
    if (!auth.currentUser) return;
    setIsScanning(true);
    setStatus('Menganalisis Inbox...');
    setError(null);
    
    try {
      const accessToken = token || localStorage.getItem('gmail_token');
      const response = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=5`, {
        headers: { 'Authorization': `Bearer ${accessToken}` }
      });
      const data = await response.json();

      if (data.messages) {
        const systemInstruction = `Anda asisten produktivitas. Ekstrak tugas dari email dalam JSON: {"task": "nama", "date": "waktu", "priority": "Tinggi/Sedang/Rendah", "summary": "singkat"}. Jika tidak ada tugas, balas {"task": null}.`;
        
        for (const msg of data.messages) {
          const detailRes = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${msg.id}`, {
            headers: { 'Authorization': `Bearer ${accessToken}` }
          });
          const detail = await detailRes.json();
          const resultText = await callGemini(`Email: ${detail.snippet}`, systemInstruction);
          
          if (resultText) {
            const parsed = JSON.parse(resultText);
            if (parsed.task) {
              const tasksRef = collection(db, 'artifacts', appId, 'users', auth.currentUser.uid, 'tasks');
              await addDoc(tasksRef, {
                ...parsed,
                emailId: msg.id,
                createdAt: Date.now()
              });
            }
          }
        }
      }
      setStatus('Selesai!');
    } catch (err) {
      setError("Gagal sinkronisasi. Pastikan token valid.");
    } finally {
      setTimeout(() => { setIsScanning(false); setStatus(''); }, 2000);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('gmail_token');
    setUser(null);
    setTasks([]);
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-indigo-50 flex flex-col items-center justify-center p-8 text-center">
        <Mail size={60} className="text-indigo-600 mb-6 animate-bounce" />
        <h1 className="text-2xl font-bold text-slate-900 mb-4 tracking-tight">Gmail AI Tasker</h1>
        <p className="text-slate-600 mb-8 text-sm max-w-xs">Ubah email menjadi daftar tugas secara otomatis dengan AI Gemini dan sinkronisasi real-time.</p>
        <button onClick={handleLogin} className="w-full max-w-xs bg-indigo-600 text-white font-bold py-4 rounded-2xl shadow-xl flex items-center justify-center gap-3 active:scale-95 transition-all">
          <img src="https://www.gstatic.com/images/branding/product/1x/gsa_512dp.png" className="w-6 h-6 bg-white rounded-full p-0.5" alt="G" />
          Hubungkan Akun Gmail
        </button>
        {error && <p className="mt-4 text-red-500 text-xs font-bold">{error}</p>}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-24">
      <header className="bg-white px-6 pt-12 pb-6 flex justify-between items-center border-b border-slate-100 sticky top-0 z-30 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-indigo-600 flex items-center justify-center text-white font-bold shadow-lg ring-2 ring-indigo-50">AI</div>
          <div>
            <h2 className="text-sm font-bold text-slate-800 tracking-tight">Cloud Sync Active</h2>
            <p className="text-[10px] text-green-500 font-bold flex items-center gap-1 uppercase tracking-widest">Live Database</p>
          </div>
        </div>
        <button onClick={handleLogout} className="p-2 text-slate-400 hover:text-red-500 transition-colors"><LogOut size={20} /></button>
      </header>

      <div className="p-6">
        <div className="bg-gradient-to-br from-indigo-600 to-indigo-800 rounded-[2.5rem] p-8 text-white shadow-xl relative overflow-hidden">
          <div className="relative z-10">
            <h3 className="text-xl font-bold mb-2">Scan Inbox Sekarang</h3>
            <p className="text-indigo-100 text-xs mb-6 opacity-80 leading-relaxed">AI akan mendeteksi tugas dari email terbaru dan menyimpannya secara otomatis.</p>
            <button 
              onClick={() => scanGmailInbox()}
              disabled={isScanning}
              className="bg-white text-indigo-600 px-8 py-4 rounded-2xl font-bold text-sm flex items-center gap-2 shadow-lg active:scale-95 transition-all disabled:opacity-50"
            >
              {isScanning ? <RefreshCcw size={18} className="animate-spin" /> : <RefreshCcw size={18} />}
              {isScanning ? "Menganalisis..." : "Sinkronisasi AI"}
            </button>
          </div>
          <Sparkles className="absolute -right-4 -bottom-4 w-32 h-32 text-white/10 rotate-12" />
        </div>
      </div>

      {(status || error) && (
        <div className={`mx-6 mb-6 p-4 rounded-2xl text-xs font-bold flex items-center gap-3 animate-in fade-in slide-in-from-top-2 border ${
          error ? 'bg-red-50 text-red-600 border-red-100' : 'bg-indigo-50 text-indigo-700 border-indigo-100'
        }`}>
          {error ? <AlertCircle size={16} /> : <Clock size={16} className="animate-pulse" />}
          {error || status}
        </div>
      )}

      <div className="px-6 space-y-4">
        <div className="flex justify-between items-center px-2">
           <h4 className="font-bold text-slate-800 text-sm tracking-tight">Tugas Terdeteksi ({tasks.length})</h4>
        </div>
        
        {tasks.length === 0 ? (
          <div className="bg-white rounded-[2.5rem] py-20 text-center border-2 border-dashed border-slate-200">
             <Inbox size={48} className="mx-auto mb-4 opacity-10 text-slate-900" />
             <p className="text-xs text-slate-400 font-bold px-10">Belum ada tugas. Silakan klik tombol sinkronisasi di atas.</p>
          </div>
        ) : (
          tasks.map((t) => (
            <div key={t.id} className="bg-white p-6 rounded-[2.2rem] shadow-sm border border-slate-100 animate-in zoom-in-95 duration-300">
              <div className="flex justify-between items-start mb-4">
                <span className={`text-[9px] px-3 py-1 rounded-full font-extrabold uppercase tracking-widest ${
                  t.priority === 'Tinggi' ? 'bg-red-100 text-red-600' : 'bg-indigo-100 text-indigo-600'
                }`}>{t.priority}</span>
                <div className="bg-indigo-50 p-1.5 rounded-full"><CheckCircle2 size={16} className="text-indigo-500" /></div>
              </div>
              <h5 className="font-bold text-slate-800 text-base mb-2 leading-tight">{t.task}</h5>
              <p className="text-xs text-slate-500 leading-relaxed mb-5">{t.summary}</p>
              <div className="flex items-center gap-2 text-[10px] font-bold text-slate-400 bg-slate-50 p-2.5 rounded-xl w-fit">
                <Calendar size={14} className="text-indigo-400" /> {t.date}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default App;
