export interface OverlayMode {
  visible: boolean;
  interactive: boolean;
}

export interface MidwayDesktopApi {
  isDesktop: true;
  platform: string;
  getOverlayMode: () => Promise<OverlayMode>;
  setOverlayVisible: (visible: boolean) => Promise<OverlayMode>;
  setInteractive: (interactive: boolean) => Promise<OverlayMode>;
  showControlWindow: () => Promise<boolean>;
  onOverlayMode: (callback: (mode: OverlayMode) => void) => () => void;
}

declare global {
  interface Window {
    midwayDesktop?: MidwayDesktopApi;
  }
}
