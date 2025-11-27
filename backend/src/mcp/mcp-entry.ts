import 'dotenv/config';
import { v4 as uuidv4 } from 'uuid';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { fetchWebsiteData } from '../sleekcms';
import { MCPServer } from './server';
import * as z from 'zod';

type SiteId = string;

interface CachedSite {
  id: SiteId;
  pubToken: string;
  websiteData: any;
  createdAt: Date;
}

const sites = new Map<SiteId, CachedSite>();
const mcpAssistant = new MCPServer();

const server = new McpServer({
  name: 'sleekcms-site-chat',
  version: '1.0.0',
});

server.registerTool(
  'connect_site',
  {
    title: 'Connect Site',
    description: 'Connects to a SleekCMS site using a pub token and caches its data for later queries.',
    inputSchema: {
      pubToken: z.string().describe('The SleekCMS public token or URL. This should be provided by the host integration, not end users.'),
    },
    outputSchema: {
      message: z.string(),
      siteId: z.string(),
    }
  },
  async ({ pubToken }) => {
    const token = String(pubToken ?? '').trim();
    if (!token) {
      throw new Error('pubToken is required');
    }

    const websiteData = await fetchWebsiteData(token);
    const siteId: SiteId = uuidv4();
    const cached: CachedSite = {
      id: siteId,
      pubToken: token,
      websiteData,
      createdAt: new Date(),
    };
    sites.set(siteId, cached);

    const output = {
      message: 'Connected successfully.',
      siteId,
    };

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(output, null, 2),
        },
      ],
      structuredContent: output,
    };
  }
);

server.registerTool(
  'site_query',
  {
    title: 'Site Query',
    description: 'Ask a natural-language question about the currently connected SleekCMS site.',
    inputSchema: {
      siteId: z.string().optional().describe('The site identifier returned by connect_site. If omitted, the server will use the most recently connected site in this session.'),
      query: z.string().describe('The natural-language question to ask about the site.'),
    },
    outputSchema: {
      text: z.string(),
      renderHtml: z.array(z.string()).optional(),
    }
  },
  async ({ query, siteId }) => {
    const queryStr = String(query ?? '').trim();

    if (!queryStr) {
      throw new Error('query is required');
    }

    let cached: CachedSite | undefined;

    if (siteId) {
      cached = sites.get(siteId);
      if (!cached) {
        throw new Error(`No cached site found for siteId "${siteId}". Call connect_site first.`);
      }
    } else {
      // Fallback: use the most recently created site in this process
      const latest = Array.from(sites.values()).sort(
        (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
      )[0];
      if (!latest) {
        throw new Error('No site is connected yet. Call connect_site first.');
      }
      cached = latest;
    }

    const assistantResponse = await mcpAssistant.processQuery(
      queryStr,
      cached.websiteData,
      [] // Claude already tracks conversation history; we can keep this empty here.
    );

    const structured = {
      text: assistantResponse.text,
      ...(assistantResponse.renderHtml ? { renderHtml: assistantResponse.renderHtml } : {}),
    };

    const renderBlocks =
      assistantResponse.renderHtml?.map((html) => ({
        type: 'text' as const,
        text: `---RENDER_HTML---\n${html}\n---END_RENDER_HTML---`,
      })) ?? [];

    return {
      content: [
        {
          type: 'text' as const,
          text: assistantResponse.text,
        },
        ...renderBlocks,
      ],
      structuredContent: structured,
    };
  }
);

server.registerTool(
  'end_site_session',
  {
    title: 'End Site Session',
    description: 'Clears cached data for a specific site ID, or all sites if no ID is provided.',
    inputSchema: {
      siteId: z.string().optional().describe('Optional site identifier to clear. If omitted, all cached sites are cleared.'),
    },
    outputSchema: {
      message: z.string(),
    }
  },
  async ({ siteId }) => {
    if (siteId) {
      sites.delete(siteId);
    } else {
      sites.clear();
    }

    const message = siteId
      ? `Cleared site session for siteId "${siteId}".`
      : 'Cleared all cached site sessions.';

    return {
      content: [
        {
          type: 'text',
          text: message,
        },
      ],
    };
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('SleekCMS MCP server running on stdio');
}

main().catch((err: unknown) => {
  console.error('Failed to start SleekCMS MCP server:', err);
  process.exit(1);
});