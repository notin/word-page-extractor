'use client';

import { useState } from 'react';

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [startPage, setStartPage] = useState('1');
  const [endPage, setEndPage] = useState('1');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    success: boolean;
    outputPath?: string;
    outputFileName?: string;
    message?: string;
    error?: string;
    details?: string;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setResult({ success: false, error: 'Please select a Word document' });
      return;
    }

    const start = parseInt(startPage, 10);
    const end = parseInt(endPage, 10);
    if (isNaN(start) || isNaN(end) || start < 1 || end < 1) {
      setResult({ success: false, error: 'Invalid page range' });
      return;
    }
    if (start > end) {
      setResult({ success: false, error: 'Start page must be ≤ end page' });
      return;
    }

    setLoading(true);
    setResult(null);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('startPage', startPage);
      formData.append('endPage', endPage);

      const res = await fetch('/api/extract-pages', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        setResult({
          success: false,
          error: data.error || 'Extraction failed',
          details: data.details,
        });
      } else {
        setResult({
          success: true,
          outputPath: data.outputPath,
          outputFileName: data.outputFileName,
          message: data.message,
        });
      }
    } catch (err) {
      setResult({
        success: false,
        error: 'Network error',
        details: err instanceof Error ? err.message : 'Unknown error',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 font-sans">
      <div className="max-w-2xl mx-auto px-6 py-16">
        <header className="mb-12">
          <h1 className="text-3xl font-bold tracking-tight text-amber-400">
            Word Page Extractor
          </h1>
          <p className="mt-2 text-slate-400">
            Extract a page range from a Word document into a new file. The
            original file is never modified.
          </p>
        </header>

        <form
          onSubmit={handleSubmit}
          className="space-y-6 p-6 rounded-xl bg-slate-900/50 border border-slate-700/50"
        >
          <div>
            <label
              htmlFor="file"
              className="block text-sm font-medium text-slate-300 mb-2"
            >
              Word Document (.docx)
            </label>
            <input
              id="file"
              type="file"
              accept=".docx"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="block w-full text-sm text-slate-300 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-amber-500/20 file:text-amber-400 hover:file:bg-amber-500/30 file:cursor-pointer"
            />
            {file && (
              <p className="mt-1.5 text-xs text-slate-500">
                Selected: {file.name}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="startPage"
                className="block text-sm font-medium text-slate-300 mb-2"
              >
                Start Page
              </label>
              <input
                id="startPage"
                type="number"
                min={1}
                value={startPage}
                onChange={(e) => setStartPage(e.target.value)}
                className="w-full px-4 py-2 rounded-lg bg-slate-800 border border-slate-600 text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500"
                placeholder="1"
              />
            </div>
            <div>
              <label
                htmlFor="endPage"
                className="block text-sm font-medium text-slate-300 mb-2"
              >
                End Page
              </label>
              <input
                id="endPage"
                type="number"
                min={1}
                value={endPage}
                onChange={(e) => setEndPage(e.target.value)}
                className="w-full px-4 py-2 rounded-lg bg-slate-800 border border-slate-600 text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500"
                placeholder="1"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-4 rounded-lg bg-amber-500 text-slate-900 font-semibold hover:bg-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:ring-offset-2 focus:ring-offset-slate-950 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? 'Extracting...' : 'Extract Pages'}
          </button>
        </form>

        {result && (
          <div
            className={`mt-6 p-6 rounded-xl border ${
              result.success
                ? 'bg-emerald-950/30 border-emerald-700/50'
                : 'bg-red-950/30 border-red-700/50'
            }`}
          >
            {result.success ? (
              <>
                <p className="text-emerald-400 font-medium">{result.message}</p>
                {result.outputPath && (
                  <div className="mt-4 p-4 rounded-lg bg-slate-900/80 border border-slate-700">
                    <p className="text-xs font-medium text-slate-500 uppercase tracking-wider mb-2">
                      New Document Location
                    </p>
                    <code className="block text-sm text-amber-300/90 break-all">
                      {result.outputPath}
                    </code>
                    <p className="mt-2 text-xs text-slate-500">
                      Saved as: {result.outputFileName}
                    </p>
                  </div>
                )}
              </>
            ) : (
              <>
                <p className="text-red-400 font-medium">{result.error}</p>
                {result.details && (
                  <p className="mt-2 text-sm text-slate-400">{result.details}</p>
                )}
              </>
            )}
          </div>
        )}

        <p className="mt-8 text-xs text-slate-600">
          Note: Page extraction relies on explicit page breaks (Insert → Page
          Break) in the document. Automatic pagination is not detected.
        </p>
      </div>
    </main>
  );
}
