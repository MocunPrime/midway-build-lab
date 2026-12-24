export interface OverlayMode {
  visible: boolean;
  interactive: boolean;
}

export type UpdateMode = 'installer' | 'portable' | 'dev' | 'unsupported';

export type UpdateStatus =
  | 'idle'
  | 'disabled'
  | 'checking'
  | 'not-available'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'error';

export interface DesktopUpdateState {
  status: UpdateStatus;
  mode: UpdateMode;
  currentVersion: string;
  latestVersion: string | null;
  releaseName: string | null;
  releaseNotes: string | null;
  releaseUrl: string | null;
  releaseDate: string | null;
  downloadUrl: string | null;
  progress: number | null;
  canInstall: boolean;
  canDownload: boolean;
  message: string | null;
  checkedAt: string | null;
  error: string | null;
}

export interface MidwayDesktopApi {
  isDesktop: true;
  platform: string;
  getOverlayMode: () => Promise<OverlayMode>;
  setOverlayVisible: (visible: boolean) => Promise<OverlayMode>;
  setInteractive: (interactive: boolean) => Promise<OverlayMode>;
  showControlWindow: () => Promise<boolean>;
  onOverlayMode: (callback: (mode: OverlayMode) => void) => () => void;
  getUpdateState: () => Promise<DesktopUpdateState | null>;
  checkForUpdates: () => Promise<DesktopUpdateState | null>;
  installUpdate: () => Promise<boolean>;
  openReleasePage: () => Promise<boolean>;
  onUpdateState: (callback: (state: DesktopUpdateState) => void) => () => void;
}

declare global {
  interface Window {
    midwayDesktop?: MidwayDesktopApi;
  }
}
