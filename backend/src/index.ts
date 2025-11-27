import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { MCPServer } from './mcp/server';
import { SessionManager } from './session-manager';
import { fetchWebsiteData } from './sleekcms';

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

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

