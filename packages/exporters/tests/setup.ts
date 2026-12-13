/** Минимальный FileReader для Node: three/GLTFExporter использует его для чтения бинарных чанков. */
class NodeFileReader {
  result: ArrayBuffer | string | null = null;
  onloadend: (() => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;

  readAsArrayBuffer(blob: Blob): void {
    void blob.arrayBuffer().then(buffer => {
      this.result = buffer;
      this.onloadend?.();
    }).catch(e => this.onerror?.(e));
  }

  readAsDataURL(blob: Blob): void {
    void blob.arrayBuffer().then(buffer => {
      const base64 = Buffer.from(buffer).toString('base64');
      this.result = `data:${blob.type || 'application/octet-stream'};base64,${base64}`;
      this.onloadend?.();
    }).catch(e => this.onerror?.(e));
  }
}

if (typeof globalThis.FileReader === 'undefined') {
  (globalThis as unknown as { FileReader: unknown }).FileReader = NodeFileReader;
}
