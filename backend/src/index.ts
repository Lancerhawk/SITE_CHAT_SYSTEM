import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { MCPServer } from './mcp/server';
import { SessionManager } from './session-manager';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Initialize MCP Server and Session Manager
const mcpServer = new MCPServer();
const sessionManager = new SessionManager(mcpServer);

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Connect endpoint - receives pub token and fetches website data
app.post('/api/connect', async (req, res) => {
  try {
    const { pubToken } = req.body;

    if (!pubToken) {
      return res.status(400).json({ error: 'Pub token is required' });
    }

    // Fetch website data from SleekCMS
    const websiteData = await fetchWebsiteData(pubToken);

    // Create a new session
    const sessionId = sessionManager.createSession(websiteData);

    res.json({
      sessionId,
      websiteData,
      message: 'Connected successfully',
    });
  } catch (error: any) {
    console.error('Connect error:', error);
    res.status(500).json({
      error: error.message || 'Failed to connect to SleekCMS',
    });
  }
});

// Chat endpoint - handles user prompts
app.post('/api/chat', async (req, res) => {
  try {
    const { sessionId, prompt } = req.body;

    if (!sessionId || !prompt) {
      return res.status(400).json({ error: 'Session ID and prompt are required' });
    }

    const response = await sessionManager.handleChat(sessionId, prompt);

    res.json({
      response,
      sessionId,
    });
  } catch (error: any) {
    console.error('Chat error:', error);
    res.status(500).json({
      error: error.message || 'Failed to process chat request',
    });
  }
});

// End session endpoint
app.post('/api/end-session', (req, res) => {
  try {
    const { sessionId } = req.body;

    if (!sessionId) {
      return res.status(400).json({ error: 'Session ID is required' });
    }

    sessionManager.endSession(sessionId);

    res.json({
      message: 'Session ended successfully',
    });
  } catch (error: any) {
    console.error('End session error:', error);
    res.status(500).json({
      error: error.message || 'Failed to end session',
    });
  }
});

// Fetch website data from SleekCMS API
async function fetchWebsiteData(rawPubToken: string): Promise<any> {
  try {
    const normalized = rawPubToken.trim();
    const analysis = analyzePubToken(normalized);

    const endpointCandidates = buildEndpointCandidates(analysis);
    const authCandidates = buildAuthHeaderCandidates(analysis);

    for (const endpoint of endpointCandidates) {
      for (const authHeader of authCandidates) {
        try {
          const response = await fetch(endpoint, {
            headers: {
              Authorization: authHeader,
            },
          });

          if (response.ok) {
            return response.json();
          }

          if (response.status !== 401) {
            const errorText = await response.text();
            throw new Error(
              `Failed to fetch website data: ${response.status} ${response.statusText} - ${errorText}`
            );
          }
        } catch (innerError) {
          // Try next candidate
          continue;
        }
      }
    }

    throw new Error(
      'Unable to fetch SleekCMS data. Please verify your pub token and ensure it is still active.'
    );
  } catch (error: any) {
    throw new Error(`Error fetching website data: ${error.message}`);
  }
}

interface TokenAnalysis {
  raw: string;
  siteId?: string;
  url?: string;
  potentialSecrets: string[];
}

function analyzePubToken(token: string): TokenAnalysis {
  const result: TokenAnalysis = {
    raw: token,
    potentialSecrets: [],
  };

  // Format: pub-<siteId>-<secret>
  const pubMatch = token.match(/^pub-([^-]+)-(.*)$/);
  if (pubMatch) {
    result.siteId = pubMatch[1];
    result.potentialSecrets.push(pubMatch[2]);
  }

  // Full URL format
  if (token.startsWith('http')) {
    try {
      const url = new URL(token);
      const segments = url.pathname.split('/').filter(Boolean);
      if (!result.siteId && segments.length > 0) {
        result.siteId = segments[0];
      }
      if (segments.length > 1) {
        result.potentialSecrets.push(segments[segments.length - 1]);
      }
      result.url = token;
    } catch {
      // Ignore invalid URLs
    }
  }

  // Format: siteId/tag
  if (!token.startsWith('http') && token.includes('/')) {
    const segments = token.split('/').filter(Boolean);
    if (!result.siteId && segments.length > 0) {
      result.siteId = segments[0];
    }
    if (segments.length > 1) {
      result.potentialSecrets.push(segments[segments.length - 1]);
    }
  }

  // Include raw token as fallback secret
  result.potentialSecrets.push(token);

  // Deduplicate while preserving order
  result.potentialSecrets = Array.from(new Set(result.potentialSecrets.filter(Boolean)));

  return result;
}

function buildEndpointCandidates(analysis: TokenAnalysis): string[] {
  const candidates: string[] = [];

  if (analysis.siteId) {
    candidates.push(`https://pub.sleekcms.com/${analysis.siteId}/latest`);
  }

  if (analysis.url) {
    candidates.push(analysis.url);
  }

  if (!analysis.siteId && !analysis.url) {
    candidates.push(`https://pub.sleekcms.com/${analysis.raw}`);
  }

  return Array.from(new Set(candidates));
}

function buildAuthHeaderCandidates(analysis: TokenAnalysis): string[] {
  const headers: string[] = [];

  analysis.potentialSecrets.forEach((secret) => {
    headers.push(`Bearer ${secret}`);
    headers.push(`PUB_TOKEN ${secret}`);
  });

  // If we parsed pub token, also try the entire raw token
  headers.push(`Bearer ${analysis.raw}`);
  headers.push(`PUB_TOKEN ${analysis.raw}`);

  return Array.from(new Set(headers));
}

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

