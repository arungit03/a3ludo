import { useEffect } from 'react';
import { MotionConfig } from 'framer-motion';
import { AppRouter } from '@/app/AppRouter';
import { AppUpdateModal } from '@/components/common/AppUpdateModal';
import { ToastContainer } from '@/components/common/ToastContainer';
import { PwaInstallPrompt } from '@/components/common/PwaInstallPrompt';
import { InstallGuideModal } from '@/components/common/InstallGuideModal';
import { useAuthStore } from '@/stores/authStore';
import { useInstallStore } from '@/stores/installStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { soundEngine } from '@/utils/soundEngine';

export function App() {
  const initializeAuth = useAuthStore((s) => s.initialize);
  const initInstallListeners = useInstallStore((s) => s.initListeners);
  const animationsEnabled = useSettingsStore((s) => s.animationsEnabled);
  const musicEnabled = useSettingsStore((s) => s.musicEnabled);
  const volume = useSettingsStore((s) => s.volume);

  useEffect(() => {
    void initializeAuth();
  }, [initializeAuth]);

  useEffect(() => {
    initInstallListeners();
  }, [initInstallListeners]);

  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', !animationsEnabled);
  }, [animationsEnabled]);

  useEffect(() => {
    soundEngine.syncAmbientMusic();
    return () => {
      soundEngine.stopAmbientMusic();
    };
  }, [musicEnabled, volume]);

  return (
    <MotionConfig skipAnimations={!animationsEnabled} reducedMotion={animationsEnabled ? 'user' : 'always'}>
      <>
        <AppRouter />
        <AppUpdateModal />
        <PwaInstallPrompt />
        <InstallGuideModal />
        <ToastContainer />
      </>
    </MotionConfig>
  );
}

export default App;
