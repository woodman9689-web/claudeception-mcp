import * as fs from 'fs';
import * as path from 'path';
import { Skill } from './types';

const SKILL_FILENAME = 'SKILL.md';

export class SkillsManager {
  private skillsDir: string;

  constructor(skillsDir: string) {
    this.skillsDir = skillsDir;
  }

  async listLocalSkills(): Promise<Skill[]> {
    const skills: Skill[] = [];

    if (!fs.existsSync(this.skillsDir)) {
      return skills;
    }

    const entries = fs.readdirSync(this.skillsDir, { withFileTypes: true });

    for (const entry of entries) {
      if (entry.isDirectory()) {
        const skillPath = path.join(this.skillsDir, entry.name, SKILL_FILENAME);
        if (fs.existsSync(skillPath)) {
          const content = fs.readFileSync(skillPath, 'utf-8');
          const skill = this.parseSkill(entry.name, content);
          if (skill) {
            skills.push(skill);
          }
        }
      }
    }

    return skills;
  }

  async readSkill(skillName: string): Promise<Skill | null> {
    const skillPath = path.join(this.skillsDir, skillName, SKILL_FILENAME);

    if (!fs.existsSync(skillPath)) {
      return null;
    }

    const content = fs.readFileSync(skillPath, 'utf-8');
    return this.parseSkill(skillName, content);
  }

  async writeSkill(skill: Skill): Promise<void> {
    const skillDir = path.join(this.skillsDir, skill.name);

    if (!fs.existsSync(skillDir)) {
      fs.mkdirSync(skillDir, { recursive: true });
    }

    const skillPath = path.join(skillDir, SKILL_FILENAME);
    const content = this.formatSkill(skill);
    fs.writeFileSync(skillPath, content, 'utf-8');
  }

  private parseSkill(name: string, content: string): Skill | null {
    try {
      // Parse YAML frontmatter
      const frontmatterMatch = content.match(/^---\n([\s\S]*?)\n---/);
      if (!frontmatterMatch) {
        return null;
      }

      const frontmatter = frontmatterMatch[1];
      const lines = frontmatter.split('\n');
      const metadata: Record<string, string> = {};

      for (const line of lines) {
        const match = line.match(/^(\w+):\s*\|?\s*(.*)$/);
        if (match) {
          const key = match[1].trim();
          let value = match[2].trim();
          // Handle multiline values
          if (value.startsWith('\n')) {
            const restMatch = content.match(new RegExp(`^${key}:\\s*\\|?\\s*([\\s\\S]*?)\\n---`, 'm'));
            if (restMatch) {
              value = restMatch[1].trim();
            }
          }
          metadata[key] = value;
        }
      }

      return {
        name,
        description: metadata.description || '',
        content,
        author: metadata.author || 'Claude Code',
        version: metadata.version || '1.0.0',
        date: metadata.date || new Date().toISOString().split('T')[0]
      };
    } catch (error) {
      console.error(`Failed to parse skill ${name}:`, error);
      return null;
    }
  }

  private formatSkill(skill: Skill): string {
    const lines = [
      '---',
      `name: ${skill.name}`,
      `description: |`,
    ];

    // Handle multiline description
    const descLines = skill.description.split('\n');
    for (const line of descLines) {
      lines.push(`  ${line}`);
    }

    lines.push(`author: ${skill.author}`);
    lines.push(`version: ${skill.version}`);
    lines.push(`date: ${skill.date}`);
    lines.push('---');
    lines.push('');

    // Add content after frontmatter
    const contentAfterFrontmatter = skill.content.replace(/^---[\s\S]*?---\n/, '');
    lines.push(contentAfterFrontmatter);

    return lines.join('\n');
  }

  getSkillsDir(): string {
    return this.skillsDir;
  }
}
