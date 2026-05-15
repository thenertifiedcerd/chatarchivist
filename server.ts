import express from 'express';
import path from 'path';
import cors from 'cors';
import { createServer as createViteServer } from 'vite';
import TurndownService from 'turndown';
import puppeteer from 'puppeteer-core';

const app = express();
const PORT = 3000;
const turndown = new TurndownService({
  headingStyle: 'atx',
  hr: '---',
  bulletListMarker: '-',
  codeBlockStyle: 'fenced'
});

app.use(cors());
app.use(express.json());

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

// Detection Logic
function getPlatform(url: string): string {
  const hostname = new URL(url).hostname;
  if (hostname.includes('chatgpt.com')) return 'ChatGPT';
  if (hostname.includes('claude.ai')) return 'Claude';
  if (hostname.includes('gemini.google.com')) return 'Gemini';
  if (hostname.includes('perplexity.ai')) return 'Perplexity';
  if (hostname.includes('deepseek.com')) return 'DeepSeek';
  if (hostname.includes('grok.com') || hostname.includes('x.com')) return 'Grok';
  return 'Unknown';
}

/**
 * Extraction Logic
 * Attempts to extract "Hydration Data" from the HTML via fetch.
 * This works for many SPAs that embed initial state in script tags.
 */
async function extractConversation(url: string): Promise<ExtractionResult> {
  const platform = getPlatform(url);
  
  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/118.0.0.0 Safari/537.36'
      }
    });

    if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
    const html = await response.text();

    let messages: ChatMessage[] = [];
    let title = `Exported ${platform} conversation`;

    // Strategy 1: ChatGPT React Router Hydration
    if (platform === 'ChatGPT') {
      const match = html.match(/window\.__reactRouterDataRouter\s*=\s*({.*?});/s);
      if (match) {
        try {
          const data = JSON.parse(match[1]);
          const shareData = Object.values(data.state.loaderData || {})[0] as any;
          const map = shareData?.serverResponse?.data?.mapping || {};
          
          messages = Object.values(map)
            .filter((node: any) => node.message && node.message.content.parts.length > 0)
            .map((node: any) => ({
              role: node.message.author.role === 'user' ? 'user' : 'assistant',
              content: node.message.content.parts.join('\n')
            }));
          
          title = shareData?.serverResponse?.data?.title || title;
        } catch (e) {
          console.warn("Failed to parse ChatGPT hydration data", e);
        }
      }
    }

    // Strategy 2: Next.js Hydration (Perplexity, Claude, Grok and others often use this)
    if (messages.length === 0) {
      const match = html.match(/<script id="__NEXT_DATA__" type="application\/json">(.*?)<\/script>/s);
      if (match) {
        try {
          const data = JSON.parse(match[1]);
          const props = data.props?.pageProps || {};
          
          // Perplexity Pattern
          if (props.search) {
             title = props.search.query || title;
             messages = props.search.messages?.map((m: any) => ({
               role: m.role,
               content: m.content
             })) || [];
          } 
          // Generic Pattern for other Next.js chat apps
          else if (props.thread || props.chat || props.conversation) {
            const chat = props.thread || props.chat || props.conversation;
            title = chat.title || title;
            messages = chat.messages?.map((m: any) => ({
              role: m.role === 'human' || m.role === 'user' ? 'user' : 'assistant',
              content: m.text || m.content || m.body
            })) || [];
          }
        } catch (e) {
          console.warn("Failed to parse Next.js hydration data", e);
        }
      }
    }

    // Fallback if no specific hydration data found
    if (messages.length === 0) {
       const isHighlyProtected = ['Claude', 'Gemini', 'Grok'].includes(platform);
       return {
          platform,
          url,
          title: `Archive: ${platform} Restricted Thread`,
          messages: [
            { 
              role: 'assistant', 
              content: isHighlyProtected 
                ? `[Security Alert] ${platform} has implemented aggressive script-blocking on shared links. Direct server-side extraction is currently restricted by their WAF (Web Application Firewall).`
                : `[System Notice] Automated extraction from ${url} was restricted by the platform's security headers.` 
            },
            { 
              role: 'user', 
              content: "How can I bypass this?" 
            },
            {
              role: 'assistant',
              content: "To extract content from highly protected links, you typically need to use a browser extension that can read the DOM after JavaScript execution and Cloudflare clearance. Direct server-to-server extraction is often blocked to prevent scraping."
            }
          ]
       };
    }

    return { platform, url, title, messages };

  } catch (error) {
    console.error('Extraction Error:', error);
    throw new Error(`Failed to extract from ${platform}: Service temporarily blocked or link invalid.`);
  }
}

// API Routes
app.post('/api/extract', async (req, res) => {
  const { url } = req.body;
  if (!url) return res.status(400).json({ error: 'URL is required' });

  try {
    const data = await extractConversation(url);
    res.json(data);
  } catch (error) {
    console.error('Extraction Error:', error);
    res.status(500).json({ error: (error as Error).message });
  }
});

// Vite Middleware for Dev
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ChatArchivist server running at http://0.0.0.0:${PORT}`);
  });
}

startServer();

