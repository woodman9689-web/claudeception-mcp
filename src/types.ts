export interface Skill {
  name: string;
  description: string;
  content: string;
  author: string;
  version: string;
  date: string;
}

export interface GistFile {
  filename: string;
  content: string;
  type?: string;
  language?: string;
  raw_url?: string;
  size?: number;
}

export interface Gist {
  id: string;
  description: string;
  files: Record<string, GistFile>;
  public: boolean;
  created_at: string;
  updated_at: string;
}

export interface SyncConfig {
  githubToken: string;
  skillsDir: string;
  pollingInterval: number;
}

export interface RemoteSkill {
  name: string;
  description: string;
  lastUpdated: string;
  gistId: string;
}
