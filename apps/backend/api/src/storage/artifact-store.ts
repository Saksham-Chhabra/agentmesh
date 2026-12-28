import fs from "node:fs";
import path from "node:path";

/**
 * Storage abstraction for public WWAW artifacts.
 * Production deployments can swap LocalPublicArtifactStore for S3/R2/GCS
 * without modifying the publishing pipeline or API routes.
 */
export interface ArtifactStore {
  put(key: string, content: string): Promise<{ storageKey: string; sizeBytes: number }>;
  removePrefix(prefix: string): Promise<void>;
}

export class LocalPublicArtifactStore implements ArtifactStore {
  constructor(private readonly rootDir: string) {}

  private resolveSafe(key: string): string {
    const normalized = path.normalize(key).replace(/^(\.\.(\/|\\|$))+/, "");
    const target = path.resolve(this.rootDir, normalized);
    const rootResolved = path.resolve(this.rootDir);
    if (!target.startsWith(rootResolved + path.sep) && target !== rootResolved) {
      throw new Error(`Invalid artifact storage key: ${key}`);
    }
    return target;
  }

  public async put(key: string, content: string): Promise<{ storageKey: string; sizeBytes: number }> {
    const target = this.resolveSafe(key);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content, "utf8");
    return { storageKey: key, sizeBytes: Buffer.byteLength(content, "utf8") };
  }

  public async removePrefix(prefix: string): Promise<void> {
    const target = this.resolveSafe(prefix);
    if (fs.existsSync(target)) {
      fs.rmSync(target, { recursive: true, force: true });
    }
  }
}
