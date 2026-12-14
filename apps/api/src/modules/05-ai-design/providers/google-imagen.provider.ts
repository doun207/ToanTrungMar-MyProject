/**
 * Google Imagen 3 Provider Adapter + Dual-Engine Free AI Image Generation
 * (Pollinations AI + Stable Horde Anonymous Free GPU Network)
 */

import {
  type AiDesignProvider,
  type BannerGenerationInput,
  type PerspectiveGenerationInput,
  type ProviderGenerationResult,
  type ProviderStatusInfo,
} from './types';

export interface GoogleImagenProviderOptions {
  apiKey?: string | null;
  projectId?: string | null;
  apiEndpoint?: string | null;
  activeModel?: string | null;
}

export class GoogleImagenProvider implements AiDesignProvider {
  readonly providerId = 'google_imagen' as const;
  private readonly apiKey: string | null;
  private readonly projectId: string | null;
  private readonly apiEndpoint: string;
  private readonly activeModel: string;

  constructor(opts?: GoogleImagenProviderOptions) {
    this.apiKey = opts?.apiKey || process.env.IMAGEN_API_KEY || process.env.GEMINI_API_KEY || null;
    this.projectId = opts?.projectId || process.env.GOOGLE_CLOUD_PROJECT || null;
    this.activeModel = opts?.activeModel || 'imagen-3.0-generate-002';
    this.apiEndpoint =
      opts?.apiEndpoint ||
      process.env.VERTEX_AI_ENDPOINT ||
      `https://generativelanguage.googleapis.com/v1beta/models/${this.activeModel}:predict`;
  }

  getStatusInfo(): ProviderStatusInfo {
    const isConfigured = Boolean(this.apiKey || this.projectId);
    return {
      provider: 'google_imagen',
      providerName: 'Google Imagen 3 & Multi-Free AI',
      isConfigured,
      statusLabel: isConfigured ? 'Đã kết nối API Key' : 'Chưa cấu hình API Key',
      activeModel: this.activeModel,
      costPerImageUsd: 0,
      supportsInpainting: true,
      notes: 'Tự động dịch mọi prompt & tạo ảnh AI miễn phí qua Pollinations + AI Horde.',
    };
  }

