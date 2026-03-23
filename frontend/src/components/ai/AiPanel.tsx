import React, { useState } from 'react';
import { aiApi } from '../../api/ai';
import { Spinner } from '../common/Spinner';
import type { AiAnalysis } from '../../types';

interface Props {
  documentId: string;
  analysis: AiAnalysis | undefined;
  onAnalyzed: (analysis: AiAnalysis) => void;
  onFieldsDetected?: () => void;
}

export function AiPanel({ documentId, analysis, onAnalyzed, onFieldsDetected }: Props) {
  const [loading, setLoading] = useState(false);
  const [chatQ, setChatQ] = useState('');
  const [chatA, setChatA] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  const handleAnalyze = async () => {
    setLoading(true);
    try {
      const result = await aiApi.analyze(documentId);
      onAnalyzed(result);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Analysis failed');
    } finally {
      setLoading(false);
    }
  };

  const handleDetectFields = async () => {
    setLoading(true);
    try {
      await aiApi.detectFields(documentId, { autoCreate: true });
      onFieldsDetected?.();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Field detection failed');
    } finally {
      setLoading(false);
    }
  };

  const handleChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatQ.trim()) return;
    setChatLoading(true);
    try {
      const { answer } = await aiApi.chat(documentId, chatQ);
      setChatA(answer);
    } catch (err) {
      setChatA('Error: ' + (err instanceof Error ? err.message : 'Failed'));
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <button onClick={handleAnalyze} disabled={loading} className="btn-primary flex-1 flex items-center justify-center gap-2">
          {loading ? <Spinner size="sm" /> : (
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
            </svg>
          )}
          Analyze Document
        </button>
        <button onClick={handleDetectFields} disabled={loading} className="btn-secondary flex-1">
          Auto-Detect Fields
        </button>
      </div>

      {analysis && (
        <div className="space-y-3">
          <div className="p-3 bg-purple-50 rounded-lg border border-purple-200">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-semibold text-purple-700 uppercase tracking-wide">
                {analysis.documentType}
              </span>
              <span className="text-xs text-purple-500">
                {Math.round(analysis.confidence * 100)}% confidence
              </span>
            </div>
            <p className="text-sm text-gray-700">{analysis.summary}</p>
          </div>

          {analysis.workflowSuggestion && (
            <div className="p-3 bg-blue-50 rounded-lg border border-blue-200">
              <p className="text-xs font-semibold text-blue-700 mb-1">Workflow Suggestion</p>
              <p className="text-sm text-gray-700">
                <span className="font-medium capitalize">{analysis.workflowSuggestion.type}</span> signing —{' '}
                {analysis.workflowSuggestion.reason}
              </p>
              <p className="text-xs text-blue-600 mt-1">
                Est. {analysis.workflowSuggestion.estimatedCompletionDays} days to complete
              </p>
            </div>
          )}

          {analysis.riskFlags.length > 0 && (
            <div className="p-3 bg-orange-50 rounded-lg border border-orange-200">
              <p className="text-xs font-semibold text-orange-700 mb-1">Risk Flags</p>
              <ul className="space-y-1">
                {analysis.riskFlags.map((flag, i) => (
                  <li key={i} className="text-sm text-gray-700 flex items-start gap-1">
                    <span className="text-orange-500 mt-0.5">•</span> {flag}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {analysis.suggestedSigners.length > 0 && (
            <div className="p-3 bg-green-50 rounded-lg border border-green-200">
              <p className="text-xs font-semibold text-green-700 mb-1">Suggested Signers</p>
              <ul className="space-y-1">
                {analysis.suggestedSigners.map((s, i) => (
                  <li key={i} className="text-sm text-gray-700">
                    <span className="font-medium">{s.role}</span>: {s.description}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {analysis.keyDates.length > 0 && (
            <div className="p-3 bg-gray-50 rounded-lg border border-gray-200">
              <p className="text-xs font-semibold text-gray-600 mb-1">Key Dates</p>
              <ul className="space-y-1">
                {analysis.keyDates.map((d, i) => (
                  <li key={i} className="text-sm text-gray-700">
                    <span className="font-medium">{d.label}</span>: {d.date}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* AI Chat */}
      <div className="border-t border-gray-200 pt-3">
        <p className="text-xs font-semibold text-gray-600 mb-2">Ask AI about this document</p>
        <form onSubmit={handleChat} className="flex gap-2">
          <input
            type="text"
            className="input flex-1 text-sm"
            value={chatQ}
            onChange={(e) => setChatQ(e.target.value)}
            placeholder="What are the key obligations?"
          />
          <button type="submit" disabled={chatLoading} className="btn-primary px-3">
            {chatLoading ? <Spinner size="sm" /> : 'Ask'}
          </button>
        </form>
        {chatA && (
          <div className="mt-2 p-3 bg-gray-50 rounded-lg text-sm text-gray-700 whitespace-pre-wrap">
            {chatA}
          </div>
        )}
      </div>
    </div>
  );
}
