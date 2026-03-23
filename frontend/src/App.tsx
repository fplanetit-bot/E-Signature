import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Dashboard } from './pages/Dashboard';
import { DocumentDetail } from './pages/DocumentDetail';
import { SigningPage } from './pages/SigningPage';
import { Settings } from './pages/Settings';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/documents/:id" element={<DocumentDetail />} />
        <Route path="/sign/:token" element={<SigningPage />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={
          <div className="flex flex-col items-center justify-center min-h-screen text-gray-500">
            <p className="text-6xl font-bold text-gray-200">404</p>
            <p className="mt-2">Page not found</p>
          </div>
        } />
      </Routes>
    </BrowserRouter>
  );
}