  private async translatePromptToCleanEnglish(prompt: string): Promise<string> {
    const stripped = prompt
      .replace(/^giữ nguyên bố cục[^.:\n]*[.:]?\s*/gi, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (!stripped) {
      return 'Modern luxury commercial design, photorealistic, 8k';
    }

    if (this.apiKey) {
      const models = ['gemini-2.5-flash', 'gemini-2.0-flash'];
      for (const m of models) {
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${encodeURIComponent(
            this.apiKey
          )}`;
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: `Translate this image description accurately into English for an AI image generator. Keep ALL subjects, objects, colors, lighting, and environment mentioned. Output ONLY the English prompt (max 240 chars, no quotes): "${stripped.slice(
                        0,
                        600
                      )}"`,
                    },
                  ],
                },
              ],
            }),
            signal: AbortSignal.timeout(8000),
          });

          if (res.ok) {
            const json = (await res.json()) as {
              candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
            };
            const translated = json.candidates?.[0]?.content?.parts?.[0]?.text
              ?.replace(/["\n\r]/g, ' ')
              .replace(/[^\x20-\x7E]/g, ' ')
              .replace(/\s+/g, ' ')
              .trim();
            if (translated && translated.length >= 6) {
              console.log('[FreeImage] Prompt tiếng Anh:', translated);
              return translated.slice(0, 250);
            }
          }
        } catch {
          // Thử model tiếp theo
        }
      }
    }

    const asciiOnly = stripped
      .replace(/[^\x20-\x7E]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    return asciiOnly.length >= 6 ? asciiOnly.slice(0, 250) : 'Modern realistic visual art, 4k';
  }

  // NGUỒN 1: Pollinations AI (Nhanh, miễn phí)
  private async tryPollinations(cleanEnglish: string): Promise<{ buffer: Buffer; mime: string } | null> {
    const encoded = encodeURIComponent(cleanEnglish);
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const seed = Math.floor(Math.random() * 9999999);
        const url = `https://image.pollinations.ai/prompt/${encoded}?width=1024&height=576&seed=${seed}&nologo=true`;
        const res = await fetch(url, {
          method: 'GET',
          headers: {
            Accept: 'image/*,*/*;q=0.8',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0',
          },
          signal: AbortSignal.timeout(22000),
        });
        if (res.ok) {
          const ctype = res.headers.get('content-type') || '';
          if (ctype.startsWith('image/')) {
            const buf = Buffer.from(await res.arrayBuffer());
            if (buf.length > 3000) {
              console.log('[FreeImage] Thành công từ Nguồn 1 (Pollinations)');
              return { buffer: buf, mime: ctype };
            }
          }
        } else {
          console.warn(`[FreeImage] Pollinations lỗi HTTP ${res.status}, đang thử lại...`);
        }
      } catch (e) {
        console.warn('[FreeImage] Pollinations timeout/error:', e instanceof Error ? e.message : e);
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
    return null;
  }

  // NGUỒN 2: AI Horde (Mạng GPU Stable Diffusion cộng đồng miễn phí 100%, không cần API key)
  private async tryAiHordeFree(cleanEnglish: string): Promise<{ buffer: Buffer; mime: string } | null> {
    try {
      console.log('[FreeImage] Chuyển sang Nguồn 2 (AI Horde Free GPU)...');
      const submitRes = await fetch('https://stablehorde.net/api/v2/generate/async', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: '0000000000', // Anonymous free key chính thức của AI Horde
          'Client-Agent': 'Module5DesignStudio:1.0:anonymous',
        },
        body: JSON.stringify({
          prompt: `${cleanEnglish}, masterpiece, best quality, photorealistic, 8k`,
          params: {
            width: 768,
            height: 448,
            steps: 20,
            n: 1,
            sampler_name: 'k_euler_a',
          },
          nsfw: false,
          censor_nsfw: true,
          r2: true,
        }),
        signal: AbortSignal.timeout(15000),
      });

      if (!submitRes.ok) {
        console.warn('[FreeImage] AI Horde submit lỗi:', submitRes.status);
        return null;
      }

      const { id } = (await submitRes.json()) as { id?: string };
      if (!id) return null;

      // Chờ tối đa 35 giây để worker miễn phí vẽ xong
      for (let i = 0; i < 14; i++) {
        await new Promise((r) => setTimeout(r, 2500));
        const checkRes = await fetch(`https://stablehorde.net/api/v2/generate/status/${id}`, {
          headers: { 'Client-Agent': 'Module5DesignStudio:1.0:anonymous' },
          signal: AbortSignal.timeout(10000),
        });
        if (!checkRes.ok) continue;
        const statusJson = (await checkRes.json()) as {
          done?: boolean;
          faulted?: boolean;
          generations?: Array<{ img?: string }>;
        };
        if (statusJson.faulted) return null;
        if (statusJson.done && statusJson.generations?.[0]?.img) {
          const imgUrlOrB64 = statusJson.generations[0].img;
          if (imgUrlOrB64.startsWith('http')) {
            const imgRes = await fetch(imgUrlOrB64, { signal: AbortSignal.timeout(15000) });
            if (imgRes.ok) {
              const buf = Buffer.from(await imgRes.arrayBuffer());
              if (buf.length > 3000) {
                console.log('[FreeImage] Thành công từ Nguồn 2 (AI Horde)!');
                return { buffer: buf, mime: 'image/webp' };
              }
            }
          } else {
            const buf = Buffer.from(imgUrlOrB64, 'base64');
            if (buf.length > 3000) {
              console.log('[FreeImage] Thành công từ Nguồn 2 (AI Horde Base64)!');
              return { buffer: buf, mime: 'image/webp' };
            }
          }
          break;
        }
      }
    } catch (e) {
      console.warn('[FreeImage] AI Horde error:', e instanceof Error ? e.message : e);
    }
    return null;
  }

  private async generateUniversalFreeImage(
    prompt: string,
    started: number
  ): Promise<ProviderGenerationResult | null> {
    const cleanEnglish = await this.translatePromptToCleanEnglish(prompt);

    // Thử Nguồn 1 (Pollinations) -> Nếu bận/lỗi thì tự động chuyển sang Nguồn 2 (AI Horde)
    const img =
      (await this.tryPollinations(cleanEnglish)) || (await this.tryAiHordeFree(cleanEnglish));

    if (img) {
      return {
        imageBuffer: img.buffer,
        mimeType: img.mime,
        durationMs: Date.now() - started,
        modelUsed: 'free-ai-image',
        requestedModel: this.activeModel,
        reportedModel: 'dual-free-engine',
        provider: 'google_imagen',
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        tokensActual: false,
        costMicros: 0n,
        costCurrency: 'USD',
        costState: 'actual',
        status: 'success',
      };
    }

    return null;
  }

  async generatePerspectiveDraft(
    input: PerspectiveGenerationInput
  ): Promise<ProviderGenerationResult> {
    const started = Date.now();
    const freeImg = await this.generateUniversalFreeImage(input.prompt, started);
    if (freeImg) return freeImg;

    return {
      imageBuffer: Buffer.alloc(0),
      mimeType: 'image/png',
      durationMs: Date.now() - started,
      modelUsed: this.activeModel,
      provider: 'google_imagen',
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      costMicros: 0n,
      costCurrency: 'USD',
      status: 'failed',
      errorMessage: 'Cả 2 server tạo ảnh miễn phí đều đang bận, vui lòng thử lại.',
    };
  }

  async generateBannerDraft(input: BannerGenerationInput): Promise<ProviderGenerationResult> {
    const started = Date.now();
    const freeImg = await this.generateUniversalFreeImage(input.prompt, started);
    if (freeImg) return freeImg;

    return {
      imageBuffer: Buffer.alloc(0),
      mimeType: 'image/png',
      durationMs: Date.now() - started,
      modelUsed: this.activeModel,
      provider: 'google_imagen',
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      costMicros: 0n,
      costCurrency: 'USD',
      status: 'failed',
      errorMessage: 'Cả 2 server tạo ảnh miễn phí đều đang bận, vui lòng thử lại.',
    };
  }
}