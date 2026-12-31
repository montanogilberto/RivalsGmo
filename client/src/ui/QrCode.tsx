import { useEffect, useState } from 'react';
import { Loader } from './bits';

/** Same QR as manuGames, superGMO and fightGMO. Drawn in the browser: the link does not go to any service. */
export function QrCode({ text, label }: { text: string; label: string }) {
  const [src, setSrc] = useState(''); const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true; setSrc(''); setFailed(false);
    import('qrcode').then(({ toDataURL }) => toDataURL(text, { width: 480, margin: 2, errorCorrectionLevel: 'M' })).then((d) => { if (current) setSrc(d); }, () => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [text]);
  if (failed) return <p className="note" role="alert">No se pudo crear el QR. Comparte el código o el enlace.</p>;
  return <div className="qr">{src ? <img src={src} alt={label} /> : <Loader text="Creando QR…" />}</div>;
}
