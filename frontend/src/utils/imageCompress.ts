/**
 * Compresses image files (JPEG, PNG, WebP) in the browser using Canvas before uploading
 * to keep Cloudflare R2 storage usage tiny (~200-400 KB instead of 4-8 MB phone photos).
 * PDFs and Office docs are returned untouched.
 */
export async function compressImageIfNeeded(
  file: File,
  options: { maxDimension?: number; quality?: number; minBytesToCompress?: number } = {}
): Promise<{ file: File; compressed: boolean; originalBytes: number; finalBytes: number }> {
  const maxDimension = options.maxDimension ?? 1600;
  const quality = options.quality ?? 0.78;
  const minBytes = options.minBytesToCompress ?? 150 * 1024; // Skip < 150 KB

  const isCompressibleImage = /^image\/(jpeg|jpg|png|webp)$/i.test(file.type);
  if (!isCompressibleImage || file.size < minBytes) {
    return {
      file,
      compressed: false,
      originalBytes: file.size,
      finalBytes: file.size
    };
  }

  try {
    const img = await loadImage(file);
    let { width, height } = img;

    if (width > maxDimension || height > maxDimension) {
      if (width >= height) {
        height = Math.round((height * maxDimension) / width);
        width = maxDimension;
      } else {
        width = Math.round((width * maxDimension) / height);
        height = maxDimension;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { file, compressed: false, originalBytes: file.size, finalBytes: file.size };
    }

    // White background so transparent PNGs convert cleanly to JPEG
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const blob: Blob | null = await new Promise((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', quality)
    );

    if (!blob || blob.size >= file.size) {
      return { file, compressed: false, originalBytes: file.size, finalBytes: file.size };
    }

    const newName = file.name.replace(/\.(png|webp|jpeg|jpg)$/i, '.jpg');
    const compressedFile = new File([blob], newName, {
      type: 'image/jpeg',
      lastModified: Date.now()
    });

    return {
      file: compressedFile,
      compressed: true,
      originalBytes: file.size,
      finalBytes: compressedFile.size
    };
  } catch {
    return { file, compressed: false, originalBytes: file.size, finalBytes: file.size };
  }
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

export function formatBytes(bytes: number | undefined | null): string {
  const b = Number(bytes || 0);
  if (b <= 0) return '0 B';
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
