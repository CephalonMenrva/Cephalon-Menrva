// Shape of the typed `window.api` bridge exposed by the preload script.

export interface AppInfo {
  name: string;
  version: string;
}

export interface WfcApi {
  ping(): Promise<AppInfo>;
}
