/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { 
  Download, 
  Link as LinkIcon, 
  FileText, 
  FileJson, 
  AlertCircle, 
  CheckCircle2, 
  Loader2,
  ExternalLink,
  ChevronRight,
  ShieldCheck,
  Zap,
  Github,
  MousePointer2,
  Info
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

interface ExtractionResult {
  title: string;
  messages: ChatMessage[];
  platform: string;
  url: string;
}

export default function App() {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ExtractionResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Handle incoming data from Bookmarklet
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const importedData = params.get('import');
    if (importedData) {
      try {
        const decoded = JSON.parse(decodeURIComponent(importedData));
        setResult(decoded);
        // Clean URL without losing state
        window.history.replaceState({}, document.title, window.location.pathname);
      } catch (e) {
        setError('Failed to parse imported data');
      }
    }
  }, []);

  const copyBookmarklet = () => {
    navigator.clipboard.writeText(bookmarkletCode);
    alert('Extraction script copied to clipboard!');
  };

  const bookmarkletCode = `javascript:(function(){
    const h = window.location.hostname;
    const d = {
      title: document.title || 'AI Chat Export',
      url: window.location.href,
      platform: 'Unknown',
      messages: []
    };
    if (h.includes('chatgpt.com')) {
      d.platform = 'ChatGPT';
      document.querySelectorAll('[data-message-author-role]').forEach(el => {
        const r = el.getAttribute('data-message-author-role');
        const c = el.querySelector('.markdown') || el.querySelector('.prose') || el;
        d.messages.push({
          role: r === 'user' ? 'user' : 'assistant',
          content: c.innerText.trim()
        });
      });
    } else if (h.includes('claude.ai')) {
      d.platform = 'Claude';
      document.querySelectorAll('[data-testid="user-message"], .font-claude-message, .claude-message, .font-claude-response').forEach(el => {
        const u = el.getAttribute('data-testid') === 'user-message' || el.classList.contains('user-message');
        d.messages.push({
          role: u ? 'user' : 'assistant',
          content: el.innerText.trim()
        });
      });
    } else if (h.includes('gemini.google.com')) {
      d.platform = 'Gemini';
      document.querySelectorAll('user-query, model-response, .model-response-text, .user-query-content').forEach(el => {
        const t = el.tagName.toLowerCase();
        const u = t === 'user-query' || el.classList.contains('user-query-content-content') || el.closest('user-query');
        d.messages.push({
          role: u ? 'user' : 'assistant',
          content: el.innerText.trim()
        });
      });
    } else if (h.includes('perplexity.ai')) {
      d.platform = 'Perplexity';
      const s = document.getElementById('__NEXT_DATA__');
      if (s) {
        const j = JSON.parse(s.innerText);
        const m = j.props?.pageProps?.search?.messages || [];
        if (m.length > 0) d.messages = m.map(x => ({ role: x.role, content: x.content }));
      }
      if (d.messages.length === 0) {
        document.querySelectorAll('.prose').forEach((el, i) => {
          d.messages.push({ role: i % 2 === 0 ? 'user' : 'assistant', content: el.innerText.trim() });
        });
      }
    } else {
      document.querySelectorAll('.prose, .markdown, article, .message').forEach((el, i) => {
        d.messages.push({ role: i % 2 === 0 ? 'user' : 'assistant', content: el.innerText.trim() });
      });
    }
    d.messages = d.messages.filter(m => m.content.length > 0);
    if (d.messages.length > 0) {
      window.open(\`${window.location.origin}?import=\${encodeURIComponent(JSON.stringify(d))}\`, '_blank');
    } else {
      alert('Capture failed. No messages detected.');
    }
  })();`.replace(/\n/g, '').replace(/\s{2,}/g, ' ');

  const handleExtract = async () => {
    if (!url) return;
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch('/api/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to extract content');
      }

      const data = await response.json();
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred');
    } finally {
      setLoading(false);
    }
  };

  const exportAsMarkdown = () => {
    if (!result) return;
    const md = `# ${result.title}\n\nSource: ${result.url}\n\n---\n\n` + 
      result.messages.map(m => `### ${m.role === 'user' ? 'User' : 'AI'}\n\n${m.content}\n\n---`).join('\n\n');
    
    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${result.title.replace(/\s+/g, '_')}.md`;
    a.click();
  };

  const exportAsJSON = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${result.title.replace(/\s+/g, '_')}.json`;
    a.click();
  };

  return (
    <div className="min-h-screen bg-bento-bg text-white font-sans selection:bg-accent-green/20 overflow-x-hidden">
      {/* Navigation */}
      <nav className="border-b border-bento-border bg-bento-bg/80 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-gradient-to-br from-accent-green to-accent-blue rounded-lg flex items-center justify-center shadow-[0_0_15px_-5px_rgba(0,255,136,0.5)]">
              <Zap className="w-5 h-5 text-black" fill="currentColor" />
            </div>
            <span className="font-bold tracking-tight text-xl uppercase italic">Archivist</span>
          </div>
          <div className="flex items-center gap-6">
            <a href="https://github.com" className="text-white/40 hover:text-white transition-colors">
              <Github className="w-5 h-5" />
            </a>
          </div>
        </div>
      </nav>

      <main className="max-w-5xl mx-auto p-6 md:p-12">
        {/* Header Section */}
        <div className="mb-16 text-center max-w-2xl mx-auto">
          <motion.h1 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-4xl md:text-5xl font-black mb-4 tracking-tighter uppercase"
          >
            Extract AI Chats <span className="text-accent-green">Locally.</span>
          </motion.h1>
          <motion.p 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="text-white/50 text-lg leading-relaxed"
          >
            Skip the Cloudflare blocks. Run a simple script on any shared chat page to capture the conversation instantly.
          </motion.p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-16">
          {/* Step 1: Capture */}
          <motion.div 
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            className="bg-bento-card border border-bento-border rounded-3xl p-8 flex flex-col gap-8"
          >
            <div>
            <div className="flex items-center justify-between mb-6">
                <div className="w-10 h-10 bg-accent-green text-black rounded-full flex items-center justify-center font-black text-xl">1</div>
                <div className="px-2 py-1 bg-white/5 border border-white/10 rounded text-[9px] font-bold text-white/40 uppercase tracking-widest flex items-center gap-1.5">
                  <ShieldCheck className="w-3 h-3 text-accent-green" />
                  Desktop only
                </div>
              </div>
              <h2 className="text-2xl font-bold mb-3 uppercase tracking-tight">Capture Chat</h2>
              <p className="text-white/50 text-sm leading-relaxed mb-6">
                Most AI platforms block automated requests. This script runs in your browser to grab the data directly from the page.
              </p>
            </div>

            <div className="space-y-3">
              <button 
                onClick={copyBookmarklet}
                className="w-full bg-white text-black py-4 rounded-2xl font-black text-sm uppercase tracking-widest hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center justify-center gap-2 group"
              >
                <MousePointer2 className="w-4 h-4 group-hover:rotate-12 transition-transform" />
                Copy Extraction Script
              </button>
              <div className="text-[10px] text-white/30 text-center uppercase tracking-widest font-bold">
                Works on ChatGPT, Claude, Gemini & Perplexity
              </div>
            </div>

            <div className="bg-black/40 border border-white/5 rounded-2xl p-6 space-y-4">
              <div className="text-xs font-bold text-accent-green text-center uppercase tracking-widest">How to use</div>
              <div className="space-y-4">
                {[
                  { t: 'Copy the script above', d: 'The script is optimized for all major AI platforms.' },
                  { t: 'Open your Shared Link', d: 'Navigate to the Claude or Gemini chat you want to save.' },
                  { t: 'Run via Console', d: 'Paste (Ctrl+V) into the browser Console (F12) and press Enter.' }
                ].map((step, i) => (
                  <div key={i} className="flex gap-4">
                    <div className="text-[10px] font-bold text-white/20 mt-1">{i + 1}</div>
                    <div>
                      <div className="text-xs font-bold text-white/80">{step.t}</div>
                      <div className="text-[10px] text-white/30">{step.d}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>

          {/* Step 2: Export */}
          <motion.div 
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            className={`bg-bento-card border rounded-3xl p-8 flex flex-col items-center justify-center text-center transition-all ${
              result ? 'border-accent-green shadow-[0_0_40px_-10px_rgba(0,255,136,0.2)]' : 'border-bento-border'
            }`}
          >
            <AnimatePresence mode="wait">
              {result ? (
                <motion.div 
                  key="result"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="w-full h-full flex flex-col"
                >
                  <div className="w-16 h-16 bg-accent-green text-black rounded-full flex items-center justify-center mx-auto mb-6">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <h2 className="text-2xl font-bold mb-1 uppercase tracking-tight">Ready for Export</h2>
                  <p className="text-white/40 text-sm mb-12 truncate">{result.title}</p>

                  <div className="space-y-3 mt-auto">
                    <button 
                      onClick={exportAsMarkdown}
                      className="w-full bg-[#1A1A1A] border border-white/10 text-white py-4 rounded-2xl font-black text-sm uppercase tracking-widest hover:border-accent-green transition-all"
                    >
                      Export as Markdown (.md)
                    </button>
                    <button 
                      onClick={exportAsJSON}
                      className="w-full bg-[#1A1A1A] border border-white/10 text-white py-4 rounded-2xl font-black text-sm uppercase tracking-widest hover:border-accent-blue transition-all"
                    >
                      Export as JSON (.json)
                    </button>
                    <button 
                      onClick={() => setResult(null)}
                      className="text-[10px] text-white/20 hover:text-white uppercase tracking-widest font-bold pt-4"
                    >
                      Clear Data
                    </button>
                  </div>
                </motion.div>
              ) : (
                <div key="placeholder" className="opacity-30 flex flex-col items-center">
                  <div className="w-10 h-10 border-2 border-white text-white rounded-full flex items-center justify-center font-black text-xl mb-6">2</div>
                  <Download className="w-12 h-12 mb-6" strokeWidth={1} />
                  <h2 className="text-2xl font-bold mb-3 uppercase tracking-tight">Download results</h2>
                  <p className="text-sm px-8 leading-relaxed">
                    Once you run the script, it will automatically link back here to display and export your conversation.
                  </p>
                </div>
              )}
            </AnimatePresence>
          </motion.div>
        </div>

        {/* URL Input (Alternative) */}
        {!result && (
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-bento-card border border-bento-border rounded-3xl p-8 flex flex-col md:flex-row items-center gap-6"
          >
            <div className="shrink-0 text-center md:text-left">
              <div className="text-xs font-bold text-white/40 uppercase tracking-widest mb-1">Simple Mode</div>
              <div className="text-lg font-bold">Standard URL Fetcher</div>
            </div>
            <div className="flex-1 w-full relative">
              <input 
                type="text" 
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://chatgpt.com/share/..."
                className="w-full bg-black border border-bento-border rounded-2xl py-4 flex pl-6 pr-4 text-sm focus:outline-none focus:border-accent-green transition-all placeholder:text-white/20"
              />
            </div>
            <button 
              onClick={handleExtract}
              disabled={loading || !url}
              className="bg-accent-green text-black h-full px-10 py-4 rounded-2xl font-black text-sm uppercase tracking-widest hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-20"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'FETCH'}
            </button>
          </motion.div>
        )}
      </main>

      <footer className="py-16 text-center">
        <div className="max-w-5xl mx-auto px-6 border-t border-white/5 pt-12">
          <div className="text-[10px] font-bold text-white/20 uppercase tracking-[0.2em]">
            built for the open web • zero data retention • capture anything
          </div>
        </div>
      </footer>

      {/* Error Notification */}
      <AnimatePresence>
        {error && (
          <motion.div 
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 50 }}
            className="fixed bottom-8 left-0 right-0 z-50 flex justify-center px-6"
          >
            <div className="bg-accent-red text-black rounded-lg px-6 py-3 flex items-center gap-3 font-bold text-sm shadow-[0_0_30px_-5px_rgba(255,77,77,0.5)]">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              {error}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(255, 255, 255, 0.05);
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(255, 255, 255, 0.1);
        }
      `}</style>
    </div>
  );
}
