'use client';

import { useState } from 'react';

export default function Home() {
  const [file, setFile] = useState<File | null>(null);

  // Mode state
  const [mode, setMode] = useState<'range' | 'chapter'>('range');

  // Page Range state
  const [startPage, setStartPage] = useState('1');
  const [endPage, setEndPage] = useState('1');

  // Chapter state
  const [chapters, setChapters] = useState<{ id: number; name: string }[]>([]);
  const [startChapterId, setStartChapterId] = useState<string>('');
  const [endChapterId, setEndChapterId] = useState<string>('');
  const [isScanning, setIsScanning] = useState(false);
  const [hasScanned, setHasScanned] = useState(false);

  // General state
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    success: boolean;
    outputPath?: string;
    outputFileName?: string;
    message?: string;
    error?: string;
    details?: string;
  } | null>(null);

  const handleScanChapters = async () => {
    if (!file) return;
    setIsScanning(true);
    setHasScanned(false);
    setChapters([]);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/scan-chapters', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (res.ok) {
        setChapters(data.chapters);
        setHasScanned(true);
      } else {
        setResult({
          success: false,
          error: data.error || 'Failed to scan chapters',
          details: data.details
        });
      }
    } catch (err) {
      setResult({
        success: false,
        error: 'Network error during scan',
        details: err instanceof Error ? err.message : 'Unknown error'
      });
    } finally {
      setIsScanning(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setResult({ success: false, error: 'Please select a Word document' });
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('mode', mode);

    if (mode === 'range') {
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
      formData.append('startPage', startPage);
      formData.append('endPage', endPage);
    } else {
      if (startChapterId === '' || endChapterId === '') {
        setResult({ success: false, error: 'Please select start and end chapters' });
        return;
      }
      const startIdx = parseInt(startChapterId, 10);
      const endIdx = parseInt(endChapterId, 10);

      if (startIdx > endIdx) {
        setResult({ success: false, error: 'Start chapter must be before or same as end chapter' });
        return;
      }

      formData.append('startChapterIndex', startChapterId); // These are indices from the scan result
      formData.append('endChapterIndex', endChapterId);
    }

    setLoading(true);
    setResult(null);

    try {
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
            Extract pages or chapters from a Word document into a new file. The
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
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setHasScanned(false);
                setChapters([]);
              }}
              className="block w-full text-sm text-slate-300 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-amber-500/20 file:text-amber-400 hover:file:bg-amber-500/30 file:cursor-pointer"
            />
            {file && (
              <p className="mt-1.5 text-xs text-slate-500">
                Selected: {file.name}
              </p>
            )}
          </div>

          <div className="flex space-x-4 border-b border-slate-700 mb-4">
            <button
              type="button"
              onClick={() => setMode('range')}
              className={`pb-2 px-1 text-sm font-medium transition-colors ${mode === 'range'
                ? 'border-b-2 border-amber-500 text-amber-500'
                : 'text-slate-400 hover:text-slate-200'
                }`}
            >
              Page Range
            </button>
            <button
              type="button"
              onClick={() => setMode('chapter')}
              className={`pb-2 px-1 text-sm font-medium transition-colors ${mode === 'chapter'
                ? 'border-b-2 border-amber-500 text-amber-500'
                : 'text-slate-400 hover:text-slate-200'
                }`}
            >
              Chapter Selection
            </button>
          </div>

          {mode === 'range' && (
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
          )}

          {mode === 'chapter' && (
            <div className="space-y-4">
              {!hasScanned ? (
                <div className="text-center py-4">
                  <p className="text-sm text-slate-400 mb-3">
                    Scan document to detect chapters (looks for "Chapter:")
                  </p>
                  <button
                    type="button"
                    onClick={handleScanChapters}
                    disabled={!file || isScanning}
                    className="px-4 py-2 rounded-lg bg-slate-800 border border-slate-600 text-amber-400 hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium text-sm"
                  >
                    {isScanning ? 'Scanning...' : 'Scan Chapters'}
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="startChapter" className="block text-sm font-medium text-slate-300 mb-2">
                      Start Chapter
                    </label>
                    <select
                      id="startChapter"
                      value={startChapterId}
                      onChange={(e) => {
                        setStartChapterId(e.target.value);
                        // Auto-set end charpter if not set or if less than new start
                        if (endChapterId === '' || parseInt(e.target.value) > parseInt(endChapterId)) {
                          setEndChapterId(e.target.value);
                        }
                      }}
                      className="w-full px-4 py-2 rounded-lg bg-slate-800 border border-slate-600 text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 appearance-none"
                    >
                      <option value="" disabled>Select Chapter</option>
                      {chapters.map((ch) => (
                        <option key={ch.id} value={ch.id}>
                          {ch.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="endChapter" className="block text-sm font-medium text-slate-300 mb-2">
                      End Chapter
                    </label>
                    <select
                      id="endChapter"
                      value={endChapterId}
                      onChange={(e) => setEndChapterId(e.target.value)}
                      className="w-full px-4 py-2 rounded-lg bg-slate-800 border border-slate-600 text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 appearance-none"
                    >
                      <option value="" disabled>Select Chapter</option>
                      {chapters.map((ch) => (
                        <option key={ch.id} value={ch.id} disabled={parseInt(startChapterId) > ch.id}>
                          {ch.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-2 text-right">
                    <button
                      type="button"
                      onClick={handleScanChapters}
                      className="text-xs text-slate-500 hover:text-amber-400 underline"
                    >
                      Re-scan Chapters
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || (mode === 'chapter' && !hasScanned)}
            className="w-full py-3 px-4 rounded-lg bg-amber-500 text-slate-900 font-semibold hover:bg-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:ring-offset-2 focus:ring-offset-slate-950 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? 'Extracting...' : 'Extract Content'}
          </button>
        </form>

        {result && (
          <div
            className={`mt-6 p-6 rounded-xl border ${result.success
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
          Chapter extraction relies on paragraphs containing "Chapter:".
        </p>
      </div>
    </main>
  );
}
