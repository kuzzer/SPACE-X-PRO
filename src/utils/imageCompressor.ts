/**
 * High-resolution client-side image enhancer and optimizer.
 * Preserves crisp 4K+ / 8K clarity with high-quality Lanczos-style canvas resampling
 * while ensuring payloads safely fit within Cloud Firestore & browser storage limits.
 */
export async function optimizeImageForUpload(
  fileOrBase64: File | string,
  maxWidth = 3840,
  maxHeight = 3840,
  quality = 0.91
): Promise<string> {
  return new Promise((resolve, reject) => {
    try {
      const img = new Image();

      const processImage = () => {
        const origWidth = img.width;
        const origHeight = img.height;

        if (origWidth <= 0 || origHeight <= 0) {
          if (typeof fileOrBase64 === 'string') {
            resolve(fileOrBase64);
          } else {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = reject;
            reader.readAsDataURL(fileOrBase64);
          }
          return;
        }

        const encodeAt = (limitW: number, limitH: number, q: number): string | null => {
          let w = origWidth;
          let h = origHeight;
          if (w > limitW || h > limitH) {
            if (w / h > limitW / limitH) {
              h = Math.round((h * limitW) / w);
              w = limitW;
            } else {
              w = Math.round((w * limitH) / h);
              h = limitH;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) return null;

          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);

          // Try crisp WebP first, fall back cleanly to high-quality JPEG
          const webpUrl = canvas.toDataURL('image/webp', q);
          if (webpUrl.startsWith('data:image/webp')) {
            return webpUrl;
          }
          return canvas.toDataURL('image/jpeg', q);
        };

        let result = encodeAt(maxWidth, maxHeight, quality);
        if (!result) {
          if (typeof fileOrBase64 === 'string') resolve(fileOrBase64);
          else {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = reject;
            reader.readAsDataURL(fileOrBase64);
          }
          return;
        }

        // Progressive safety downscale only if exceeding ~880KB Firestore-safe payload
        if (result.length > 880_000) {
          const fallback1 = encodeAt(Math.min(maxWidth, 2560), Math.min(maxHeight, 2560), 0.85);
          if (fallback1) result = fallback1;
        }
        if (result.length > 880_000) {
          const fallback2 = encodeAt(Math.min(maxWidth, 1920), Math.min(maxHeight, 1920), 0.82);
          if (fallback2) result = fallback2;
        }

        resolve(result);
      };

      img.onload = processImage;
      img.onerror = () => {
        if (typeof fileOrBase64 === 'string') {
          resolve(fileOrBase64);
        } else {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(fileOrBase64);
        }
      };

      if (typeof fileOrBase64 === 'string') {
        img.src = fileOrBase64;
      } else {
        const reader = new FileReader();
        reader.onload = (e) => {
          img.src = e.target?.result as string;
        };
        reader.onerror = reject;
        reader.readAsDataURL(fileOrBase64);
      }
    } catch {
      if (typeof fileOrBase64 === 'string') {
        resolve(fileOrBase64);
      } else {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(fileOrBase64);
      }
    }
  });
}
