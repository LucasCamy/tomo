export async function extractOpenGraphFromTab(
  tabId: number
): Promise<{ ogImage?: string; pageTitle?: string }> {
  if (!chrome.scripting?.executeScript) return {};
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      func: async () => {
        const getMeta = (selector: string) =>
          document.querySelector<HTMLMetaElement>(selector)?.content?.trim() || '';
        const getLink = (selector: string) =>
          document.querySelector<HTMLLinkElement>(selector)?.href?.trim() || '';

        const candidateUrl =
          getMeta('meta[property="og:image"]') ||
          getMeta('meta[property="og:image:secure_url"]') ||
          getMeta('meta[property="og:image:url"]') ||
          getMeta('meta[name="twitter:image"]') ||
          getMeta('meta[name="twitter:image:src"]') ||
          getMeta('meta[name="thumbnail"]') ||
          getLink('link[rel="image_src"]') ||
          document.querySelector<HTMLImageElement>('[itemprop="image"]')?.src?.trim() ||
          document.querySelector<HTMLImageElement>(
            'img[class*="cover" i], img[class*="poster" i], img[id*="cover" i], img[alt*="capa" i], img[alt*="cover" i]'
          )?.src?.trim();

        let absoluteImage: string | undefined;
        if (candidateUrl) {
          try {
            absoluteImage = new URL(candidateUrl, window.location.href).toString();
          } catch {
            absoluteImage = undefined;
          }
        }

        let resolvedCover = absoluteImage;

        // O Chrome serializa func sem o escopo externo. Mantenha os auxiliares dentro dela.
        function drawCover(image: CanvasImageSource, width: number, height: number) {
          const canvas = document.createElement('canvas');
          canvas.width = 520;
          canvas.height = 325;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          const aspect = canvas.width / canvas.height;
          let sw = width;
          let sh = Math.round(width / aspect);
          if (sh > height) {
            sh = height;
            sw = Math.round(height * aspect);
          }
          const sx = Math.max(0, Math.round((width - sw) / 2));
          const sy = Math.max(0, Math.round((height - sh) / 3));
          ctx.drawImage(image, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
          const webp = canvas.toDataURL('image/webp', 0.8);
          if (webp.startsWith('data:image/webp;base64,')) resolvedCover = webp;
        }

        if (absoluteImage && /^https?:\/\//i.test(absoluteImage)) {
          // 1. Tenta desenhar direto da imagem existente no DOM no canvas (super rapido, sem refetch)
          try {
            const domImg = Array.from(document.images).find(
              (im) => im.src === absoluteImage && im.naturalWidth >= 60 && im.naturalHeight >= 60
            );
            if (domImg) drawCover(domImg, domImg.naturalWidth, domImg.naturalHeight);
          } catch {
            // Tainted canvas se a imagem nao permitiu crossOrigin direto
          }

          // 2. Se ainda nao e base64, tenta fetch com timeout omitindo credenciais
          if (!resolvedCover?.startsWith('data:image/webp;base64,')) {
            const controller = new AbortController();
            const timer = window.setTimeout(() => controller.abort(), 1800);
            try {
              const resp = await fetch(absoluteImage, {
                credentials: 'omit',
                signal: controller.signal,
              });
              if (resp.ok) {
                const blob = await resp.blob();
                if (blob.type.startsWith('image/') && blob.size > 200) {
                  const bitmap = await createImageBitmap(blob);
                  try {
                    drawCover(bitmap, bitmap.width, bitmap.height);
                  } finally {
                    bitmap.close();
                  }
                }
              }
            } catch {
              // Mantem absoluteImage como fallback
            } finally {
              window.clearTimeout(timer);
            }
          }
        }

        return {
          ogImage: resolvedCover,
          pageTitle: document.title?.trim() || undefined,
        };
      },
    });
    return results?.[0]?.result ?? {};
  } catch {
    return {};
  }
}
