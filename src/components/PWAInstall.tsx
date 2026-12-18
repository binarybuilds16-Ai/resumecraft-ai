import React, { useEffect, useState } from 'react';
import { Download, Smartphone, WifiOff } from 'lucide-react';
import { Button, Dialog } from './ui/Primitives';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return isOnline;
}

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <Button
        size="sm"
        variant="secondary"
        onClick={() => void install()}
        aria-label="Install ResumeCraft App"
      >
        <Download className="h-3.5 w-3.5 text-[var(--accent)]" />
        <span className={compact ? 'hidden sm:inline' : ''}>Install App</span>
      </Button>
    );
  }

  if (isIOS) {
    return (
      <>
        <Button size="sm" variant="secondary" onClick={() => setShowIOSGuide(true)}>
          <Smartphone className="h-3.5 w-3.5 text-[var(--accent)]" />
          <span className={compact ? 'hidden sm:inline' : ''}>Install App</span>
        </Button>

        <Dialog
          open={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          title="Install ResumeCraft on iPhone or iPad"
          description="Add ResumeCraft AI to your home screen for full-screen access and offline editing."
          maxWidthClass="max-w-sm"
        >
          <ol className="space-y-2.5 text-sm text-[var(--muted)]">
            <li>
              1. Tap the <strong className="text-[var(--ink)]">Share</strong> button in Safari’s toolbar.
            </li>
            <li>
              2. Scroll down and tap <strong className="text-[var(--ink)]">Add to Home Screen</strong>.
            </li>
            <li>
              3. Tap <strong className="text-[var(--ink)]">Add</strong> in the top corner.
            </li>
          </ol>
          <div className="mt-5 flex justify-end">
            <Button size="sm" onClick={() => setShowIOSGuide(false)}>
              Got it
            </Button>
          </div>
        </Dialog>
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed bottom-16 left-4 z-50 flex items-center gap-2 rounded-full border border-[#B45309]/40 bg-[var(--warn-soft)] px-3.5 py-1.5 text-xs font-medium text-[var(--warn-ink)] shadow-lg lg:bottom-4"
    >
      <WifiOff className="h-3.5 w-3.5" />
      <span>Offline mode — local edits & cached data active</span>
    </div>
  );
};
