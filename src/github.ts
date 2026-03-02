import axios from 'axios';
import { Gist, GistFile } from './types';

const GITHUB_API = 'https://api.github.com';

export class GitHubGist {
  private token: string;

  constructor(token: string) {
    this.token = token;
  }

  private getHeaders() {
    return {
      'Authorization': `token ${this.token}`,
      'Accept': 'application/vnd.github.v3+json',
      'User-Agent': 'Claudeception-MCP'
    };
  }

  async createGist(description: string, files: Record<string, string>, isPublic: boolean = false): Promise<Gist> {
    const response = await axios.post(
      `${GITHUB_API}/gists`,
      {
        description,
        public: isPublic,
        files
      },
      { headers: this.getHeaders() }
    );
    return response.data;
  }

  async updateGist(gistId: string, description: string, files: Record<string, string>): Promise<Gist> {
    const response = await axios.patch(
      `${GITHUB_API}/gists/${gistId}`,
      {
        description,
        files
      },
      { headers: this.getHeaders() }
    );
    return response.data;
  }

  async getGist(gistId: string): Promise<Gist> {
    const response = await axios.get(
      `${GITHUB_API}/gists/${gistId}`,
      { headers: this.getHeaders() }
    );
    return response.data;
  }

  async listGists(): Promise<Gist[]> {
    const response = await axios.get(
      `${GITHUB_API}/gists`,
      { headers: this.getHeaders() }
    );
    return response.data;
  }

  async deleteGist(gistId: string): Promise<void> {
    await axios.delete(
      `${GITHUB_API}/gists/${gistId}`,
      { headers: this.getHeaders() }
    );
  }

  async findGistByDescription(description: string): Promise<Gist | null> {
    const gists = await this.listGists();
    return gists.find(gist => gist.description === description) || null;
  }
}
