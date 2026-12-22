declare module 'mammoth/mammoth.browser.min.js' {
  interface MammothImage {
    contentType: string;
    read(encoding?: string): Promise<string>;
    readAsArrayBuffer(): Promise<ArrayBuffer>;
  }
  interface MammothResult {
    value: string;
    messages: Array<{ type: 'warning' | 'error'; message: string }>;
  }
  interface MammothBrowser {
    convertToHtml(
      input: { arrayBuffer: ArrayBuffer },
      options?: {
        convertImage?: unknown;
      }
    ): Promise<MammothResult>;
    extractRawText(input: { arrayBuffer: ArrayBuffer }): Promise<MammothResult>;
    images: {
      imgElement(
        fn: (image: MammothImage) => Promise<{ src: string }>
      ): unknown;
    };
  }
  const mammoth: MammothBrowser;
  export default mammoth;
}
