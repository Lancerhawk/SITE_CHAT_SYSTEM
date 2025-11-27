import { AssistantResponse, MCPServer } from './mcp/server';
import { v4 as uuidv4 } from 'uuid';

interface Session {
  id: string;
  websiteData: any;
  conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }>;
  createdAt: Date;
  lastActivity: Date;
}

export class SessionManager {
  private sessions: Map<string, Session> = new Map();
  private mcpServer: MCPServer;

  constructor(mcpServer: MCPServer) {
    this.mcpServer = mcpServer;
    // Clean up old sessions every 30 minutes
    setInterval(() => this.cleanupOldSessions(), 30 * 60 * 1000);
  }

  createSession(websiteData: any): string {
    const sessionId = uuidv4();
    const session: Session = {
      id: sessionId,
      websiteData,
      conversationHistory: [],
      createdAt: new Date(),
      lastActivity: new Date(),
    };

    this.sessions.set(sessionId, session);
    return sessionId;
  }

  async handleChat(sessionId: string, prompt: string): Promise<AssistantResponse> {
    const session = this.sessions.get(sessionId);

    if (!session) {
      throw new Error('Session not found');
    }

    // Update last activity
    session.lastActivity = new Date();

    // Add user message to history
    session.conversationHistory.push({
      role: 'user',
      content: prompt,
    });

    // Get AI response through MCP server
    const response = await this.mcpServer.processQuery(
      prompt,
      session.websiteData,
      session.conversationHistory
    );

    // Add assistant response to history
    const assistantSummary = response.renderHtml?.length
      ? `${response.text}\n[${response.renderHtml.length} visual component(s) embedded]`
      : response.text;

    session.conversationHistory.push({
      role: 'assistant',
      content: assistantSummary,
    });

    return response;
  }

  endSession(sessionId: string): void {
    if (!this.sessions.has(sessionId)) {
      throw new Error('Session not found');
    }

    this.sessions.delete(sessionId);
  }

  getSession(sessionId: string): Session | undefined {
    return this.sessions.get(sessionId);
  }

  private cleanupOldSessions(): void {
    const now = new Date();
    const maxAge = 2 * 60 * 60 * 1000; // 2 hours

    for (const [sessionId, session] of this.sessions.entries()) {
      if (now.getTime() - session.lastActivity.getTime() > maxAge) {
        this.sessions.delete(sessionId);
        console.log(`Cleaned up old session: ${sessionId}`);
      }
    }
  }
}

