// userData JSON persistence (SPEC §5): atomic write (tmp+rename) and
// corrupt-file quarantine (*.corrupt-<ms>). fs deps injected -> 100% covered.

export interface PersistenceFs {
  write: (path: string, data: string) => Promise<void>;
  rename: (from: string, to: string) => Promise<void>;
  read: (path: string) => Promise<string>;
}

export interface PersistenceDeps {
  fs: PersistenceFs;
  now: () => Date;
}

export async function saveJsonAtomic(
  deps: PersistenceDeps,
  path: string,
  value: unknown,
): Promise<void> {
  const tmp = `${path}.tmp`;
  await deps.fs.write(tmp, JSON.stringify(value));
  await deps.fs.rename(tmp, path);
}

export interface LoadResult<T> {
  data: T | null;
  quarantinedTo?: string;
}

/** Load JSON; unreadable -> null; unparseable -> quarantine then null. */
export async function loadJson<T>(deps: PersistenceDeps, path: string): Promise<LoadResult<T>> {
  let text: string;
  try {
    text = await deps.fs.read(path);
  } catch {
    return { data: null };
  }
  try {
    return { data: JSON.parse(text) as T };
  } catch {
    const target = `${path}.corrupt-${deps.now().getTime()}`;
    try {
      await deps.fs.rename(path, target);
    } catch {
      return { data: null }; // quarantine failed (locked file): still don't crash
    }
    return { data: null, quarantinedTo: target };
  }
}
