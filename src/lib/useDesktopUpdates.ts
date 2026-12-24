import { useCallback, useEffect, useState } from 'react';
import type { DesktopUpdateState } from '../desktop';

export type DesktopUpdateAction = 'check' | 'install' | 'release' | null;

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function useDesktopUpdates() {
  const [supported] = useState(() => window.midwayDesktop?.isDesktop === true);
  const [state, setState] = useState<DesktopUpdateState | null>(null);
  const [loading, setLoading] = useState(supported);
  const [action, setAction] = useState<DesktopUpdateAction>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    const api = window.midwayDesktop;
    if (!api) {
      setLoading(false);
      return;
    }

    let active = true;
    const unsubscribe = api.onUpdateState((next) => {
      if (!active) return;
      setState(next);
      setLoading(false);
    });

    api
      .getUpdateState()
      .then((next) => {
        if (active && next) setState(next);
      })
      .catch((error: unknown) => {
        if (active) setActionError(errorMessage(error, '无法读取自动更新状态。'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  const check = useCallback(async () => {
    const api = window.midwayDesktop;
    if (!api || action) return;
    setAction('check');
    setActionError(null);
    try {
      const next = await api.checkForUpdates();
      if (next) setState(next);
    } catch (error) {
      setActionError(errorMessage(error, '检查更新失败，请稍后重试。'));
    } finally {
      setAction(null);
    }
  }, [action]);

  const install = useCallback(async () => {
    const api = window.midwayDesktop;
    if (!api || action) return;
    setAction('install');
    setActionError(null);
    try {
      const started = await api.installUpdate();
      if (!started) setActionError('更新尚未准备好，暂时无法启动安装程序。');
    } catch (error) {
      setActionError(errorMessage(error, '无法启动更新安装程序。'));
    } finally {
      setAction(null);
    }
  }, [action]);

  const openRelease = useCallback(async () => {
    const api = window.midwayDesktop;
    if (!api || action) return;
    setAction('release');
    setActionError(null);
    try {
      const opened = await api.openReleasePage();
      if (!opened) setActionError('无法打开浏览器，请手动访问 GitHub Releases。');
    } catch (error) {
      setActionError(errorMessage(error, '无法打开 GitHub Releases。'));
    } finally {
      setAction(null);
    }
  }, [action]);

  return {
    supported,
    state,
    loading,
    action,
    actionError,
    check,
    install,
    openRelease,
  };
}