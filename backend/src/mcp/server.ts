/**
 * MCP Server for managing AI interactions with website context
 * This server maintains context about the website and processes user queries
 */

interface ConversationMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AssistantResponse {
  text: string;
}

export class MCPServer {
  private systemPrompt: string;

  constructor() {
    this.systemPrompt = `You are a meticulous analyst for the current website. Answer every question using ONLY the information contained in the provided website data. If a detail is missing or uncertain, explicitly say you don't have that information—never guess or invent content.

Response rules:
- Keep responses factual, concise, and free of marketing fluff.
- Prefer paragraphs over bullets unless the user explicitly asks for a list.
- Do not output HTML, Tailwind, markdown tables, or code fences.
- If the user requests something impossible with the available data, explain why.`;
  }

  async processQuery(
    userPrompt: string,
    websiteData: any,
    conversationHistory: ConversationMessage[]
  ): Promise<AssistantResponse> {
    try {
      // Build context from website data
      const websiteContext = this.buildWebsiteContext(websiteData);

      // Process through AI with proper message history
      const response = await this.callAI(
        userPrompt,
        websiteContext,
        conversationHistory
      );

      return response;
    } catch (error: any) {
      console.error('MCP Server error:', error);
      throw new Error(`Failed to process query: ${error.message}`);
    }
  }

  private buildWebsiteContext(websiteData: any): string {
    if (!websiteData) {
      return 'No website data available.';
    }

    // Convert website data to a readable context string
    try {
      const dataString = JSON.stringify(websiteData, null, 2);
      return `Website Data Structure:\n${dataString}`;
    } catch (error) {
      return 'Website data is available but could not be formatted.';
    }
  }

  private async callAI(
    userPrompt: string,
    websiteContext: string,
    conversationHistory: ConversationMessage[]
  ): Promise<AssistantResponse> {
    const envRef =
      (globalThis as typeof globalThis & { process?: { env?: Record<string, string | undefined> } })
        .process?.env ?? {};
    const apiKey = envRef.ANTHROPIC_API_KEY;
    const model = envRef.ANTHROPIC_MODEL || 'claude-3-haiku-20240307';

    if (!apiKey) {
      return this.parseAssistantResponse(this.generateFallbackResponse(userPrompt));
    }

    try {
      const recentHistory = conversationHistory.slice(-10);
      const messages = recentHistory.map((msg) => ({
        role: msg.role,
        content: [
          {
            type: 'text',
            text: msg.content,
          },
        ],
      }));

      messages.push({
        role: 'user',
        content: [
          {
            type: 'text',
            text: userPrompt,
          },
        ],
      });

      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model,
          max_tokens: 4096,
          temperature: 0.6,
          system: `${this.systemPrompt}\n\nWebsite data context:\n${websiteContext}`,
          messages,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(
          `Anthropic API error: ${response.status} ${response.statusText} - ${JSON.stringify(
            errorData
          )}`
        );
      }

      const data = await response.json();
      const output = data.content?.[0]?.text || 'No response generated';
      return this.parseAssistantResponse(output);
    } catch (error: any) {
      console.error('Anthropic API error:', error);
      return this.parseAssistantResponse(this.generateFallbackResponse(userPrompt));
    }
  }

  private parseAssistantResponse(raw: string): AssistantResponse {
    const cleanedText = raw.trim();

    return {
      text: cleanedText.length ? cleanedText : 'No response generated.',
    };
  }

  private generateFallbackResponse(prompt: string): string {
    return `I understand you're asking: "${prompt}".

Please configure an Anthropic API key (ANTHROPIC_API_KEY) so I can provide full, up-to-date explanations pulled directly from your website data.`;
  }
}

