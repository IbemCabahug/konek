export interface TermIO {
  write(s: string): void;
}

export interface Running {
  cancel(): void;
}

export type CliMode = 'pc' | 'user' | 'privileged' | 'config' | 'config-if' | 'config-router';

export interface CliSession {
  getMode(): CliMode;
  getPrompt(): string;
  exec(line: string, io: TermIO, done: () => void): Running | null;
}
