import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { SyncManager } from './sync';
import * as path from 'path';
import * as os from 'os';

// Get configuration from environment
const GITHUB_TOKEN = process.env.GITHUB_TOKEN || '';
const SKILLS_DIR = process.env.SKILLS_DIR || path.join(os.homedir(), '.claude', 'skills');
const POLLING_INTERVAL = parseInt(process.env.POLLING_INTERVAL || '60000');

if (!GITHUB_TOKEN) {
  console.error('Error: GITHUB_TOKEN environment variable is required');
  console.error('Please set GITHUB_TOKEN to your GitHub Personal Access Token');
  process.exit(1);
}

// Initialize sync manager
const syncManager = new SyncManager(GITHUB_TOKEN, SKILLS_DIR);

// MCP Server
class ClaudeceptionServer {
  private server: Server;
  private syncManager: SyncManager;

  constructor(syncManager: SyncManager) {
    this.syncManager = syncManager;

    this.server = new Server(
      {
        name: 'claudeception-sync',
        version: '1.0.0',
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.setupHandlers();
  }

  private setupHandlers() {
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      return {
        tools: [
          {
            name: 'sync_skill_to_remote',
            description: '将指定的本地技能同步到远程 GitHub Gist',
            inputSchema: {
              type: 'object',
              properties: {
                skill_name: {
                  type: 'string',
                  description: '技能名称'
                }
              },
              required: ['skill_name']
            }
          },
          {
            name: 'sync_all_skills_to_remote',
            description: '将所有本地技能同步到远程 GitHub Gist',
            inputSchema: {
              type: 'object',
              properties: {}
            }
          },
          {
            name: 'fetch_skill_from_remote',
            description: '从远程 GitHub Gist 拉取技能到本地',
            inputSchema: {
              type: 'object',
              properties: {
                skill_name: {
                  type: 'string',
                  description: '技能名称'
                }
              },
              required: ['skill_name']
            }
          },
          {
            name: 'list_remote_skills',
            description: '列出远程已保存的所有技能',
            inputSchema: {
              type: 'object',
              properties: {}
            }
          },
          {
            name: 'list_local_skills',
            description: '列出本地所有的技能',
            inputSchema: {
              type: 'object',
              properties: {}
            }
          },
          {
            name: 'start_auto_sync',
            description: '启动自动同步（后台轮询检查远程新技能）',
            inputSchema: {
              type: 'object',
              properties: {
                interval_ms: {
                  type: 'number',
                  description: '轮询间隔（毫秒），默认 60000',
                  default: 60000
                }
              }
            }
          },
          {
            name: 'stop_auto_sync',
            description: '停止自动同步',
            inputSchema: {
              type: 'object',
              properties: {}
            }
          },
          {
            name: 'get_sync_status',
            description: '获取同步状态',
            inputSchema: {
              type: 'object',
              properties: {}
            }
          }
        ],
      };
    });

    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      try {
        switch (name) {
          case 'sync_skill_to_remote': {
            const skillName = args?.skill_name as string;
            if (!skillName) {
              return { content: [{ type: 'text', text: 'Error: skill_name is required' }] };
            }
            const result = await this.syncManager.syncToRemote(skillName);
            return { content: [{ type: 'text', text: result.message }] };
          }

          case 'sync_all_skills_to_remote': {
            const result = await this.syncManager.syncAllToRemote();
            return { content: [{ type: 'text', text: result.message }] };
          }

          case 'fetch_skill_from_remote': {
            const skillName = args?.skill_name as string;
            if (!skillName) {
              return { content: [{ type: 'text', text: 'Error: skill_name is required' }] };
            }
            const result = await this.syncManager.fetchFromRemote(skillName);
            return { content: [{ type: 'text', text: result.message }] };
          }

          case 'list_remote_skills': {
            const skills = await this.syncManager.listRemoteSkills();
            if (skills.length === 0) {
              return { content: [{ type: 'text', text: 'No remote skills found' }] };
            }
            const list = skills.map(s =>
              `- ${s.name}: ${s.description || '(no description)'}\n  Last updated: ${s.lastUpdated}`
            ).join('\n\n');
            return { content: [{ type: 'text', text: `Remote skills:\n\n${list}` }] };
          }

          case 'list_local_skills': {
            const skills = await this.syncManager.getSkillsManager().listLocalSkills();
            if (skills.length === 0) {
              return { content: [{ type: 'text', text: 'No local skills found' }] };
            }
            const list = skills.map(s =>
              `- ${s.name}: ${s.description.substring(0, 100)}...`
            ).join('\n');
            return { content: [{ type: 'text', text: `Local skills:\n\n${list}` }] };
          }

          case 'start_auto_sync': {
            const interval = (args?.interval_ms as number) || POLLING_INTERVAL;
            this.syncManager.startAutoSync(interval);
            return { content: [{ type: 'text', text: `Auto sync started with interval ${interval}ms` }] };
          }

          case 'stop_auto_sync': {
            this.syncManager.stopAutoSync();
            return { content: [{ type: 'text', text: 'Auto sync stopped' }] };
          }

          case 'get_sync_status': {
            const lastSync = this.syncManager.getLastSyncTime();
            const lastSyncStr = lastSync > 0
              ? new Date(lastSync).toLocaleString()
              : 'Never';
            return { content: [{ type: 'text', text: `Last sync: ${lastSyncStr}` }] };
          }

          default:
            return { content: [{ type: 'text', text: `Unknown tool: ${name}` }] };
        }
      } catch (error: any) {
        return { content: [{ type: 'text', text: `Error: ${error.message}` }] };
      }
    });
  }

  async run() {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.error('Claudeception MCP Server running on stdio');
  }
}

// Start server
const server = new ClaudeceptionServer(syncManager);
server.run().catch(console.error);
