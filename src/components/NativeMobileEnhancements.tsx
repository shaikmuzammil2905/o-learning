import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { App } from '@capacitor/app';
import { Keyboard } from '@capacitor/keyboard';
import { Capacitor } from '@capacitor/core';
import { tryCloseTopModal, checkActiveTestGuard } from '../lib/modalRegistry';

export function NativeMobileEnhancements() {
  const navigate = useNavigate();
  const location = useLocation();
  const lastBackPressRef = useRef<number>(0);
  const [exitToast, setExitToast] = useState(false);
  const scrollPositionsRef = useRef<Record<string, number>>({});

  // 1. Hardware Back Button Handling
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let backListener: any = null;

    App.addListener('backButton', () => {
      // Priority A: Close any active popup/modal/drawer first
      if (tryCloseTopModal()) {
        return;
      }

      // Priority B: If inside an active running test, guard against leaving
      if (checkActiveTestGuard()) {
        return;
      }

      // Priority C: On root Home screen, require double-tap to exit
      if (location.pathname === '/' || location.pathname === '') {
        const now = Date.now();
        if (now - lastBackPressRef.current < 2000) {
          App.exitApp();
        } else {
          lastBackPressRef.current = now;
          setExitToast(true);
          setTimeout(() => setExitToast(false), 2000);
        }
        return;
      }

      // Priority D: Normal backward navigation
      navigate(-1);
    }).then((l) => {
      backListener = l;
    });

    return () => {
      if (backListener) backListener.remove();
    };
  }, [location.pathname, navigate]);

  // 2. Keyboard Management & Input Auto-Scroll
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let showListener: any = null;
    let hideListener: any = null;

    Keyboard.addListener('keyboardWillShow', () => {
      document.body.classList.add('keyboard-open');
    }).then((l) => {
      showListener = l;
    });

    Keyboard.addListener('keyboardWillHide', () => {
      document.body.classList.remove('keyboard-open');
    }).then((l) => {
      hideListener = l;
    });

    // Auto-scroll focused input into view
    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        setTimeout(() => {
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 300);
      }
    };

    window.addEventListener('focusin', handleFocusIn);

    return () => {
      if (showListener) showListener.remove();
      if (hideListener) hideListener.remove();
      window.removeEventListener('focusin', handleFocusIn);
    };
  }, []);

  // 3. Scroll Position Restoration across Navigation
  useEffect(() => {
    const key = location.key || location.pathname;
    
    // Save current scroll on scroll
    const handleScroll = () => {
      scrollPositionsRef.current[key] = window.scrollY;
    };

    window.addEventListener('scroll', handleScroll, { passive: true });

    // Restore saved scroll position if available
    const saved = scrollPositionsRef.current[key];
    if (saved !== undefined) {
      window.scrollTo({ top: saved, behavior: 'instant' });
    }

    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, [location.key, location.pathname]);

  return (
    <>
      {exitToast && (
        <div className="fixed bottom-20 inset-x-0 z-[10000] flex justify-center pointer-events-none animate-fade-in">
          <div className="bg-slate-900/90 text-white text-xs font-semibold px-4 py-2 rounded-full shadow-lg backdrop-blur-md">
            Press back again to exit
          </div>
        </div>
      )}
    </>
  );
}
