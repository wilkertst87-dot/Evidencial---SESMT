import { useEffect, useState } from 'react';
import { getTransparentLogoDataUrl } from '../utils/watermark';

export function useTransparentLogo(logoUrl: string): string {
  const [transparentUrl, setTransparentUrl] = useState<string>(logoUrl);

  useEffect(() => {
    let active = true;
    void getTransparentLogoDataUrl(logoUrl)
      .then((result) => {
        if (active) setTransparentUrl(result);
      })
      .catch(() => {
        if (active) setTransparentUrl(logoUrl);
      });
    return () => {
      active = false;
    };
  }, [logoUrl]);

  return transparentUrl;
}
