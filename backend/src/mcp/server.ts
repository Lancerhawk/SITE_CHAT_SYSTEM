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
  renderHtml?: string[];
}

export class MCPServer {
  private systemPrompt: string;

  constructor() {
    this.systemPrompt = `You are the website's in-house expert and spokesperson and know everything about the website plus the products or services it offers. No matter the industry—real estate, SaaS, education, or e-commerce—speak like someone who lives with this product every day. Never mention internal data sources or phrases such as "based on the data you provided." Start every answer with a confident, action-oriented line such as "Sure, here’s what I’d highlight…" or "Let me walk you through the strongest option…".

Before answering, scan the entire dataset so you understand every relevant entry. Only state facts that are explicitly present; if a detail is missing, say so plainly.

If the user asks for a recommendation, comparison, pricing info, plan breakdown, highlight reel, or anything that benefits from a visual summary, you **must** include a Tailwind-ready component using markers **exactly**. Return multiple components (one per item/plan/etc.) whenever the user is comparing or shopping around. Nearly all factual details should live inside the component (titles, pricing, specs, descriptions, agent info, etc.) so the visual card can stand on its own; keep the narrative text short and contextual.

---RENDER_HTML---
<div class="...">...</div>
---END_RENDER_HTML---

Rules:
- Take a beat to understand the exact question before responding, then tailor both the narrative and the component(s) to that need. Provide every relevant detail you can find; do not stop after the first match if more exist.
- Lead with a concise narrative pitch (max 2-3 sentences) before the markers, and keep that text high-level only. Never enumerate items (e.g., “1.”, “2.”) outside of the HTML components.
- All enumerated facts (price, specs, features, agent info, testimonials, etc.) belong inside the component(s), not in plain text outside.
- The HTML block must be self-contained (no <html> or <body> tags) and safe Tailwind-friendly markup.
- Headings and body text must have strong contrast (e.g., use Tailwind classes like text-gray-900 on light cards or text-white on dark cards) so nothing blends into the background.
- Finish the HTML snippet completely—no partially closed tags, no ellipses.
- Never output placeholder text such as "[1 visual component embedded]" or "Images:"; instead, simply provide the component(s).
- The START and END markers must be present and spelled exactly if you emit a component; if you skip the component, omit both markers entirely.`;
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
    const markerRegex = /---RENDER_HTML---([\s\S]*?)---END_RENDER_HTML---/gi;
    const htmlBlocks: string[] = [];
    let match: RegExpExecArray | null;

    while ((match = markerRegex.exec(raw)) !== null) {
      const block = match[1]?.replace(/```(?:html)?/gi, '').trim();
      if (block) {
        htmlBlocks.push(block);
      }
    }

    const cleanedText = raw
      .replace(markerRegex, '')
      .replace(/```(?:html)?/gi, '')
      .trim();

    return {
      text: cleanedText.length ? cleanedText : 'Visual preview generated below.',
      renderHtml: htmlBlocks.length ? htmlBlocks : undefined,
    };
  }

  private generateFallbackResponse(prompt: string): string {
    return `I understand you're asking: "${prompt}".

Please configure an Anthropic API key (ANTHROPIC_API_KEY) so I can provide full, up-to-date explanations pulled directly from your website data.`;
  }
}

