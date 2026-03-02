import { GitHubGist } from './github';
import { SkillsManager } from './skills';
import { Skill, RemoteSkill } from './types';

const GIST_DESCRIPTION_PREFIX = 'claudeception-skill:';

export class SyncManager {
  private github: GitHubGist;
  private skills: SkillsManager;
  private syncInterval: NodeJS.Timeout | null = null;
  private lastSyncTime: number = 0;

  constructor(githubToken: string, skillsDir: string) {
    this.github = new GitHubGist(githubToken);
    this.skills = new SkillsManager(skillsDir);
  }

  async syncToRemote(skillName: string): Promise<{ success: boolean; message: string }> {
    try {
      const skill = await this.skills.readSkill(skillName);
      if (!skill) {
        return { success: false, message: `Skill "${skillName}" not found locally` };
      }

      // Find existing gist or create new one
      const description = `${GIST_DESCRIPTION_PREFIX}${skillName}`;
      let gist = await this.github.findGistByDescription(description);

      const files: Record<string, string> = {};
      files[`${skillName}.md`] = skill.content;

      if (gist) {
        await this.github.updateGist(gist.id, description, files);
      } else {
        gist = await this.github.createGist(description, files, false);
      }

      this.lastSyncTime = Date.now();
      return { success: true, message: `Skill "${skillName}" synced to Gist: ${gist.id}` };
    } catch (error: any) {
      return { success: false, message: `Sync failed: ${error.message}` };
    }
  }

  async syncAllToRemote(): Promise<{ success: boolean; message: string; count: number }> {
    try {
      const skills = await this.skills.listLocalSkills();
      let syncedCount = 0;

      for (const skill of skills) {
        const result = await this.syncToRemote(skill.name);
        if (result.success) {
          syncedCount++;
        }
      }

      return {
        success: true,
        message: `Synced ${syncedCount} skills to remote`,
        count: syncedCount
      };
    } catch (error: any) {
      return { success: false, message: `Batch sync failed: ${error.message}`, count: 0 };
    }
  }

  async fetchFromRemote(skillName: string): Promise<{ success: boolean; message: string }> {
    try {
      const description = `${GIST_DESCRIPTION_PREFIX}${skillName}`;
      const gist = await this.github.findGistByDescription(description);

      if (!gist) {
        return { success: false, message: `Skill "${skillName}" not found in remote` };
      }

      const fileKey = Object.keys(gist.files).find(k => k.endsWith('.md'));
      if (!fileKey) {
        return { success: false, message: `Skill content not found in Gist` };
      }

      const content = gist.files[fileKey].content;

      // Parse skill from content
      const skills = await this.skills.listLocalSkills();
      const existingSkill = skills.find(s => s.name === skillName);

      const skill: Skill = {
        name: skillName,
        description: existingSkill?.description || '',
        content,
        author: existingSkill?.author || 'Claude Code',
        version: existingSkill?.version || '1.0.0',
        date: existingSkill?.date || new Date().toISOString().split('T')[0]
      };

      await this.skills.writeSkill(skill);
      this.lastSyncTime = Date.now();

      return { success: true, message: `Skill "${skillName}" fetched from remote` };
    } catch (error: any) {
      return { success: false, message: `Fetch failed: ${error.message}` };
    }
  }

  async listRemoteSkills(): Promise<RemoteSkill[]> {
    try {
      const gists = await this.github.listGists();
      const remoteSkills: RemoteSkill[] = [];

      for (const gist of gists) {
        if (gist.description.startsWith(GIST_DESCRIPTION_PREFIX)) {
          const skillName = gist.description.replace(GIST_DESCRIPTION_PREFIX, '');
          const fileKey = Object.keys(gist.files).find(k => k.endsWith('.md'));

          if (fileKey) {
            // Try to extract description from content
            let description = '';
            const content = gist.files[fileKey].content;
            const descMatch = content.match(/description:\s*\|\s*([\s\S]*?)(?:author:|---)/);
            if (descMatch) {
              description = descMatch[1].trim().replace(/\n/g, ' ').substring(0, 200);
            }

            remoteSkills.push({
              name: skillName,
              description,
              lastUpdated: gist.updated_at,
              gistId: gist.id
            });
          }
        }
      }

      return remoteSkills;
    } catch (error: any) {
      console.error('Failed to list remote skills:', error);
      return [];
    }
  }

  startAutoSync(intervalMs: number = 60000, onNewSkills?: (skills: RemoteSkill[]) => void): void {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
    }

    this.syncInterval = setInterval(async () => {
      const remoteSkills = await this.listRemoteSkills();
      const localSkills = await this.skills.listLocalSkills();
      const localNames = new Set(localSkills.map(s => s.name));

      // Find new skills not in local
      const newSkills = remoteSkills.filter(rs => !localNames.has(rs.name));

      if (newSkills.length > 0 && onNewSkills) {
        onNewSkills(newSkills);
      }

      this.lastSyncTime = Date.now();
    }, intervalMs);
  }

  stopAutoSync(): void {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
      this.syncInterval = null;
    }
  }

  getLastSyncTime(): number {
    return this.lastSyncTime;
  }

  getSkillsManager(): SkillsManager {
    return this.skills;
  }
}
