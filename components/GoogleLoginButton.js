import { useEffect, useRef, useState } from 'react';

const SCRIPT_ID = 'google-identity-services-script';

export default function GoogleLoginButton({ onCredential, disabled = false }) {
  const containerRef = useRef(null);
  const renderedRef = useRef(false);
  const [scriptError, setScriptError] = useState('');

  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';
  const missingClientId = !clientId;

  useEffect(() => {
    if (missingClientId) {
      return;
    }

    const initGoogleButton = () => {
      if (!window.google?.accounts?.id || !containerRef.current || renderedRef.current) {
        return;
      }

      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: (response) => {
          if (!response?.credential) {
            setScriptError('Google kimlik bilgisi alinamadi.');
            return;
          }
          onCredential(response.credential);
        },
      });

      window.google.accounts.id.renderButton(containerRef.current, {
        theme: 'outline',
        size: 'large',
        shape: 'pill',
        text: 'continue_with',
        logo_alignment: 'left',
        width: 320,
      });

      renderedRef.current = true;
    };

    if (window.google?.accounts?.id) {
      initGoogleButton();
      return;
    }

    const existing = document.getElementById(SCRIPT_ID);
    if (existing) {
      existing.addEventListener('load', initGoogleButton, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.id = SCRIPT_ID;
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = initGoogleButton;
    script.onerror = () => setScriptError('Google giris scripti yuklenemedi.');
    document.head.appendChild(script);
  }, [clientId, missingClientId, onCredential]);

  return (
    <div className="space-y-2">
      <div className={disabled ? 'pointer-events-none opacity-70' : ''} ref={containerRef} />
      {missingClientId ? <p className="text-xs text-amber-200">Google giris icin NEXT_PUBLIC_GOOGLE_CLIENT_ID gerekli.</p> : null}
      {!missingClientId && scriptError ? <p className="text-xs text-amber-200">{scriptError}</p> : null}
    </div>
  );
}
