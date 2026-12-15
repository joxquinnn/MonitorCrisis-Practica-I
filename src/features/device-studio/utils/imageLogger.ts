import type { ImageRole } from '../types/types';
import { createUid } from './studio.utils';

export interface ImageLogEntry {
  id: string;
  timestamp: string;
  slotLabel: string;
  role: ImageRole;
  filename?: string;
  width?: number;
  height?: number;
  format?: string;
  sizeBytes?: number;
  limitBytes?: number;
  withinLimits?: boolean;
  message: string;
  level: 'info' | 'warn' | 'error';
}

type Listener = (entries: ImageLogEntry[]) => void;

class ImageLogger {
  private entries: ImageLogEntry[] = [];
  private listeners = new Set<Listener>();

  log(entry: Omit<ImageLogEntry, 'id' | 'timestamp'>): void {
    const now = new Date();
    const timestamp = now.toTimeString().slice(0, 8);
    this.entries = [
      { ...entry, id: createUid('log'), timestamp },
      ...this.entries.slice(0, 49),
    ];
    this.emit();
  }

  clear(): void {
    this.entries = [];
    this.emit();
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.entries);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener(this.entries);
    }
  }
}

export const imageLogger = new ImageLogger();