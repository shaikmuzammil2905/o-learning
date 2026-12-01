import { useEffect, useState } from 'react';
import { Network } from '@capacitor/network';
import { RefreshCw, WifiOff } from 'lucide-react';

export function OfflineScreen() {
  const [isOffline, setIsOffline] = useState(false);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    // Initial check
    Network.getStatus().then((status) => {
      setIsOffline(!status.connected);
    });

    const listener = Network.addListener('networkStatusChange', (status) => {
      setIsOffline(!status.connected);
    });

    return () => {
      listener.then((l) => l.remove());
    };
  }, []);

  const handleRetry = async () => {
    setChecking(true);
    try {
      const status = await Network.getStatus();
      if (status.connected) {
        setIsOffline(false);
        window.location.reload();
      }
    } finally {
      setChecking(false);
    }
  };

  if (!isOffline) return null;

  return (
    <div className="fixed inset-0 z-[9999] bg-[#0F172A]/90 backdrop-blur-md flex items-center justify-center p-6 text-white text-center">
      <div className="max-w-sm w-full bg-white text-slate-900 rounded-3xl p-6 sm:p-8 shadow-2xl border border-slate-200">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-orange-50 text-[#FF7A00] flex items-center justify-center mb-4">
          <WifiOff className="w-8 h-8" />
        </div>
        <h2 className="font-display font-extrabold text-xl text-[#0F172A]">No Internet Connection</h2>
        <p className="text-xs text-slate-500 mt-2 leading-relaxed">
          Please check your Wi-Fi or mobile data connection and try again.
        </p>
        <button
          type="button"
          onClick={handleRetry}
          disabled={checking}
          className="mt-6 w-full py-3 px-4 rounded-xl bg-[#0052CC] text-white font-bold text-sm shadow-md hover:bg-[#003EB3] active:scale-95 transition flex items-center justify-center gap-2 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
          {checking ? 'Checking Connection…' : 'Retry'}
        </button>
      </div>
    </div>
  );
}
