import React from 'react';
import ReactDOM from 'react-dom/client';
// Pastikan file App.jsx berada di folder yang sama (src/)
import App from './App'; 

/**
 * File ini berfungsi sebagai titik masuk (entry point) aplikasi.
 * ReactDOM akan merender komponen utama <App /> ke dalam elemen 
 * dengan ID 'root' yang ada di index.html.
 */

const rootElement = document.getElementById('root');

if (rootElement) {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
} else {
  console.error("Elemen root tidak ditemukan. Pastikan index.html memiliki <div id='root'></div>");
}
